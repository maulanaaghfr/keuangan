import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';

type Role = 'Admin' | 'Finance' | 'Manager' | 'Viewer';
type UserCredentials = { email: string; password: string };

const pocketbaseUrl = process.env.E2E_POCKETBASE_URL || process.env.POCKETBASE_URL || 'http://127.0.0.1:8090';
const credentials: Partial<Record<Role, UserCredentials>> = {};

const contexts: Partial<Record<Role, APIRequestContext>> = {};
const createdUserIds: string[] = [];
let superuserContext: APIRequestContext | undefined;
let threshold = 0;
let accountId = '';
let clientId = '';
let vendorId = '';

async function authenticate(playwright: typeof import('@playwright/test')._baseTest['playwright'], user: UserCredentials) {
	const anonymous = await playwright.request.newContext({ baseURL: pocketbaseUrl });
	const response = await anonymous.post('/api/collections/users/auth-with-password', { data: { identity: user.email, password: user.password } });
	const body = await response.text();
	expect(response.ok(), `PocketBase login should succeed (${response.status()}): ${body}`).toBeTruthy();
	const auth = JSON.parse(body) as { token: string };
	await anonymous.dispose();
	return playwright.request.newContext({ baseURL: pocketbaseUrl, extraHTTPHeaders: { Authorization: auth.token } });
}

async function createExpense(context: APIRequestContext, number: string, amount: number) {
	const response = await context.post('/api/collections/transactions/records', {
		data: { number, date: new Date().toISOString().slice(0, 10), type: 'Pengeluaran', account: accountId, amount, description: 'E2E approval check' },
	});
	expect(response.ok(), 'Expense creation should succeed').toBeTruthy();
	return await response.json() as { id: string; status: string; approval_threshold: number; owner: string };
}

test.beforeAll(async ({ playwright }) => {
	if (process.env.E2E_TEST_DATABASE !== '1') {
		test.skip(true, 'Set E2E_TEST_DATABASE=1 only when targeting a disposable PocketBase test database.');
		return;
	}

	if (!process.env.PB_SUPERUSER_EMAIL || !process.env.PB_SUPERUSER_PASSWORD) {
		test.skip(true, 'Configure PB_SUPERUSER_EMAIL and PB_SUPERUSER_PASSWORD for the disposable test database.');
		return;
	}

	const superuser = await playwright.request.newContext({ baseURL: pocketbaseUrl });
	const superuserLogin = await superuser.post('/api/collections/_superusers/auth-with-password', {
		data: { identity: process.env.PB_SUPERUSER_EMAIL, password: process.env.PB_SUPERUSER_PASSWORD },
	});
	expect(superuserLogin.ok(), 'PocketBase superuser login should succeed').toBeTruthy();
	const auth = await superuserLogin.json() as { token: string };
	await superuser.dispose();
	superuserContext = await playwright.request.newContext({ baseURL: pocketbaseUrl, extraHTTPHeaders: { Authorization: auth.token } });

	for (const role of ['Admin', 'Finance', 'Manager', 'Viewer'] as const) {
		const user = { email: `e2e-${role.toLowerCase()}-${randomUUID()}@aitoma.example`, password: randomUUID() + 'Aa1!' };
		const created = await superuserContext.post('/api/collections/users/records', {
			data: { email: user.email, password: user.password, passwordConfirm: user.password, name: 'E2E ' + role, role, verified: true, disabled: false },
		});
		expect(created.ok(), `Test ${role} account should be created`).toBeTruthy();
		createdUserIds.push((await created.json() as { id: string }).id);
		credentials[role] = user;
		contexts[role] = await authenticate(playwright, user);
	}

	const admin = contexts.Admin!;
	const settingsResponse = await admin.get('/api/collections/settings/records?perPage=1');
	expect(settingsResponse.ok()).toBeTruthy();
	const settings = await settingsResponse.json() as { items: { threshold: number }[] };
	threshold = Number(settings.items[0]?.threshold);
	expect(threshold).toBeGreaterThan(0);

	const [accounts, clients, vendors] = await Promise.all([
		admin.get('/api/collections/accounts/records?perPage=1'),
		admin.get('/api/collections/clients/records?perPage=1'),
		admin.get('/api/collections/vendors/records?perPage=1'),
	]);
	const accountRows = await accounts.json() as { items: { id: string }[] };
	const clientRows = await clients.json() as { items: { id: string }[] };
	const vendorRows = await vendors.json() as { items: { id: string }[] };
	accountId = accountRows.items[0]?.id || '';
	clientId = clientRows.items[0]?.id || '';
	vendorId = vendorRows.items[0]?.id || '';
	expect(accountId && clientId && vendorId).toBeTruthy();
});

test.afterAll(async () => {
	await Promise.all(Object.values(contexts).map(context => context?.dispose()));
	if (superuserContext) {
		for (const id of createdUserIds) {
			const response = await superuserContext.delete('/api/collections/users/records/' + id);
			expect(response.ok(), 'Temporary role account should be deleted').toBeTruthy();
		}
		await superuserContext.dispose();
	}
});

test('role access rules restrict raw data and admin endpoints', async () => {
	for (const role of ['Admin', 'Finance', 'Manager', 'Viewer'] as const) {
		const context = contexts[role]!;
		const transactions = await context.get('/api/collections/transactions/records?perPage=1');
		expect(transactions.ok(), `${role} transaction query`).toBeTruthy();
		if (role === 'Viewer') expect((await transactions.json() as { items: unknown[] }).items).toHaveLength(0);
		const settings = await context.get('/api/collections/settings/records?perPage=1');
		expect(settings.ok(), `${role} settings query`).toBeTruthy();
		if (role !== 'Admin') expect((await settings.json() as { items: unknown[] }).items).toHaveLength(0);
		const emailQueue = await context.get('/api/collections/email_queue/records?perPage=1');
		expect(emailQueue.ok(), `${role} email queue query`).toBeTruthy();
		if (role !== 'Admin') expect((await emailQueue.json() as { items: unknown[] }).items).toHaveLength(0);
		const smtp = await context.get('/aitoma/smtp');
		expect(smtp.status(), `${role} SMTP endpoint`).toBe(role === 'Admin' ? 200 : 403);
	}

	const admin = contexts.Admin!;
	const finance = contexts.Finance!;
	const manager = contexts.Manager!;
	const viewer = contexts.Viewer!;
	for (const role of ['Admin', 'Manager'] as const) {
		const approvals = await contexts[role]!.get('/api/collections/approvals/records?perPage=1');
		expect(approvals.ok()).toBeTruthy();
	}
	const financeApprovals = await finance.get('/api/collections/approvals/records?perPage=1');
	expect(financeApprovals.ok()).toBeTruthy();
	expect((await financeApprovals.json() as { items: unknown[] }).items).toHaveLength(0);
	expect((await manager.post('/aitoma/read', { data: {} })).status()).toBe(403);
	expect((await finance.get('/aitoma/config')).status()).toBe(200);
	expect((await manager.get('/aitoma/config')).status()).toBe(200);
	expect((await viewer.get('/aitoma/config')).status()).toBe(403);
	expect((await manager.get('/aitoma/manager-insights')).status()).toBe(200);
	const lowExpense = await createExpense(finance, 'E2E-LOW-' + randomUUID().slice(0, 8), threshold);
	expect(lowExpense.status).toBe('Disetujui');
	const managerInsights = await (await manager.get('/aitoma/manager-insights')).json() as { belowThreshold?: { count: number; total: number }; splitRisks?: unknown[] };
	expect(managerInsights.belowThreshold).toEqual(expect.objectContaining({ count: expect.any(Number), total: expect.any(Number) }));
	expect(managerInsights.belowThreshold!.count).toBeGreaterThan(0);
	expect(managerInsights.belowThreshold!.total).toBeGreaterThanOrEqual(threshold);
	expect(Array.isArray(managerInsights.splitRisks)).toBeTruthy();
	expect((await finance.get('/aitoma/manager-insights')).status()).toBe(403);

	const summaryResponse = await viewer.get('/aitoma/viewer-dashboard');
	expect(summaryResponse.ok()).toBeTruthy();
	const summary = await summaryResponse.json() as Record<string, unknown>;
	expect(Object.keys(summary).sort()).toEqual(['aging', 'categories', 'kpis', 'projects', 'trend']);
	expect((await admin.get('/aitoma/viewer-dashboard')).status()).toBe(403);
	const report = await viewer.post('/aitoma/viewer-report', { data: { from: new Date().getUTCFullYear() + '-01-01', to: new Date().toISOString().slice(0, 10), report: 'Arus Kas' } });
	expect(report.ok()).toBeTruthy();
	const reportBody = await report.json() as Record<string, unknown>;
	expect(reportBody).not.toHaveProperty('transactions');
	expect(reportBody).not.toHaveProperty('clients');
});

test('approval threshold boundary and type-change bypass protection', async () => {
	const admin = contexts.Admin!;
	const finance = contexts.Finance!;
	const manager = contexts.Manager!;
	const exactExpense = await createExpense(finance, 'E2E-EXACT-' + randomUUID().slice(0, 8), threshold);
	expect(exactExpense.status).toBe('Disetujui');
	const lowDecision = await manager.post('/aitoma/approve', { data: { id: exactExpense.id, status: 'Disetujui', notes: 'Boundary check' } });
	expect(lowDecision.status()).toBe(400);

	const incomeResponse = await finance.post('/api/collections/transactions/records', {
		data: { number: 'E2E-TYPE-' + randomUUID().slice(0, 8), date: new Date().toISOString().slice(0, 10), type: 'Pemasukan', account: accountId, amount: threshold + 1, description: 'E2E type-change check' },
	});
	expect(incomeResponse.ok()).toBeTruthy();
	const income = await incomeResponse.json() as { id: string; status: string };
	expect(income.status).toBe('Disetujui');
	const changed = await finance.patch('/api/collections/transactions/records/' + income.id, { data: { type: 'Pengeluaran' } });
	expect(changed.ok()).toBeTruthy();
	const updated = await admin.get('/api/collections/transactions/records/' + income.id);
	expect((await updated.json() as { status: string }).status).toBe('Menunggu Approval');
	const voided = await finance.patch('/api/collections/transactions/records/' + income.id, { data: { status: 'Void', reason: 'E2E cleanup' } });
	expect(voided.ok()).toBeTruthy();
	expect((await finance.delete('/api/collections/transactions/records/' + income.id)).ok()).toBeTruthy();
});

test('threshold changes are audited with old and new values', async () => {
	const admin = contexts.Admin!;
	const settingsResponse = await admin.get('/api/collections/settings/records?perPage=1');
	const settings = (await settingsResponse.json() as { items: { id: string; threshold: number }[] }).items[0];
	const originalThreshold = settings.threshold;
	try {
		const changed = await admin.patch('/api/collections/settings/records/' + settings.id, { data: { threshold: originalThreshold + 1 } });
		expect(changed.ok()).toBeTruthy();
		const logsResponse = await admin.get('/api/collections/audit_logs/records?perPage=200');
		const logs = (await logsResponse.json() as { items: { action: string; before?: { threshold?: number }; after?: { threshold?: number } }[] }).items;
		expect(logs.some(log => log.action === 'Ubah batas approval' && log.before?.threshold === originalThreshold && log.after?.threshold === originalThreshold + 1)).toBeTruthy();
	} finally {
		const restored = await admin.patch('/api/collections/settings/records/' + settings.id, { data: { threshold: originalThreshold } });
		expect(restored.ok(), 'Test database threshold should be restored').toBeTruthy();
	}
});

test('login rejects an invalid password with a visible error', async ({ browser, baseURL }) => {
	const context = await browser.newContext();
	const page = await context.newPage();
	await page.goto(baseURL + '/login');
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Alamat email').fill('invalid-' + randomUUID() + '@aitoma.example');
	await page.getByPlaceholder('Masukkan password').fill('invalid-' + randomUUID());
	await page.getByRole('button', { name: /Masuk ke Aitoma Finance/ }).click();
	await expect(page.getByRole('alert')).toContainText('password tidak sesuai');
	await context.close();
});

test('pending transaction cannot be downgraded and maker cannot approve it', async () => {
	const admin = contexts.Admin!;
	const finance = contexts.Finance!;
	const manager = contexts.Manager!;
	const adminExpense = await createExpense(admin, 'E2E-SELF-' + randomUUID().slice(0, 8), threshold + 100);
	expect(adminExpense.status).toBe('Menunggu Approval');
	expect(adminExpense.owner).toBeTruthy();
	expect(adminExpense.approval_threshold).toBe(threshold);
	for (const role of ['Admin', 'Manager'] as const) {
		const notifications = await contexts[role]!.get('/api/collections/notifications/records?perPage=100');
		expect(notifications.ok()).toBeTruthy();
		expect((await notifications.json() as { items: { message: string }[] }).items.some(item => item.message.includes(adminExpense.id) || item.message.includes('E2E-SELF-'))).toBeTruthy();
	}

	const selfApproval = await admin.post('/aitoma/approve', { data: { id: adminExpense.id, status: 'Disetujui', notes: 'self-approval test' } });
	expect(selfApproval.status()).toBe(403);
	const decision = await manager.post('/aitoma/approve', { data: { id: adminExpense.id, status: 'Disetujui', notes: 'Approved by a different Manager' } });
	expect(decision.ok()).toBeTruthy();
	const finalExpense = await admin.get('/api/collections/transactions/records/' + adminExpense.id);
	expect((await finalExpense.json() as { status: string }).status).toBe('Disetujui');

	const financeExpense = await createExpense(finance, 'E2E-PENDING-' + randomUUID().slice(0, 8), threshold + 100);
	const downgrade = await finance.patch('/api/collections/transactions/records/' + financeExpense.id, { data: { status: 'Draft' } });
	expect(downgrade.status()).toBe(400);
	const deletePending = await finance.delete('/api/collections/transactions/records/' + financeExpense.id);
	expect(deletePending.status()).toBe(400);
	const voided = await finance.patch('/api/collections/transactions/records/' + financeExpense.id, { data: { status: 'Void', reason: 'E2E cleanup' } });
	expect(voided.ok()).toBeTruthy();
	expect((await finance.delete('/api/collections/transactions/records/' + financeExpense.id)).ok()).toBeTruthy();
});

test('bill payment waits for approval and invoice payments cannot overpay concurrently', async () => {
	const finance = contexts.Finance!;
	const admin = contexts.Admin!;
	const manager = contexts.Manager!;
	const billAmount = threshold + 250000;
	const billResponse = await finance.post('/api/collections/bills/records', {
		data: { number: 'E2E-BILL-' + randomUUID().slice(0, 8), vendor: vendorId, account: accountId, amount: billAmount, paid: 0, due: new Date().toISOString().slice(0, 10), status: 'Belum Bayar' },
	});
	expect(billResponse.ok()).toBeTruthy();
	const bill = await billResponse.json() as { id: string };
	const billPayment = await finance.post('/aitoma/bill-pay', { data: { id: bill.id, date: new Date().toISOString().slice(0, 10), amount: billAmount, account: accountId } });
	expect(billPayment.ok()).toBeTruthy();
	expect((await billPayment.json() as { status: string }).status).toBe('Menunggu Approval');
	expect((await (await admin.get('/api/collections/bills/records/' + bill.id)).json() as { paid: number }).paid).toBe(0);
	const pending = await admin.get('/api/collections/transactions/records?filter=' + encodeURIComponent('bill = "' + bill.id + '"'));
	const pendingRows = await pending.json() as { items: { id: string }[] };
	expect(pendingRows.items).toHaveLength(1);
	expect((await manager.post('/aitoma/approve', { data: { id: pendingRows.items[0].id, status: 'Disetujui', notes: 'Approved E2E bill payment' } })).ok()).toBeTruthy();
	expect((await (await admin.get('/api/collections/bills/records/' + bill.id)).json() as { paid: number }).paid).toBe(billAmount);

	const invoice = await finance.post('/api/collections/invoices/records', {
		data: { number: 'E2E-INV-' + randomUUID().slice(0, 8), client: clientId, account: accountId, date: new Date().toISOString().slice(0, 10), due: new Date().toISOString().slice(0, 10), total: 1000000, paid: 0, status: 'Terkirim', token: randomUUID().replaceAll('-', '') },
	});
	expect(invoice.ok()).toBeTruthy();
	const invoiceId = (await invoice.json() as { id: string }).id;
	const pay = () => finance.post('/aitoma/pay', { data: { id: invoiceId, date: new Date().toISOString().slice(0, 10), amount: 600000, account: accountId, method: 'Transfer Bank' } });
	const results = await Promise.all([pay(), pay()]);
	expect(results.map(result => result.status()).sort()).toEqual([200, 400]);
	const updatedInvoice = await admin.get('/api/collections/invoices/records/' + invoiceId);
	expect((await updatedInvoice.json() as { paid: number }).paid).toBe(600000);
});

test('each role sees its own dashboard and Viewer gets no transaction navigation', async ({ browser, baseURL }) => {
	for (const role of ['Admin', 'Finance', 'Manager', 'Viewer'] as const) {
		const user = credentials[role]!;
		const context = await browser.newContext();
		const page = await context.newPage();
		const pageErrors: string[] = [];
		page.on('pageerror', error => pageErrors.push(error.message));
		page.on('console', message => { if (message.type() === 'error') pageErrors.push(message.text()); });
		await page.goto(baseURL + '/login');
		await page.waitForLoadState('networkidle');
		await page.getByLabel('Alamat email').fill(user.email);
		await page.getByPlaceholder('Masukkan password').fill(user.password);
		await page.getByRole('button', { name: /Masuk ke Aitoma Finance/ }).click();
		await expect(page).toHaveURL(/\/app\/dashboard/);
		await expect(page.locator('body')).not.toContainText(/nav\.[a-z0-9._-]+/i);
		expect(pageErrors, `${role} dashboard console errors`).toEqual([]);

		if (role === 'Admin') {
			await expect(page.getByRole('heading', { name: 'Pusat Kendali Admin' })).toBeVisible();
			await expect(page.getByRole('link', { name: 'Manajemen pengguna' })).toBeVisible();
		} else if (role === 'Finance') {
			await expect(page.getByRole('heading', { name: 'Ruang Kerja Finance' })).toBeVisible();
			await expect(page.getByRole('link', { name: /Buat invoice/ })).toBeVisible();
		} else if (role === 'Manager') {
			await expect(page.getByText('PUSAT KEPUTUSAN')).toBeVisible();
			await expect(page.getByRole('link', { name: /Buka antrean approval/ })).toBeVisible();
			await expect(page.getByRole('button', { name: /Tambah cepat/ })).toHaveCount(0);
		} else {
			await expect(page.getByRole('heading', { name: 'Ringkasan Keuangan' })).toBeVisible();
			await expect(page.getByRole('link', { name: 'Lihat laporan' })).toHaveCount(0);
			await expect(page.getByRole('link', { name: 'Laporan' })).toBeVisible();
			await expect(page.getByRole('link', { name: 'Transaksi' })).toHaveCount(0);
			await expect(page.getByRole('button', { name: /Tambah cepat/ })).toHaveCount(0);
		}
		await context.close();
	}
});
