/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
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
}, (app) => {
  const transactions = app.findCollectionByNameOrId("transactions");
  transactions.fields.removeByName("approval_threshold");
  transactions.fields.removeByName("bill");
  app.save(transactions);
});
