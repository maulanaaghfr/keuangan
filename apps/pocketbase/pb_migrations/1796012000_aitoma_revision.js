/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  // 1) users: language + notification preferences
  const users = app.findCollectionByNameOrId('users');
  try { users.fields.getByName('language'); } catch (_) { users.fields.add(new TextField({ name: 'language' })); }
  try { users.fields.getByName('notify_prefs'); } catch (_) { users.fields.add(new JSONField({ name: 'notify_prefs' })); }
  app.save(users);

  // 2) email_queue: opened tracking
  const eq = app.findCollectionByNameOrId('email_queue');
  try { eq.fields.getByName('opened'); } catch (_) { eq.fields.add(new BoolField({ name: 'opened' })); }
  try { eq.fields.getByName('opened_at'); } catch (_) { eq.fields.add(new DateField({ name: 'opened_at' })); }
  app.save(eq);

  // 3) settings: SMTP + email automation config
  const s = app.findCollectionByNameOrId('settings');
  const addText = (name) => { try { s.fields.getByName(name); } catch (_) { s.fields.add(new TextField({ name })); } };
  const addNum = (name) => { try { s.fields.getByName(name); } catch (_) { s.fields.add(new NumberField({ name, min: 0 })); } };
  const addBool = (name) => { try { s.fields.getByName(name); } catch (_) { s.fields.add(new BoolField({ name })); } };
  addText('smtp_host'); addNum('smtp_port'); addText('smtp_username'); addText('smtp_password'); addBool('smtp_tls');
  addText('sender_address'); addBool('auto_invoice'); addText('reminder_days'); addNum('reminder_interval'); addBool('reminder_enabled');
  app.save(s);

  // 4) categories: convert parent text -> relation to categories
  const cats = app.findCollectionByNameOrId('categories');
  try { cats.fields.removeByName('parent'); } catch (_) {}
  try { cats.fields.getByName('parent'); } catch (_) { cats.fields.add(new RelationField({ name: 'parent', collectionId: cats.id, maxSelect: 1 })); }
  app.save(cats);

  // 5) seed notification preferences default on settings (reminder defaults)
  const settingsRows = app.findRecordsByFilter('settings', '', '', 1);
  if (settingsRows.length) {
    const sr = settingsRows[0];
    if (!sr.getString('reminder_days')) { sr.set('reminder_days', '3,1,0'); app.save(sr); }
    if (!sr.getString('reminder_interval')) { sr.set('reminder_interval', 3); app.save(sr); }
    if (sr.get('reminder_enabled') === undefined) { sr.set('reminder_enabled', true); app.save(sr); }
  }
}, (app) => {
  const users = app.findCollectionByNameOrId('users');
  try { users.fields.removeByName('language'); } catch (_) {}
  try { users.fields.removeByName('notify_prefs'); } catch (_) {}
  app.save(users);
  const eq = app.findCollectionByNameOrId('email_queue');
  try { eq.fields.removeByName('opened'); } catch (_) {}
  try { eq.fields.removeByName('opened_at'); } catch (_) {}
  app.save(eq);
});
