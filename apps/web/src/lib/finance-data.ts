import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { collections, type Row } from '@/lib/finance';

export type ViewerDashboardData = {
	kpis: { balance: number; income: number; expense: number; receivables: number };
	trend: { key: string; month: string; income: number; expense: number }[];
	categories: { name: string; value: number }[];
	projects: { name: string; income: number; expense: number; profit: number }[];
	aging: { bucket: string; count: number; amount: number }[];
};

export type FinanceData = Record<string, Row[]> & {
	viewerDashboard?: ViewerDashboardData;
};

const businessCollections = [
	'accounts',
	'categories',
	'clients',
	'vendors',
	'projects',
	'project_terms',
	'invoices',
	'transactions',
	'recurring_transactions',
	'bills',
	'budgets',
	'notifications',
	'payments',
];

export async function loadFinanceData(role: string): Promise<FinanceData> {
	if (role === 'Viewer') {
		const viewerDashboard = await pb.send<ViewerDashboardData>('/aitoma/viewer-dashboard', { method: 'GET' });
		const data = {} as FinanceData;
		Object.defineProperty(data, 'viewerDashboard', { value: viewerDashboard, enumerable: true });
		return data;
	}

	const names = role === 'Admin'
		? [...collections, 'users', 'approvals', 'payments']
		: [...businessCollections, ...(role === 'Manager' ? ['approvals'] : [])];
	const entries = await Promise.all(names.map(async name => [
		name,
		(await pb.collection(name).getList<Row>(1, 500, { sort: '-created', requestKey: 'finance-' + name })).items,
	] as const));
	const data: FinanceData = Object.fromEntries(entries);
	if (role !== 'Admin') {
		const settings = await pb.send<Row>('/aitoma/config', { method: 'GET' });
		data.settings = settings.id ? [settings] : [];
	}
	return data;
}
