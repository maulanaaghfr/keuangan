/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const enabled = "@request.auth.id != '' && @request.auth.disabled = false";
  const admin = enabled + " && @request.auth.role = 'Admin'";
  const operator = enabled + " && (@request.auth.role = 'Admin' || @request.auth.role = 'Finance')";
  const reader = enabled + " && (@request.auth.role = 'Admin' || @request.auth.role = 'Finance' || @request.auth.role = 'Manager')";
  const approvalReader = enabled + " && (@request.auth.role = 'Admin' || @request.auth.role = 'Manager')";
  const userRead = "((" + enabled + ") && id = @request.auth.id) || (" + admin + ")";

  const setRules = (name, rules) => {
    const collection = app.findCollectionByNameOrId(name);
    collection.listRule = rules.list;
    collection.viewRule = rules.view === undefined ? rules.list : rules.view;
    collection.createRule = rules.create;
    collection.updateRule = rules.update;
    collection.deleteRule = rules.delete;
    app.save(collection);
    return collection;
  };

  const users = app.findCollectionByNameOrId("users");
  users.listRule = userRead;
  users.viewRule = userRead;
  users.createRule = admin;
  users.updateRule = admin + " || (" + operator + " && @request.auth.role = 'Finance' && id = @request.auth.id && @request.body.role:changed = false && @request.body.disabled:changed = false && @request.body.email:changed = false && @request.body.verified:changed = false)";
  users.deleteRule = admin;
  users.authRule = "disabled = false";
  app.save(users);

  ["accounts", "clients", "vendors", "projects", "project_terms", "invoices", "transactions", "recurring_transactions", "bills", "budgets"].forEach((name) => {
    setRules(name, { list: reader, create: operator, update: operator, delete: operator });
  });

  setRules("categories", { list: reader, create: admin, update: admin, delete: admin });
  setRules("approvals", { list: approvalReader, create: null, update: null, delete: null });
  setRules("payments", { list: reader, create: null, update: null, delete: null });
  setRules("notifications", {
    list: reader + " && (owner = @request.auth.id || owner = '')",
    create: null,
    update: null,
    delete: null,
  });

  ["email_templates", "email_queue", "email_logs", "audit_logs", "period_locks", "backups", "settings"].forEach((name) => {
    setRules(name, { list: admin, create: admin, update: admin, delete: admin });
  });

  const transactions = app.findCollectionByNameOrId("transactions");
  const hasField = (name) => {
    try { return !!transactions.fields.getByName(name); } catch (_) { return false; }
  };
  if (!hasField("bill")) {
    transactions.fields.add(new RelationField({
      name: "bill",
      collectionId: app.findCollectionByNameOrId("bills").id,
      maxSelect: 1,
    }));
  }
  if (!hasField("approval_threshold")) {
    transactions.fields.add(new NumberField({ name: "approval_threshold", min: 0 }));
  }
  app.save(transactions);

  const settingsRows = app.findRecordsByFilter("settings", "", "", 1);
  const threshold = settingsRows.length ? settingsRows[0].getFloat("threshold") : 5000000;
  ["tx45", "tx46", "tx47"].forEach((key, index) => {
    const id = $security.sha256("transactions:" + key).substring(0, 15);
    let record;
    try {
      record = app.findRecordById("transactions", id);
    } catch (_) {
      return;
    }

    if (index === 0) {
      record.set("status", "Disetujui");
    } else if (record.getString("type") === "Pengeluaran" && record.getFloat("amount") <= threshold) {
      record.set("status", "Disetujui");
    }
    app.save(record);
  });

  const accounts = app.findRecordsByFilter("accounts", "", "", 1);
  const vendors = app.findRecordsByFilter("vendors", "", "", 1);
  if (!accounts.length || !vendors.length) return;

  const demoAmount = Math.max(12500000, threshold * 1.5);
  ["approval-demo-1", "approval-demo-2"].forEach((key, index) => {
    const id = $security.sha256("transactions:" + key).substring(0, 15);
    let record;
    try {
      record = app.findRecordById("transactions", id);
    } catch (_) {
      record = new Record(transactions);
      record.set("id", id);
    }
    record.load({
      number: "TRX-DEMO-APPROVAL-0" + (index + 1),
      date: new Date().toISOString().slice(0, 10),
      type: "Pengeluaran",
      vendor: vendors[0].id,
      account: accounts[0].id,
      amount: demoAmount + index * 250000,
      approval_threshold: threshold,
      status: "Menunggu Approval",
      description: "Demo pengeluaran menunggu approval",
    });
    app.save(record);
  });
}, (app) => {
  const transactions = app.findCollectionByNameOrId("transactions");
  transactions.fields.removeByName("approval_threshold");
  transactions.fields.removeByName("bill");
  app.save(transactions);
});
