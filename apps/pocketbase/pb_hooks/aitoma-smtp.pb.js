/// <reference path="../pb_data/types.d.ts" />
// SMTP nyata. Isian dari halaman Email > Pengaturan ditulis ke pengaturan SMTP PocketBase
// (bukan hanya disimpan di tabel). Selama smtp.enabled = true, hook builder-mailer
// otomatis meneruskan ke SMTP ini dan cron email memakainya lewat $app.newMailClient().
// Password tidak pernah disimpan di koleksi `settings` dan tidak pernah dikirim balik ke browser.

routerAdd('GET', '/aitoma/smtp', (e) => {
  if (!e.auth || e.auth.getString('role') !== 'Admin' || e.auth.getBool('disabled')) throw new ForbiddenError('Hanya Admin.');
  const s = $app.settings();
  return e.json(200, {
    enabled: s.smtp.enabled,
    host: s.smtp.host || '',
    port: s.smtp.port || 587,
    username: s.smtp.username || '',
    tls: !!s.smtp.tls,
    password_set: !!s.smtp.password,
    sender_address: s.meta.senderAddress || '',
    sender: s.meta.senderName || '',
  });
});

routerAdd('POST', '/aitoma/smtp', (e) => {
  if (!e.auth || e.auth.getString('role') !== 'Admin' || e.auth.getBool('disabled')) throw new ForbiddenError('Hanya Admin.');
  const d = e.requestInfo().body;
  const host = String(d.smtp_host || '').trim();
  const port = Number(d.smtp_port) || 587;
  const senderAddress = String(d.sender_address || '').trim();
  if (!host) throw new BadRequestError('Host SMTP wajib diisi.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderAddress)) throw new BadRequestError('Alamat pengirim tidak valid.');
  if (port < 1 || port > 65535) throw new BadRequestError('Port tidak valid.');

  // PocketBase: tls=true berarti SSL langsung (port 465). Port 587 memakai STARTTLS otomatis (tls=false).
  const tls = port === 465 ? true : (port === 587 ? false : !!d.smtp_tls);

  const s = $app.settings();
  s.smtp.enabled = true;
  s.smtp.host = host;
  s.smtp.port = port;
  s.smtp.username = String(d.smtp_username || '').trim();
  if (d.smtp_password) s.smtp.password = String(d.smtp_password); // kosong = pertahankan password lama
  s.smtp.tls = tls;
  s.meta.senderAddress = senderAddress;
  s.meta.senderName = String(d.sender || 'Aitoma Finance').trim() || 'Aitoma Finance';
  $app.save(s);

  // Salinan NON-rahasia untuk ditampilkan/dipakai cron (alamat pengirim, mode).
  const rows = $app.findRecordsByFilter('settings', '', '', 1);
  if (rows.length) {
    const r = rows[0];
    r.set('smtp_host', host);
    r.set('smtp_port', port);
    r.set('smtp_username', s.smtp.username);
    r.set('smtp_tls', tls);
    r.set('sender_address', senderAddress);
    r.set('sender', s.meta.senderName);
    r.set('replyTo', String(d.replyTo || ''));
    if (['Simulasi', 'Aktif'].indexOf(d.mode) >= 0) r.set('mode', d.mode);
    $app.save(r);
  }
  return e.json(200, { ok: true, password_set: !!s.smtp.password, tls });
});

routerAdd('POST', '/aitoma/smtp/test', (e) => {
  if (!e.auth || e.auth.getString('role') !== 'Admin' || e.auth.getBool('disabled')) throw new ForbiddenError('Hanya Admin.');
  const to = String(e.requestInfo().body.to || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new BadRequestError('Alamat email tujuan tidak valid.');
  const s = $app.settings();
  if (!s.smtp.enabled || !s.smtp.host) throw new BadRequestError('SMTP belum disimpan. Simpan pengaturan SMTP dulu.');
  try {
    $app.newMailClient().send(new MailerMessage({
      from: { address: s.meta.senderAddress, name: s.meta.senderName },
      to: [{ address: to }],
      subject: 'Tes SMTP — Aitoma Finance',
      html: '<p>Jika Anda menerima email ini, pengaturan SMTP Aitoma Finance berfungsi.</p>',
    }));
  } catch (err) {
    throw new BadRequestError('SMTP gagal: ' + String(err));
  }
  return e.json(200, { ok: true });
});
