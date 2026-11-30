/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const has = (c, name) => { try { return !!c.fields.getByName(name); } catch (_) { return false; } };

  // invoices.auto_sent: penanda "sudah diproses kirim otomatis"
  const inv = app.findCollectionByNameOrId('invoices');
  if (!has(inv, 'auto_sent')) inv.fields.add(new BoolField({ name: 'auto_sent' }));
  app.save(inv);

  // Password SMTP tidak boleh ada di koleksi yang bisa dibaca semua user. Buang kolomnya.
  const s = app.findCollectionByNameOrId('settings');
  if (has(s, 'smtp_password')) s.fields.removeByName('smtp_password');
  app.save(s);

  // Akun demo (OPSIONAL): hanya dibuat jika AITOMA_DEMO=1. Jangan aktifkan di database berisi data asli.
  if ($os.getenv('AITOMA_DEMO') === '1') {
    const pw = $os.getenv('AITOMA_DEMO_PASSWORD') || 'DemoAitoma#2026';
    const users = app.findCollectionByNameOrId('users');
    [['demo.viewer@aitoma.example', 'Demo Viewer', 'Viewer'],
     ['demo.manager@aitoma.example', 'Demo Manager', 'Manager'],
     ['demo.finance@aitoma.example', 'Demo Finance', 'Finance']].forEach(([email, name, role]) => {
      try { app.findAuthRecordByEmail('users', email); return; } catch (_) {}
      const r = new Record(users);
      r.set('email', email);
      r.set('name', name);
      r.set('role', role);
      r.set('disabled', false);
      r.set('verified', true);
      r.setPassword(pw);
      app.save(r);
    });
  }
}, (app) => {
  try {
    const inv = app.findCollectionByNameOrId('invoices');
    inv.fields.removeByName('auto_sent');
    app.save(inv);
  } catch (_) {}
});
