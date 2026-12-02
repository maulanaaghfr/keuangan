import { redirect, useRevalidator } from 'react-router';
import type { Route } from './+types/app';
import { requireAuth } from '@/lib/require-auth';
import { loadFinanceData } from '@/lib/finance-data';
import { Dashboard } from '@/components/finance/dashboard';
import { ModuleTable } from '@/components/finance/module-table';
import { Reports } from '@/components/finance/reports';
import { Approval } from '@/components/finance/approval';
import { Profile } from '@/components/finance/profile';
import { Help } from '@/components/finance/help';
import { EmailPage } from '@/components/finance/email-page';
import { Reconciliation } from '@/components/finance/reconciliation';
import { modules } from '@/data/modules';
import { seo } from '@/lib/seo';

export function meta({ matches, location }: Route.MetaArgs) {
	return seo({ matches, location }, { title: 'Ruang Kerja — Aitoma Finance', description: 'Ruang kerja internal keuangan Aitoma untuk transaksi, invoice, approval, laporan, dan pengelolaan kas perusahaan.', noindex: true });
}

const REDIRECTS: Record<string, string> = { 'antrean-email': 'email', 'template-email': 'email' };

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
	const user = requireAuth();
	if (user.disabled) throw redirect('/login');
	let key = params.module || 'dashboard';
	if (REDIRECTS[key]) throw redirect('/app/' + REDIRECTS[key]);
	key = REDIRECTS[key] || key;
	const role = String(user.role || 'Viewer');
	const module = modules.find(m => m.key === key);
	if (module?.admin && role !== 'Admin') throw redirect('/app/dashboard');
	if (key === 'approval' && !['Admin', 'Manager'].includes(role)) throw redirect('/app/dashboard');
	if (role === 'Viewer' && !['dashboard', 'laporan'].includes(key)) throw redirect('/app/dashboard');
	if (!module && !['dashboard', 'laporan', 'approval', 'profil', 'bantuan', 'email', 'rekonsiliasi'].includes(key)) throw new Response('Halaman tidak ditemukan', { status: 404 });
	return { user, data: await loadFinanceData(role), key };
}
clientLoader.hydrate = true as const;

export function HydrateFallback() {
	return <main className="page"><div className="skeleton mb-5 h-9 w-48" /><div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[1, 2, 3, 4].map(i => <div className="skeleton h-32" key={i} />)}</div><div className="skeleton mt-6 h-80" /><p className="mt-4 text-xs muted">Memuat data keuangan...</p></main>;
}

export default function FinancePage({ loaderData }: Route.ComponentProps) {
	const { user, data, key } = loaderData;
	const revalidator = useRevalidator();
	const reload = () => void revalidator.revalidate();
	const role = String(user.role || 'Viewer');
	const module = modules.find(m => m.key === key);
	if (key === 'dashboard') return <Dashboard data={data} role={role} />;
	if (key === 'laporan') return <Reports data={data} role={role} />;
	if (key === 'approval') return <Approval data={data} role={role} reload={reload} />;
	if (key === 'profil') return <Profile role={role} />;
	if (key === 'bantuan') return <Help />;
	if (key === 'email') return <EmailPage data={data} reload={reload} />;
	if (key === 'rekonsiliasi') return <Reconciliation data={data} role={role} reload={reload} />;
	return module ? <ModuleTable key={key} module={module} data={data} role={role} reload={reload} /> : null;
}
