/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const has = (c, name) => { try { return !!c.fields.getByName(name); } catch { return false; } };

  // users: language + notify_prefs
  const users = app.findCollectionByNameOrId('users');
  if (!has(users, 'language')) users.fields.add(new TextField({ name: 'language' }));
  if (!has(users, 'notify_prefs')) users.fields.add(new JSONField({ name: 'notify_prefs' }));
  app.save(users);

  // email_queue: opened tracking
  const eq = app.findCollectionByNameOrId('email_queue');
  if (!has(eq, 'opened')) eq.fields.add(new BoolField({ name: 'opened' }));
  if (!has(eq, 'opened_at')) eq.fields.add(new DateField({ name: 'opened_at' }));
  app.save(eq);

  // settings: SMTP + email automation
  const s = app.findCollectionByNameOrId('settings');
  const addText = (name) => { if (!has(s, name)) s.fields.add(new TextField({ name })); };
  const addNum = (name) => { if (!has(s, name)) s.fields.add(new NumberField({ name, min: 0 })); };
  const addBool = (name) => { if (!has(s, name)) s.fields.add(new BoolField({ name })); };
  addText('smtp_host'); addNum('smtp_port'); addText('smtp_username'); addText('smtp_password'); addBool('smtp_tls');
  addText('sender_address'); addBool('auto_invoice'); addText('reminder_days'); addNum('reminder_interval'); addBool('reminder_enabled');
  app.save(s);

  // categories: parent relation (was removed by prior migration)
  const cats = app.findCollectionByNameOrId('categories');
  if (!has(cats, 'parent')) cats.fields.add(new RelationField({ name: 'parent', collectionId: cats.id, maxSelect: 1 }));
  app.save(cats);

  // seed reminder defaults on settings
  const settingsRows = app.findRecordsByFilter('settings', '', '', 1);
  if (settingsRows.length) {
    const sr = settingsRows[0];
    if (!sr.getString('reminder_days')) { sr.set('reminder_days', '3,1,0'); }
    if (!sr.getInt('reminder_interval')) { sr.set('reminder_interval', 3); }
    if (sr.getString('reminder_enabled') === '' ) { sr.set('reminder_enabled', true); }
    app.save(sr);
  }
}, (app) => {
  const users = app.findCollectionByNameOrId('users');
  try { users.fields.removeByName('language'); } catch {}
  try { users.fields.removeByName('notify_prefs'); } catch {}
  app.save(users);
  const eq = app.findCollectionByNameOrId('email_queue');
  try { eq.fields.removeByName('opened'); } catch {}
  try { eq.fields.removeByName('opened_at'); } catch {}
  app.save(eq);
});
