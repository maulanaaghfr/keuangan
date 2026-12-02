import { useEffect, useState } from 'react';
import { Download, ChevronRight } from 'lucide-react';
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { exportExcel, rupiah, dateLabel, createReportPdf, errorText, today, type Row } from '@/lib/finance';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import type { FinanceData } from '@/lib/finance-data';

type ViewerReport = { rows: Record<string, unknown>[]; income: number; expense: number };

export function Reports({ data, role }: { data: FinanceData; role: string }) {
	const now = today();
	const [report, setReport] = useState('Arus Kas');
	const [from, setFrom] = useState(now.slice(0, 4) + '-01-01');
	const [to, setTo] = useState(now);
	const [account, setAccount] = useState('');
	const [viewerReport, setViewerReport] = useState<ViewerReport | null>(null);
	const [viewerError, setViewerError] = useState('');
	const [loading, setLoading] = useState(false);

	useEffect(() => {
		if (role !== 'Viewer') return;
		let active = true;
		setLoading(true);
		setViewerError('');
		pb.send<ViewerReport>('/aitoma/viewer-report', { method: 'POST', body: { report, from, to } })
			.then(result => { if (active) setViewerReport(result); })
			.catch(error => { if (active) setViewerError(errorText(error)); })
			.finally(() => { if (active) setLoading(false); });
		return () => { active = false; };
	}, [role, report, from, to]);

	const tx = (data.transactions || []).filter(t =>
		t.status === 'Disetujui'
		&& String(t.date) >= from
		&& String(t.date) <= to
		&& (!account || t.account === account || t.destination === account),
	);
	const types = role === 'Viewer'
		? ['Arus Kas', 'Per Kategori', 'Per Proyek', 'Piutang (Aging)', 'Hutang (Aging)']
		: ['Arus Kas', 'Laba Rugi', 'Per Kategori', 'Per Proyek', 'Per Klien', 'Piutang (Aging)', 'Hutang (Aging)', 'Anggaran vs Realisasi'];

	let rows: Record<string, unknown>[] = [];
	if (role === 'Viewer') {
		rows = viewerReport?.rows || [];
	} else if (report === 'Piutang (Aging)' || report === 'Hutang (Aging)') {
		const collection = report.startsWith('Piutang') ? 'invoices' : 'bills';
		rows = (data[collection] || [])
			.filter(item => item.status !== 'Draft' && item.status !== 'Dibatalkan' && Number(item.total || item.amount) > Number(item.paid || 0))
			.map(item => {
				const days = Math.max(0, Math.floor((new Date(to + 'T00:00:00Z').getTime() - new Date(String(item.due) + 'T00:00:00Z').getTime()) / 86400000));
				return { Nama: item.number, Tanggal: dateLabel(item.due), Aging: days <= 30 ? '0–30 hari' : days <= 60 ? '31–60 hari' : days <= 90 ? '61–90 hari' : '>90 hari', Nominal: Number(item.total || item.amount) - Number(item.paid || 0) };
			});
	} else if (report === 'Per Proyek' || report === 'Per Klien' || report === 'Per Kategori') {
		const collection = report === 'Per Proyek' ? 'projects' : report === 'Per Klien' ? 'clients' : 'categories';
		const key = collection === 'projects' ? 'project' : collection === 'clients' ? 'client' : 'category';
		rows = (data[collection] || []).map(item => {
			const subset = tx.filter(transaction => transaction[key] === item.id);
			return {
				Nama: item.name,
				Pemasukan: subset.filter(transaction => transaction.type === 'Pemasukan').reduce((sum, transaction) => sum + Number(transaction.amount), 0),
				Pengeluaran: subset.filter(transaction => transaction.type === 'Pengeluaran').reduce((sum, transaction) => sum + Number(transaction.amount) + Number(transaction.fee || 0), 0),
			};
		});
	} else if (report === 'Anggaran vs Realisasi') {
		rows = (data.budgets || []).map(budget => ({
			Nama: budget.name,
			Anggaran: budget.amount,
			Realisasi: tx.filter(transaction => transaction.type === 'Pengeluaran'
				&& (!budget.category || transaction.category === budget.category)
				&& (!budget.project || transaction.project === budget.project),
			).reduce((sum, transaction) => sum + Number(transaction.amount) + Number(transaction.fee || 0), 0),
		}));
	} else {
		rows = tx.map(transaction => ({
			Nama: transaction.number,
			Tanggal: dateLabel(transaction.date),
			Deskripsi: transaction.description,
			Pemasukan: transaction.type === 'Pemasukan' ? transaction.amount : 0,
			Pengeluaran: transaction.type === 'Pengeluaran' ? Number(transaction.amount) + Number(transaction.fee || 0) : 0,
		}));
	}

	const income = role === 'Viewer' ? viewerReport?.income || 0 : tx.filter(t => t.type === 'Pemasukan').reduce((sum, t) => sum + Number(t.amount), 0);
	const expense = role === 'Viewer' ? viewerReport?.expense || 0 : tx.filter(t => t.type === 'Pengeluaran').reduce((sum, t) => sum + Number(t.amount) + Number(t.fee || 0), 0);

	async function pdf() {
		const logo = role !== 'Viewer' && data.settings?.[0]?.logo ? pb.files.getURL(data.settings[0], String(data.settings[0].logo)) : undefined;
		const doc = await createReportPdf(report, from, to, rows, String(data.settings?.[0]?.company || 'Aitoma'), logo);
		doc.save('Laporan ' + report + '.pdf');
	}

	return <main className="page entrance">
		<div className="mb-5 flex gap-2 text-[10px] muted">Perencanaan <ChevronRight size={12} />Laporan</div>
		<div className="mb-6 flex flex-wrap justify-between gap-4"><div><h1>Laporan Keuangan</h1><p className="mt-2 text-xs muted">{role === 'Viewer' ? 'Laporan agregat tanpa rincian transaksi atau identitas pelanggan.' : 'Angka yang jelas untuk keputusan yang lebih baik.'}</p></div><div className="flex gap-2"><button className="btn" disabled={loading || !!viewerError} onClick={() => void pdf()}><Download size={14} />PDF</button><button className="btn primary" disabled={loading || !!viewerError} onClick={() => void exportExcel(rows, 'Laporan ' + report)}><Download size={14} />Excel</button></div></div>
		<section className="panel mb-5 flex flex-wrap gap-3 p-4">
			<select aria-label="Jenis laporan" className="field !w-auto" value={report} onChange={event => setReport(event.target.value)}>{types.map(type => <option key={type}>{type}</option>)}</select>
			<input aria-label="Awal periode" className="field !w-auto" type="date" value={from} max={to} onChange={event => setFrom(event.target.value)} />
			<input aria-label="Akhir periode" className="field !w-auto" type="date" value={to} min={from} onChange={event => setTo(event.target.value)} />
			{role !== 'Viewer' && <select aria-label="Akun laporan" className="field !w-auto" value={account} onChange={event => setAccount(event.target.value)}><option value="">Semua akun</option>{(data.accounts || []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}
		</section>
		{viewerError && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{viewerError}</p>}
		<div className="mb-5 grid gap-4 sm:grid-cols-3">{[['Pemasukan', income], ['Pengeluaran', expense], ['Arus kas bersih', income - expense]].map(([label, value]) => <div className="panel p-5" key={String(label)}><p className="text-xs muted">{label}</p><p className="numeric mt-3 text-2xl font-semibold">{rupiah(value)}</p></div>)}</div>
		<section className="panel mb-5 p-5"><h2 className="font-semibold">Ringkasan periode</h2><div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={[{ name: 'Pemasukan', Nominal: income }, { name: 'Pengeluaran', Nominal: expense }]}><CartesianGrid vertical={false} strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis tickFormatter={value => value / 1000000 + ' jt'} /><Tooltip formatter={value => rupiah(value)} /><Bar dataKey="Nominal" fill="#1e3a8a" radius={[5, 5, 0, 0]} maxBarSize={100} /></BarChart></ResponsiveContainer></div></section>
		<section className="panel overflow-x-auto"><table className="data-table"><thead><tr>{Object.keys(rows[0] || { Nama: '' }).map(key => <th key={key}>{key}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{Object.entries(row).map(([key, value]) => <td key={key} className={typeof value === 'number' ? 'money' : ''}>{typeof value === 'number' ? rupiah(value) : String(value || '—')}</td>)}</tr>)}</tbody></table>{loading ? <p className="py-12 text-center muted">Memuat laporan agregat...</p> : !rows.length && !viewerError && <p className="py-12 text-center muted">Tidak ada pencatatan pada periode ini.</p>}</section>
		<p className="mt-4 text-xs muted">Laporan berbasis kas. Transaksi Draft, Menunggu Approval, Ditolak, dan Void tidak dihitung.</p>
	</main>;
}
