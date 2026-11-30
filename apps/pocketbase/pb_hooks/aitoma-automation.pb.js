/// <reference path="../pb_data/types.d.ts" />
// Otomasi: (2) kirim invoice otomatis, (3) preferensi notifikasi, plus notifikasi baru
// (pembayaran masuk, email gagal, invoice terlambat, anggaran hampir habis).
// Catatan: hanya pakai e.app di dalam hook model (aman di dalam transaksi).

// ---------- (2) Kirim invoice otomatis ----------
// Invoice baru selalu auto_sent=false (termasuk hasil "Duplikat").
onRecordCreate((e) => { e.record.set('auto_sent', false); e.next(); }, 'invoices');

// Saat saklar dinyalakan, invoice lama yang sudah terkirim ditandai agar TIDAK dikirim massal.
onRecordUpdate((e) => {
  const enabling = !e.record.original().getBool('auto_invoice') && e.record.getBool('auto_invoice');
  e.next();
  if (enabling) {
    e.app.findRecordsByFilter('invoices', 'status != "Draft" && auto_sent != true', '', 1000).forEach(r => {
      r.set('auto_sent', true);
      e.app.save(r);
    });
  }
}, 'settings');

cronAdd('aitoma-auto-invoice', '*/5 * * * *', () => {
  const lib = require(`${__hooks}/aitoma-lib.js`);
  const settings = lib.firstSettings($app);
  if (!settings || !settings.getBool('auto_invoice')) return;
  const rows = $app.findRecordsByFilter('invoices', 'status = "Terkirim" && auto_sent != true', 'created', 50);
  rows.forEach(inv => {
    try {
      // Jika email untuk invoice ini sudah diantrekan (mis. lewat "Simpan & Kirim"), jangan kirim ganda.
      const dup = $app.findRecordsByFilter('email_queue', 'invoice = {:i} && kind = "Invoice Baru"', '', 1, 0, { i: inv.id });
      if (!dup.length) {
        const client = $app.findRecordById('clients', inv.getString('client'));
        const email = client.getString('email');
        if (!email) {
          const log = new Record($app.findCollectionByNameOrId('email_logs'));
          log.load({ invoice: inv.id, recipient: '', subject: 'Invoice ' + inv.getString('number'), status: 'Gagal', reason: 'Klien belum punya alamat email.', kind: 'Invoice Baru' });
          $app.save(log);
        } else {
          const vars = lib.invoiceVars($app, inv, client, settings);
          const tpl = lib.findTemplate($app, 'Invoice Baru');
          lib.queueEmail($app, {
            invoice: inv.id,
            recipient: email,
            subject: tpl && tpl.getString('subject') ? lib.fill(tpl.getString('subject'), vars) : 'Invoice ' + vars.nomor_invoice + ' — ' + vars.nama_perusahaan,
            body: tpl ? lib.fill(tpl.getString('body'), vars) : 'Yth. ' + vars.nama_klien + ', berikut invoice ' + vars.nomor_invoice + ' sebesar ' + vars.total + '. Jatuh tempo ' + vars.jatuh_tempo + '.',
            kind: 'Invoice Baru',
          });
        }
      }
      inv.set('auto_sent', true);
      $app.save(inv);
    } catch (err) {
      $app.logger().error('aitoma-auto-invoice', 'invoice', inv.id, 'error', String(err));
    }
  });
});

// ---------- (3) Preferensi notifikasi ----------
// Semua notifikasi (termasuk dari /aitoma/approve) disaring di sini.
onRecordAfterCreateSuccess((e) => {
  try {
    require(`${__hooks}/aitoma-lib.js`).applyNotifyPrefs(e.app, e.record);
  } catch (err) {
    e.app.logger().error('aitoma-notify-prefs', 'error', String(err));
  }
  e.next();
}, 'notifications');

// Pembayaran masuk -> notifikasi ke Admin & Finance
onRecordAfterCreateSuccess((e) => {
  try {
    const lib = require(`${__hooks}/aitoma-lib.js`);
    const inv = e.app.findRecordById('invoices', e.record.getString('invoice'));
    lib.notifyRoles(e.app, ['Admin', 'Finance'], 'Pembayaran', 'Pembayaran diterima',
      inv.getString('number') + ' — ' + lib.rupiah(e.record.getFloat('amount')));
  } catch (err) {
    e.app.logger().error('aitoma-notify-payment', 'error', String(err));
  }
  e.next();
}, 'payments');

// Email gagal setelah 3 percobaan -> notifikasi (kind Notifikasi dikecualikan agar tidak berputar)
onRecordAfterUpdateSuccess((e) => {
  try {
    const r = e.record;
    if (r.getString('status') === 'Gagal' && r.getInt('attempts') >= 3 && r.getString('kind') !== 'Notifikasi') {
      require(`${__hooks}/aitoma-lib.js`).notifyRoles(e.app, ['Admin', 'Finance'], 'Email Gagal', 'Email gagal terkirim',
        (r.getString('subject') || 'Email') + ' ke ' + r.getString('recipient') + ': ' + r.getString('reason'));
    }
  } catch (err) {
    e.app.logger().error('aitoma-notify-email-failed', 'error', String(err));
  }
  e.next();
}, 'email_queue');

// Ringkasan harian: invoice terlambat & anggaran >= 80% (satu notifikasi per jenis per hari)
cronAdd('aitoma-notify-daily', '0 2 * * *', () => {
  const lib = require(`${__hooks}/aitoma-lib.js`);
  const today = new Date().toISOString().slice(0, 10);
  const startOfDay = today + ' 00:00:00.000Z';
  const sent = (type) => $app.findRecordsByFilter('notifications', 'type = {:t} && created >= {:d}', '', 1, 0, { t: type, d: startOfDay }).length > 0;

  const late = $app.findRecordsByFilter('invoices', 'status != "Draft" && status != "Dibatalkan" && status != "Lunas" && due < {:d} && paid < total', '', 500, 0, { d: today });
  if (late.length && !sent('Invoice')) {
    const sisa = late.reduce((s, i) => s + (i.getFloat('total') - i.getFloat('paid')), 0);
    lib.notifyRoles($app, ['Admin', 'Finance'], 'Invoice', late.length + ' invoice terlambat', 'Total sisa tagihan ' + lib.rupiah(sisa) + '. Tinjau di halaman Invoice.');
  }

  const near = [];
  $app.findRecordsByFilter('budgets', 'start <= {:d} && end >= {:d}', '', 200, 0, { d: today }).forEach(b => {
    let f = 'status = "Disetujui" && type = "Pengeluaran" && date >= {:s} && date <= {:e}';
    const p = { s: b.getString('start'), e: b.getString('end') };
    if (b.getString('category')) { f += ' && category = {:c}'; p.c = b.getString('category'); }
    if (b.getString('project')) { f += ' && project = {:p}'; p.p = b.getString('project'); }
    const spent = $app.findRecordsByFilter('transactions', f, '', 5000, 0, p).reduce((s, t) => s + t.getFloat('amount'), 0);
    const pct = b.getFloat('amount') ? spent / b.getFloat('amount') * 100 : 0;
    if (pct >= 80) near.push(b.getString('name') + ' (' + Math.round(pct) + '%)');
  });
  if (near.length && !sent('Anggaran')) {
    lib.notifyRoles($app, ['Admin', 'Manager', 'Finance'], 'Anggaran', near.length + ' anggaran hampir habis', near.join(', '));
  }
});

// ---------- (9) Pemulihan relasi induk-sub kategori ----------
// Migrasi lama menghapus kolom `parent` teks sebelum diganti relasi. Jika Anda punya backup,
// kirim pasangan {id atau name, parent (id atau nama)} ke endpoint ini (Admin).
routerAdd('POST', '/aitoma/categories/relink', (e) => {
  if (!e.auth || e.auth.getString('role') !== 'Admin' || e.auth.getBool('disabled')) throw new ForbiddenError('Hanya Admin.');
  const items = e.requestInfo().body.items;
  if (!Array.isArray(items)) throw new BadRequestError('items harus berupa array.');
  const find = (v) => {
    const x = String(v || '').trim();
    if (!x) return null;
    try { return $app.findRecordById('categories', x); } catch (_) {}
    const r = $app.findRecordsByFilter('categories', 'name = {:n}', '', 1, 0, { n: x });
    return r.length ? r[0] : null;
  };
  let done = 0; const skipped = [];
  $app.runInTransaction((app) => {
    items.forEach(it => {
      const child = find(it.id || it.name), parent = find(it.parent);
      if (!child || !parent || child.id === parent.id || parent.getString('parent')) { skipped.push(it.id || it.name); return; }
      child.set('parent', parent.id);
      app.save(child);
      done++;
    });
  });
  return e.json(200, { ok: true, relinked: done, skipped });
});
