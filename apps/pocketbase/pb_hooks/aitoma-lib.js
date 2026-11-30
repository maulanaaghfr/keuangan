/// <reference path="../pb_data/types.d.ts" />
// Helper bersama untuk hook Aitoma. BUKAN hook (tidak berakhiran .pb.js).
// Dipakai dengan: const lib = require(`${__hooks}/aitoma-lib.js`)

const TYPE_KEYS = {
  'Approval': 'approval',
  'Anggaran': 'budget',
  'Invoice': 'invoice',
  'Pembayaran': 'payment',
  'Email Gagal': 'email_failed',
};

function rupiah(n) {
  return 'Rp ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function dateId(s) {
  const m = String(s || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(s || '');
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return Number(m[3]) + ' ' + bulan[Number(m[2]) - 1] + ' ' + m[1];
}

function firstSettings(app) {
  const rows = app.findRecordsByFilter('settings', '', '', 1);
  return rows.length ? rows[0] : null;
}

function appUrl(app) {
  return String(app.settings().meta.appURL || '').replace(/\/hcgi\/platform\/?$/, '');
}

function fill(text, vars) {
  return String(text || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : '{' + k + '}'));
}

function invoiceVars(app, inv, client, settings) {
  const total = inv.getFloat('total');
  const paid = inv.getFloat('paid');
  return {
    nama_klien: client ? client.getString('name') : '',
    nomor_invoice: inv.getString('number'),
    total: rupiah(total),
    sisa: rupiah(total - paid),
    jatuh_tempo: dateId(inv.getString('due')),
    link_invoice: appUrl(app) + '/invoice/' + inv.getString('token'),
    nama_perusahaan: settings ? settings.getString('company') : '',
  };
}

function findTemplate(app, name) {
  const rows = app.findRecordsByFilter('email_templates', 'name = {:n}', '', 1, 0, { n: name });
  return rows.length ? rows[0] : null;
}

function queueEmail(app, d) {
  const q = new Record(app.findCollectionByNameOrId('email_queue'));
  q.load({
    invoice: d.invoice || '',
    recipient: d.recipient,
    cc: d.cc || '',
    bcc: d.bcc || '',
    subject: d.subject,
    body: d.body,
    status: 'Antri',
    attempts: 0,
    kind: d.kind,
  });
  app.save(q);
  return q;
}

// Preferensi notifikasi disimpan di users.notify_prefs: { approval: {inApp, email}, ... }
// Jika user belum pernah menyimpan preferensi: in-app aktif, email nonaktif.
function userPrefs(user, key) {
  let all = {};
  try { all = JSON.parse(user.getString('notify_prefs') || '{}') || {}; } catch (_) { all = {}; }
  const p = all[key] || {};
  return { inApp: p.inApp !== false, email: p.email === true };
}

// Dipanggil setelah sebuah notifikasi dibuat: hormati preferensi pemilik.
function applyNotifyPrefs(app, n) {
  const owner = n.getString('owner');
  if (!owner) return; // notifikasi broadcast tidak disentuh
  const key = TYPE_KEYS[n.getString('type')];
  if (!key) return; // tipe yang tidak dikenal selalu lewat
  const user = app.findRecordById('users', owner);
  const p = userPrefs(user, key);
  if (p.email && user.getString('email') && !user.getBool('disabled')) {
    queueEmail(app, {
      recipient: user.getString('email'),
      subject: n.getString('title'),
      body: n.getString('message') || n.getString('title'),
      kind: 'Notifikasi',
    });
  }
  if (!p.inApp) app.delete(n);
}

function notifyRoles(app, roles, type, title, message) {
  const params = {};
  const parts = roles.map((r, i) => { params['r' + i] = r; return 'role = {:r' + i + '}'; });
  const users = app.findRecordsByFilter('users', '(' + parts.join(' || ') + ') && disabled = false', '', 200, 0, params);
  users.forEach(u => {
    const n = new Record(app.findCollectionByNameOrId('notifications'));
    n.load({ owner: u.id, title, message, type, read: false });
    app.save(n);
  });
}

module.exports = { rupiah, dateId, firstSettings, appUrl, fill, invoiceVars, findTemplate, queueEmail, applyNotifyPrefs, notifyRoles };
