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

function hasRole(auth, roles) {
  return !!auth && !auth.getBool('disabled') && roles.indexOf(auth.getString('role')) >= 0;
}

function thresholdFor(app) {
  const rows = app.findRecordsByFilter('settings', '', '', 1);
  return rows.length ? rows[0].getFloat('threshold') : 5000000;
}

function ensureUnlocked(app, date) {
  const month = String(date || '').slice(0, 7);
  if (month.length === 7 && app.findRecordsByFilter('period_locks', 'month = {:m}', '', 1, 0, { m: month }).length) {
    throw new BadRequestError('Periode ini dikunci oleh Admin.');
  }
}

function addAudit(app, record, action, before, after, owner) {
  const log = new Record(app.findCollectionByNameOrId('audit_logs'));
  log.load({ module: 'transactions', action, record: record.id, before: before || {}, after: after || {}, owner: owner || '' });
  app.save(log);
}

function viewerDashboard(app) {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const months = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  for (let i = 0; i < 6; i++) {
    const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    months.push({ key: date.toISOString().slice(0, 7), month: monthNames[date.getUTCMonth()], income: 0, expense: 0 });
  }

  const transactions = app.findRecordsByFilter('transactions', 'status = {:s}', '', 5000, 0, { s: 'Disetujui' });
  const monthTotals = { income: 0, expense: 0 };
  const balances = {};
  app.findRecordsByFilter('accounts', 'active = true', '', 500).forEach(account => { balances[account.id] = account.getFloat('opening'); });
  const projectTotals = {};
  const categoryTotals = {};
  transactions.forEach(transaction => {
    const type = transaction.getString('type');
    const amount = transaction.getFloat('amount');
    const fee = transaction.getFloat('fee');
    const month = transaction.getString('date').slice(0, 7);
    const index = months.findIndex(item => item.key === month);
    if (type === 'Pemasukan') {
      if (index >= 0) months[index].income += amount;
      if (month === now.toISOString().slice(0, 7)) monthTotals.income += amount;
      if (balances[transaction.getString('account')] !== undefined) balances[transaction.getString('account')] += amount;
    } else if (type === 'Pengeluaran') {
      if (index >= 0) months[index].expense += amount + fee;
      if (month === now.toISOString().slice(0, 7)) monthTotals.expense += amount + fee;
      if (balances[transaction.getString('account')] !== undefined) balances[transaction.getString('account')] -= amount + fee;
      const category = transaction.getString('category') || 'other';
      categoryTotals[category] = (categoryTotals[category] || 0) + amount + fee;
    } else if (type === 'Transfer') {
      if (balances[transaction.getString('account')] !== undefined) balances[transaction.getString('account')] -= amount + fee;
      if (balances[transaction.getString('destination')] !== undefined) balances[transaction.getString('destination')] += amount;
    }
    const project = transaction.getString('project');
    if (project) {
      if (!projectTotals[project]) projectTotals[project] = { income: 0, expense: 0 };
      if (type === 'Pemasukan') projectTotals[project].income += amount;
      else if (type === 'Pengeluaran') projectTotals[project].expense += amount + fee;
    }
  });

  const projects = app.findRecordsByFilter('projects', '', '', 500).map(project => {
    const totals = projectTotals[project.id] || { income: 0, expense: 0 };
    return { name: project.getString('name'), income: totals.income, expense: totals.expense, profit: totals.income - totals.expense };
  }).sort((a, b) => b.income - a.income).slice(0, 5);
  const categoryNames = {};
  app.findRecordsByFilter('categories', '', '', 500).forEach(category => { categoryNames[category.id] = category.getString('name'); });
  const categories = Object.keys(categoryTotals).map(id => ({ name: categoryNames[id] || 'Lainnya', value: categoryTotals[id] }))
    .sort((a, b) => b.value - a.value).slice(0, 6);
  const balance = Object.keys(balances).reduce((sum, id) => sum + balances[id], 0);
  const invoices = app.findRecordsByFilter('invoices', 'status != {:draft} && status != {:cancelled} && paid < total', '', 5000, 0, { draft: 'Draft', cancelled: 'Dibatalkan' });
  const aging = {
    'Belum jatuh tempo': { count: 0, amount: 0 },
    '1–30 hari': { count: 0, amount: 0 },
    '31–60 hari': { count: 0, amount: 0 },
    '61–90 hari': { count: 0, amount: 0 },
    '>90 hari': { count: 0, amount: 0 },
  };
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  invoices.forEach(invoice => {
    const due = new Date(invoice.getString('due') + 'T00:00:00Z');
    const days = Math.floor((today - due) / 86400000);
    const bucket = days <= 0 ? 'Belum jatuh tempo' : days <= 30 ? '1–30 hari' : days <= 60 ? '31–60 hari' : days <= 90 ? '61–90 hari' : '>90 hari';
    const remaining = invoice.getFloat('total') - invoice.getFloat('paid');
    aging[bucket].count++;
    aging[bucket].amount += remaining;
  });
  return {
    kpis: {
      balance,
      income: monthTotals.income,
      expense: monthTotals.expense,
      receivables: invoices.reduce((sum, invoice) => sum + invoice.getFloat('total') - invoice.getFloat('paid'), 0),
    },
    trend: months,
    categories,
    projects,
    aging: Object.keys(aging).map(bucket => ({ bucket, count: aging[bucket].count, amount: aging[bucket].amount })),
  };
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

function notifyApprovalRoles(app, transaction) {
  const users = app.findRecordsByFilter('users', '(role = {:admin} || role = {:manager}) && disabled = false', '', 200, 0, { admin: 'Admin', manager: 'Manager' });
  users.forEach(user => {
    const notification = new Record(app.findCollectionByNameOrId('notifications'));
    notification.load({
      owner: user.id,
      title: 'Pengeluaran menunggu approval',
      message: transaction.getString('number') + ' — ' + rupiah(transaction.getFloat('amount')),
      type: 'Approval',
      read: false,
    });
    app.save(notification);
  });
}

module.exports = {
  rupiah, dateId, firstSettings, appUrl, fill, invoiceVars, findTemplate, queueEmail,
  hasRole, thresholdFor, ensureUnlocked, addAudit, viewerDashboard,
  applyNotifyPrefs, notifyRoles, notifyApprovalRoles,
};
