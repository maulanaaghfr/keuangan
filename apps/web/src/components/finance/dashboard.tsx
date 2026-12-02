import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Plus, Download, Wallet, CircleDollarSign, CalendarDays, Zap, CircleAlert, ShieldCheck, MailX, CheckCircle2, X } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useNavigate as useRRNavigate } from 'react-router';
import type { FinanceData, ViewerDashboardData } from '@/lib/finance-data';
import { rupiah, saldo, dateLabel, effectiveStatus, exportExcel, type Row } from '@/lib/finance';
import { StatusBadge } from '@/components/finance/status-badge';
import { useLang } from '@/lib/i18n';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { toast } from 'sonner';
import { errorText } from '@/lib/finance';

type SplitRisk = { vendor: string; count: number; total: number; numbers: string[]; from: string; to: string };
type ManagerInsights = { splitRisks: SplitRisk[]; belowThreshold: { count: number; total: number } };

export function Dashboard(props: { data: FinanceData; role: string }) {
  if (props.role === 'Viewer') return <ViewerDashboard data={props.data.viewerDashboard} />;
  return <OperationalDashboard {...props} />;
}

function ViewerDashboard({ data }: { data?: ViewerDashboardData }) {
  if (!data) return <main className="page"><h1>Dashboard Viewer</h1><p className="mt-2 text-sm text-red-600">Ringkasan agregat tidak tersedia. Muat ulang halaman atau hubungi Admin.</p></main>;
  const cards = [
    { label: 'Saldo kas', value: data.kpis.balance },
    { label: 'Pemasukan bulan ini', value: data.kpis.income },
    { label: 'Pengeluaran bulan ini', value: data.kpis.expense },
    { label: 'Piutang berjalan', value: data.kpis.receivables },
  ];
  const colors = ['#1e3a8a', '#4f46e5', '#8197c3', '#b8c6e1', '#dbe3f0'];
  return <main className="page entrance">
    <div className="mb-5 flex items-center gap-2 text-[10px] muted"><span>Utama</span><ChevronRight size={12}/><span className="text-foreground">Dashboard</span></div>
    <div className="mb-6"><h1>Ringkasan Keuangan</h1><p className="mt-2 text-xs muted">Ikhtisar agregat tanpa akses ke data transaksi atau identitas pihak terkait.</p></div>
    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(card=><section className="panel p-5" key={card.label}><p className="text-xs muted">{card.label}</p><p className="numeric mt-3 text-2xl font-semibold">{rupiah(card.value)}</p></section>)}</div>
    <div className="mb-6 grid gap-5 xl:grid-cols-[1.7fr_1fr]">
      <section className="panel p-5"><h2 className="text-sm font-semibold">Arus kas enam bulan</h2><p className="mt-1 text-[10px] muted">Transaksi yang telah disetujui saja</p><div className="mt-4 h-[260px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.trend}><CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e2e8f0"/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fontSize:10,fill:'#64748b'}}/><YAxis tickFormatter={v=>v/1000000+' jt'} axisLine={false} tickLine={false} tick={{fontSize:10,fill:'#64748b'}}/><Tooltip formatter={v=>rupiah(v)}/><Area type="monotone" dataKey="income" name="Pemasukan" stroke="#1e3a8a" fill="#dbeafe" fillOpacity={0.7}/><Area type="monotone" dataKey="expense" name="Pengeluaran" stroke="#94a3b8" fill="#f1f5f9" fillOpacity={0.7}/></AreaChart></ResponsiveContainer></div></section>
      <section className="panel p-5"><h2 className="text-sm font-semibold">Komposisi pengeluaran</h2><div className="relative h-[225px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.categories} dataKey="value" nameKey="name" innerRadius={58} outerRadius={80} paddingAngle={3} stroke="none">{data.categories.map((_,i)=><Cell key={i} fill={colors[i%colors.length]}/>)}</Pie><Tooltip formatter={v=>rupiah(v)}/></PieChart></ResponsiveContainer></div><div className="space-y-2">{data.categories.slice(0,5).map((c,i)=><div key={c.name} className="flex items-center gap-2 text-[10px]"><i className="h-2 w-2 rounded-full" style={{background:colors[i%colors.length]}}/><span className="flex-1 muted">{c.name}</span><span className="numeric">{rupiah(c.value)}</span></div>)}</div></section>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="panel overflow-hidden"><div className="p-5"><h2 className="text-sm font-semibold">Ringkasan proyek</h2><p className="mt-1 text-[10px] muted">Lima proyek berdasarkan pemasukan tercatat</p></div><div className="overflow-auto"><table className="data-table"><thead><tr><th>Proyek</th><th>Pemasukan</th><th>Pengeluaran</th><th>Profit</th></tr></thead><tbody>{data.projects.map(p=><tr key={p.name}><td>{p.name}</td><td className="money">{rupiah(p.income)}</td><td className="money">{rupiah(p.expense)}</td><td className="money">{rupiah(p.profit)}</td></tr>)}</tbody></table>{!data.projects.length&&<p className="p-8 text-center text-xs muted">Belum ada data proyek.</p>}</div></section>
      <section className="panel p-5"><h2 className="text-sm font-semibold">Aging piutang</h2><p className="mt-1 text-[10px] muted">Saldo tagihan menurut umur jatuh tempo</p><div className="mt-4 space-y-3">{data.aging.map(row=><div key={row.bucket} className="flex items-center justify-between border-b pb-3 last:border-0"><span className="text-xs">{row.bucket}<small className="ml-2 muted">{row.count} tagihan</small></span><span className="numeric text-xs font-medium">{rupiah(row.amount)}</span></div>)}</div></section>
    </div>
  </main>;
}

function OperationalDashboard({ data, role }: { data: FinanceData; role: string }) {
  const { t } = useLang();
  const go = useRRNavigate();
  const [managerInsights, setManagerInsights] = useState<ManagerInsights>({ splitRisks: [], belowThreshold: { count: 0, total: 0 } });
  const canWrite = ['Admin', 'Finance'].includes(role);
  const canApprove = ['Admin', 'Manager'].includes(role);
  const roleTitle: Record<string, string> = {
    Admin: 'Pusat Kendali Admin',
    Finance: 'Ruang Kerja Finance',
    Manager: 'Tinjauan Manager',
    Viewer: t('dash.judul'),
  };
  const roleMessage: Record<string, string> = {
    Admin: 'Admin · Akses penuh ke operasional dan administrasi.',
    Finance: 'Finance · Kelola operasional keuangan; keputusan approval ditangani Manager.',
    Manager: 'Mode baca untuk data operasional; Manager tetap dapat memutuskan approval pengeluaran di atas batas.',
    Viewer: 'Viewer · Akses hanya untuk Dashboard dan Laporan.',
  };
  const roleTone: Record<string, string> = {
    Admin: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    Finance: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    Manager: 'border-amber-200 bg-amber-50 text-amber-800',
    Viewer: 'border-slate-200 bg-slate-50 text-slate-700',
  };
  const currentMonth = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }).slice(0, 7);
  const [period, setPeriod] = useState(currentMonth);
  const [range, setRange] = useState('month');
  const [onboarded, setOnboarded] = useState(typeof window !== 'undefined' && localStorage.getItem('onboarded') === '1');
  useEffect(() => {
    if (!['Admin', 'Manager'].includes(role)) return;
    let active = true;
    pb.send<ManagerInsights>('/aitoma/manager-insights', { method: 'GET' })
      .then(result => { if (active) setManagerInsights(result); })
      .catch(error => { if (active) toast.error(errorText(error)); });
    return () => { active = false; };
  }, [role]);
  const tx = data.transactions || [];
  const accounts = data.accounts || [];
  const invoices = data.invoices || [];
  const approved = tx.filter(t => t.status === 'Disetujui');
  const monthSpan = range === 'year' ? 12 : range === 'quarter' ? 3 : 1;
  const endMonth = range === 'month' ? period : currentMonth;
  const endMonthDate = new Date(endMonth + '-01T00:00:00Z');
  const rangeStart = new Date(Date.UTC(endMonthDate.getUTCFullYear(), endMonthDate.getUTCMonth() - monthSpan + 1, 1)).toISOString().slice(0, 10);
  const monthEnd = new Date(Date.UTC(endMonthDate.getUTCFullYear(), endMonthDate.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  const rangeEnd = endMonth === currentMonth && todayKey < monthEnd ? todayKey : monthEnd;
  const rangeStartDate = new Date(rangeStart + 'T00:00:00Z');
  const previousStartDate = new Date(Date.UTC(rangeStartDate.getUTCFullYear(), rangeStartDate.getUTCMonth() - monthSpan, 1));
  const previousStart = previousStartDate.toISOString().slice(0, 10);
  const elapsedDays = Math.floor((Date.parse(rangeEnd + 'T00:00:00Z') - Date.parse(rangeStart + 'T00:00:00Z')) / 86400000);
  const previousEnd = new Date(previousStartDate.getTime() + elapsedDays * 86400000).toISOString().slice(0, 10);
  const inRange = (t: Row) => String(t.date).slice(0, 10) >= rangeStart && String(t.date).slice(0, 10) <= rangeEnd;
  const month = approved.filter(inRange);
  const income = month.filter(t => t.type === 'Pemasukan').reduce((s, t) => s + Number(t.amount), 0);
  const expense = month.filter(t => t.type === 'Pengeluaran').reduce((s, t) => s + Number(t.amount) + Number(t.fee || 0), 0);
  const total = accounts.reduce((s, a) => s + saldo(a, tx), 0);
  const receivable = invoices.filter(i => !['Draft', 'Dibatalkan'].includes(String(i.status))).reduce((s, i) => s + Number(i.total) - Number(i.paid || 0), 0);
  const previous = approved.filter(t => String(t.date).slice(0, 10) >= previousStart && String(t.date).slice(0, 10) <= previousEnd);
  const delta = (type: string, current: number) => { const v = previous.filter(t => t.type === type).reduce((s, t) => s + Number(t.amount) + (type === 'Pengeluaran' ? Number(t.fee || 0) : 0), 0); return v ? (current - v) / v * 100 : null; };

  const trend = Array.from({ length: 12 }, (_, i) => { const dt = new Date(Date.UTC(endMonthDate.getUTCFullYear(), endMonthDate.getUTCMonth() - 11 + i, 1)); const m = dt.toISOString().slice(0, 7); const rows = approved.filter(t => String(t.date).startsWith(m)); return { month: dt.toLocaleString('id-ID', { month: 'short', timeZone: 'UTC' }), Pemasukan: rows.filter(t => t.type === 'Pemasukan').reduce((s, t) => s + Number(t.amount), 0), Pengeluaran: rows.filter(t => t.type === 'Pengeluaran').reduce((s, t) => s + Number(t.amount) + Number(t.fee || 0), 0) }; });
  const spark = trend.map(d => d.Pemasukan - d.Pengeluaran);
  const categories = (data.categories || []).filter(c => c.type === 'Pengeluaran').map(c => ({ name: String(c.name), value: month.filter(t => t.category === c.id).reduce((s, t) => s + Number(t.amount), 0) })).filter(c => c.value > 0);
  const colors = ['#1e3a8a', '#4f46e5', '#8197c3', '#b8c6e1', '#dbe3f0'];
  const latest = [...tx].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 10);
  const lookup = (name: string, id: unknown) => data[name]?.find(r => r.id === id)?.name || '—';

  const overdue = invoices.filter(i => Number(i.total) > Number(i.paid || 0) && effectiveStatus(i) === 'Terlambat');
  const approvalThreshold = Number(data.settings?.[0]?.threshold ?? 5000000);
  const pending = tx.filter(t => t.status === 'Menunggu Approval' && t.type === 'Pengeluaran' && (role !== 'Manager' || Number(t.amount) > Number(t.approval_threshold || approvalThreshold)));
  const pendingAmount = pending.reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  const pendingForReview = [...pending].sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0)).slice(0, 4);
  const outstandingInvoices = invoices.filter(invoice => Number(invoice.total) > Number(invoice.paid || 0) && !['Draft', 'Dibatalkan'].includes(String(invoice.status)));
  const todayTransactions = tx.filter(transaction => String(transaction.date).slice(0, 10) === todayKey).length;
  const recentAudit = (data.audit_logs || []).slice(0, 4);
  const failedEmails = (data.email_queue || []).filter(q => q.status === 'Gagal');
  const budgetAlerts = (data.budgets || []).map(b => { const spent = (data.transactions || []).filter(t => t.status === 'Disetujui' && t.type === 'Pengeluaran' && (!b.category || t.category === b.category) && (!b.project || t.project === b.project) && String(t.date) >= String(b.start) && String(t.date) <= String(b.end)).reduce((s, t) => s + Number(t.amount) + Number(t.fee || 0), 0); return { b, pct: Number(b.amount) ? spent / Number(b.amount) * 100 : 0 }; }).filter(x => x.pct >= 80);

  const checklist = [
    { label: 'Isi data perusahaan', done: Boolean(data.settings?.[0]?.company) },
    { label: 'Tambah rekening kas', done: accounts.length > 0 },
    { label: 'Tambah klien', done: (data.clients || []).length > 0 },
    { label: 'Buat invoice pertama', done: invoices.length > 0 },
    { label: 'Atur email', done: Boolean(data.settings?.[0]?.mode) },
  ];
  const checklistDone = checklist.filter(c => c.done).length;

  const cards = [
    { name: t('dash.pemasukan'), value: income, Icon: ArrowDownLeft, change: delta('Pemasukan', income), favorableWhenPositive: true, color: 'emerald' },
    { name: t('dash.pengeluaran'), value: expense, Icon: ArrowUpRight, change: delta('Pengeluaran', expense), favorableWhenPositive: false, color: 'red' },
    { name: t('dash.piutang'), value: receivable, Icon: CircleDollarSign, change: null, favorableWhenPositive: false, color: 'blue' },
  ];

  return (
    <main className="page entrance">
      <div className="mb-5 flex items-center gap-2 text-[10px] muted"><span>Utama</span><ChevronRight size={12} /><span className="text-foreground">{t('dash.judul')}</span></div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div><h1>{roleTitle[role] || roleTitle.Viewer}</h1><p className="mt-2 text-xs muted">{t('dash.salam')}</p></div>
        <div className="flex gap-2">
          <label className="btn"><CalendarDays size={14} /><select aria-label="Periode" className="bg-transparent text-xs" value={range} onChange={e => setRange(e.target.value)}><option value="month">Bulan ini</option><option value="quarter">3 bulan</option><option value="year">Tahun ini</option></select></label>
          {range === 'month' && <select aria-label="Bulan" className="field !w-auto !min-h-9 text-xs" value={period} onChange={e => setPeriod(e.target.value)}>{Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(endMonthDate.getUTCFullYear(), endMonthDate.getUTCMonth() - i, 1)); return <option key={i} value={d.toISOString().slice(0, 7)}>{d.toLocaleString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</option>; })}</select>}
          <button className="btn" onClick={() => void exportExcel(month, 'Ringkasan Aitoma')}><Download size={14} /><span className="hidden sm:inline">{t('dash.unduh')}</span></button>
          {canWrite && <Link to="/app/transaksi?new=1" className="btn primary"><Plus size={14} />{t('dash.transaksiBaru')}</Link>}
        </div>
      </div>
      {role === 'Admin' && (
        <section className="panel mb-6 overflow-hidden border-indigo-200">
          <div className="grid gap-5 p-5 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <span className="badge blue">ADMINISTRASI & PENGAWASAN</span>
              <h2 className="mt-3 text-lg font-semibold">Kelola akses dan kontrol perusahaan</h2>
              <p className="mt-1 max-w-xl text-xs muted">{roleMessage.Admin} Atur pengguna, batas approval, periode, dan pantau aktivitas dari satu tempat.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/app/pengguna" className="btn primary">Manajemen pengguna</Link>
                <Link to="/app/pengaturan" className="btn">Pengaturan perusahaan</Link>
                <Link to="/app/audit" className="btn">Log aktivitas</Link>
                <Link to="/app/kunci-periode" className="btn">Kunci periode</Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Link to="/app/approval" className="rounded-lg border bg-indigo-50/60 p-4">
                <p className="text-[10px] muted">Menunggu approval</p>
                <p className="mt-2 text-2xl font-semibold">{pending.length}</p>
                <p className="mt-1 text-[10px] text-primary">{rupiah(pendingAmount)} perlu ditinjau</p>
              </Link>
              <Link to="/app/backup" className="rounded-lg border bg-secondary p-4">
                <p className="text-[10px] muted">Data operasional</p>
                <p className="mt-2 text-2xl font-semibold">{accounts.length + invoices.length + tx.length}</p>
                <p className="mt-1 text-[10px] muted">rekening, invoice, transaksi</p>
              </Link>
              <div className="col-span-2 rounded-lg border p-4">
                <p className="text-[10px] muted">Aktivitas administrasi terbaru</p>
                {recentAudit.length ? <div className="mt-2 space-y-2">{recentAudit.map(log => <div key={log.id} className="flex items-center justify-between gap-3 text-xs"><span className="truncate font-medium">{String(log.module || 'Sistem')} · {String(log.action || 'Aktivitas')}</span><span className="shrink-0 text-[10px] muted">{dateLabel(log.created)}</span></div>)}</div> : <p className="mt-2 text-xs muted">Belum ada aktivitas tercatat.</p>}
              </div>
            </div>
          </div>
        </section>
      )}
      {role === 'Finance' && (
        <section className="panel mb-6 overflow-hidden border-emerald-200">
          <div className="grid gap-5 p-5 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <span className="badge good">OPERASIONAL KEUANGAN</span>
              <h2 className="mt-3 text-lg font-semibold">Pencatatan dan tindak lanjut harian</h2>
              <p className="mt-1 max-w-xl text-xs muted">{roleMessage.Finance} Catat arus kas, kelola tagihan, dan pantau pekerjaan yang perlu ditindaklanjuti.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/app/transaksi?new=1&type=Pemasukan" className="btn"><ArrowDownLeft size={14} className="text-emerald-600" />Catat pemasukan</Link>
                <Link to="/app/transaksi?new=1&type=Pengeluaran" className="btn"><ArrowUpRight size={14} className="text-red-500" />Catat pengeluaran</Link>
                <Link to="/app/invoice?new=1" className="btn primary"><Plus size={14} />Buat invoice</Link>
                <Link to="/app/rekonsiliasi" className="btn">Rekonsiliasi</Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Link to="/app/transaksi" className="rounded-lg border bg-emerald-50/60 p-4">
                <p className="text-[10px] muted">Transaksi hari ini</p>
                <p className="mt-2 text-2xl font-semibold">{todayTransactions}</p>
                <p className="mt-1 text-[10px] text-emerald-700">Buka buku transaksi</p>
              </Link>
              <Link to="/app/invoice" className="rounded-lg border bg-secondary p-4">
                <p className="text-[10px] muted">Invoice belum lunas</p>
                <p className="mt-2 text-2xl font-semibold">{outstandingInvoices.length}</p>
                <p className="mt-1 text-[10px] muted">{rupiah(receivable)} masih tertagih</p>
              </Link>
              <Link to="/app/hutang" className="col-span-2 flex items-center justify-between gap-3 rounded-lg border p-4">
                <span><span className="block text-xs font-semibold">Kelola tagihan vendor</span><span className="mt-1 block text-[10px] muted">Catat hutang dan pembayaran keluar</span></span>
                <ChevronRight size={16} className="muted" />
              </Link>
            </div>
          </div>
        </section>
      )}
      {role === 'Manager' && (
        <section className="panel mb-6 overflow-hidden border-amber-200">
          <div className="grid gap-5 p-5 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="rounded-lg bg-amber-50 p-5">
              <span className="badge wait">PUSAT KEPUTUSAN</span>
              <h2 className="mt-3 text-lg font-semibold">Pengeluaran menunggu keputusan</h2>
              <p className="mt-1 text-xs muted">{roleMessage.Manager}</p>
              <p className="numeric mt-5 text-2xl font-semibold">{rupiah(pendingAmount)}</p>
              <p className="text-[10px] muted">{pending.length} transaksi menunggu ditinjau</p>
              <Link to="/app/approval" className="btn primary mt-4"><ShieldCheck size={14} />Buka antrean approval</Link>
            </div>
            <div>
              <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">Prioritas tinjauan</h3><span className="text-[10px] muted">Nominal terbesar</span></div>
              {pendingForReview.length ? <div className="divide-y rounded-lg border">{pendingForReview.map(transaction => <div key={transaction.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0"><p className="truncate text-xs font-medium">{String(transaction.description || transaction.number || 'Pengeluaran')}</p><p className="mt-1 text-[10px] muted">{transaction.number} · {dateLabel(transaction.date)}</p></div>
                <span className="numeric shrink-0 text-xs font-semibold">{rupiah(transaction.amount)}</span>
              </div>)}</div> : <div className="rounded-lg border border-dashed p-8 text-center"><ShieldCheck className="mx-auto mb-2 text-emerald-600" size={22} /><p className="text-xs font-medium">Tidak ada keputusan tertunda</p><p className="mt-1 text-[10px] muted">Antrean approval sedang kosong.</p><p className="mt-3 text-[10px] muted">{managerInsights.belowThreshold.count} pengeluaran bulan ini, total {rupiah(managerInsights.belowThreshold.total)}, otomatis disetujui karena nilainya sama dengan atau di bawah batas.</p></div>}
            </div>
          </div>
        </section>
      )}
      {['Admin', 'Manager'].includes(role) && managerInsights.splitRisks.length > 0 && <section className="panel mb-6 border-amber-300 bg-amber-50/70 p-5"><h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900"><CircleAlert size={16}/>Pola pengeluaran perlu ditinjau</h2><p className="mt-1 text-[10px] text-amber-800">Beberapa transaksi ke vendor yang sama dalam tujuh hari melewati batas approval secara gabungan. Ini peringatan untuk ditinjau, bukan keputusan otomatis.</p><div className="mt-3 space-y-2">{managerInsights.splitRisks.map((risk,index)=><div key={risk.vendor+'-'+index} className="flex flex-wrap justify-between gap-2 rounded-lg border border-amber-200 bg-white/70 p-3 text-xs"><span><b>{risk.vendor}</b> · {risk.count} transaksi ({risk.from}–{risk.to})</span><span className="numeric font-semibold">{rupiah(risk.total)}</span></div>)}</div></section>}
      {role === 'Viewer' && <div className={'mb-6 rounded-lg border px-4 py-3 text-xs ' + (roleTone.Viewer)}>{roleMessage.Viewer}</div>}

      {role === 'Admin' && !onboarded && (
        <section className="panel mb-6 p-5">
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-sm font-semibold"><Zap size={15} className="text-primary" />{t('common.mulaiCepat')}</h2><button onClick={() => { localStorage.setItem('onboarded', '1'); setOnboarded(true); }}><X size={16} className="muted" /></button></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-5">{checklist.map(c => <Link key={c.label} to="/app/pengaturan" className={'flex items-center gap-2 rounded-lg border p-3 text-xs ' + (c.done ? 'border-emerald-200 bg-emerald-50' : 'hover:bg-secondary')}><CheckCircle2 size={15} className={c.done ? 'text-emerald-600' : 'text-slate-300'} /><span className={c.done ? 'text-emerald-700' : ''}>{c.label}</span></Link>)}</div>
          <p className="mt-3 text-[10px] muted">{checklistDone}/{checklist.length} selesai. Klik item untuk melengkapi.</p>
        </section>
      )}

      {/* Hero + summary cards */}
      <div className="mb-6 grid gap-4 xl:grid-cols-4">
        <section className="panel relative overflow-hidden p-5 text-white" style={{ background: 'linear-gradient(135deg,#1e3a8a,#1e40af)' }}>
          <div className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/10" />
          <div className="absolute -bottom-8 -right-2 h-24 w-24 rounded-full bg-white/5" />
          <div className="relative">
            <p className="text-[11px] font-medium text-blue-100">{t('dash.saldo')}</p>
            <p className="numeric mt-3 text-[26px] font-semibold tracking-tight">{rupiah(total)}</p>
            <div className="mt-4 h-10"><ResponsiveContainer width="100%" height="100%"><AreaChart data={spark.map((v, i) => ({ v }))} margin={{ left: 0, right: 0, top: 5, bottom: 0 }}><Area type="monotone" dataKey="v" stroke="#bfdbfe" fill="#ffffff" fillOpacity={0.15} strokeWidth={1.5} /></AreaChart></ResponsiveContainer></div>
            <p className="mt-2 text-[10px] text-blue-100">{accounts.length} {t('dash.akunAktif')}</p>
          </div>
        </section>
        {cards.map(card => (
          <section className="panel p-5" key={card.name}>
            <div className="mb-4 flex items-center justify-between"><p className="text-[11px] font-medium muted">{card.name}</p><span className={'flex h-8 w-8 items-center justify-center rounded-full ' + (card.color === 'emerald' ? 'bg-emerald-50 text-emerald-600' : card.color === 'red' ? 'bg-red-50 text-red-500' : 'bg-blue-50 text-primary')}><card.Icon size={15} /></span></div>
            <p className="numeric text-[24px] font-semibold tracking-tight">{rupiah(card.value)}</p>
            <div className="mt-3 flex items-center gap-2 text-[10px] muted">{card.change !== null && <span className={card.change === 0 ? 'text-slate-500' : ((card.change > 0) === card.favorableWhenPositive ? 'text-emerald-600' : 'text-red-500')}>{card.change.toFixed(1)}%</span>}{t('dash.vsBulan')}</div>
          </section>
        ))}
      </div>

      {/* Attention cards */}
      {(overdue.length > 0 || pending.length > 0 || budgetAlerts.length > 0 || failedEmails.length > 0) && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {overdue.length > 0 && <Link to="/app/invoice" className="panel flex items-center gap-3 p-4 hover:shadow-md"><CircleAlert className="text-red-500" size={20} /><div><p className="text-xs font-semibold">{overdue.length} invoice terlambat</p><p className="text-[10px] muted">Tinjau piutang jatuh tempo</p></div></Link>}
          {pending.length > 0 && (canApprove
            ? <Link to="/app/approval" className="panel flex items-center gap-3 p-4 hover:shadow-md"><ShieldCheck className="text-amber-500" size={20} /><div><p className="text-xs font-semibold">{pending.length} approval menunggu</p><p className="text-[10px] muted">Putuskan pengeluaran</p></div></Link>
            : <div className="panel flex items-center gap-3 p-4"><ShieldCheck className="text-amber-500" size={20} /><div><p className="text-xs font-semibold">{pending.length} approval menunggu</p><p className="text-[10px] muted">Menunggu keputusan Manager</p></div></div>)}
          {budgetAlerts.length > 0 && <Link to="/app/anggaran" className="panel flex items-center gap-3 p-4 hover:shadow-md"><CircleDollarSign className="text-amber-500" size={20} /><div><p className="text-xs font-semibold">{budgetAlerts.length} anggaran hampir habis</p><p className="text-[10px] muted">Realisasi ≥ 80%</p></div></Link>}
          {failedEmails.length > 0 && <Link to="/app/email" className="panel flex items-center gap-3 p-4 hover:shadow-md"><MailX className="text-red-500" size={20} /><div><p className="text-xs font-semibold">{failedEmails.length} email gagal</p><p className="text-[10px] muted">Kirim ulang dari antrean</p></div></Link>}
        </div>
      )}

      {budgetAlerts.length > 0 && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800"><b>Peringatan anggaran:</b> {budgetAlerts.map(x => x.b.name + ' (' + x.pct.toFixed(0) + '%)').join(', ')}. Tinjau di halaman Anggaran.</div>
      )}

      <div className="mb-6 grid gap-5 xl:grid-cols-[1.85fr_1fr]">
        <section className="panel px-5 pt-5">
          <div className="flex justify-between"><div><h2 className="text-sm font-semibold">{t('dash.arusKas')}</h2><p className="mt-1 text-[10px] muted">{t('dash.arusKasSub')}</p></div><span className="btn !min-h-7 !py-1">2026 <ChevronRight size={10} className="rotate-90" /></span></div>
          <div className="mt-4 flex gap-5 text-[10px] muted"><span><i className="mr-2 inline-block h-2 w-2 rounded-full bg-[#1e3a8a]" />Pemasukan</span><span><i className="mr-2 inline-block h-2 w-2 rounded-full bg-[#94a3b8]" />Pengeluaran</span></div>
          <div className="mt-5 h-[250px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{ left: -10, right: 10, top: 10, bottom: 0 }}><defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1e3a8a" stopOpacity={0.25} /><stop offset="100%" stopColor="#1e3a8a" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} /><YAxis tickFormatter={v => v / 1000000 + ' jt'} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} /><Tooltip formatter={v => rupiah(v)} contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 11 }} /><Area type="monotone" dataKey="Pemasukan" stroke="#1e3a8a" strokeWidth={2.5} fill="url(#g1)" /><Area type="monotone" dataKey="Pengeluaran" stroke="#94a3b8" strokeWidth={2} fill="#f1f5f9" fillOpacity={0.5} /></AreaChart></ResponsiveContainer></div>
        </section>
        <section className="panel p-5">
          <h2 className="text-sm font-semibold">{t('dash.kategori')}</h2><p className="mt-1 text-[10px] muted">Distribusi biaya bulan terpilih</p>
          <div className="relative h-[195px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categories} dataKey="value" innerRadius={58} outerRadius={78} paddingAngle={3} stroke="none">{categories.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}</Pie><Tooltip formatter={v => rupiah(v)} contentStyle={{ borderRadius: 8, fontSize: 11 }} /></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-[9px] muted">Total pengeluaran</span><span className="numeric mt-1 text-sm font-semibold">{rupiah(expense)}</span></div></div>
          <div className="space-y-3">{categories.map((c, i) => <div key={c.name} className="flex items-center gap-2 text-[10px]"><i className="h-2 w-2 rounded-full" style={{ background: colors[i % 5] }} /><span className="flex-1 muted">{c.name}</span><span className="numeric font-medium">{rupiah(c.value)}</span></div>)}</div>
        </section>
      </div>

      <div className="mb-6 grid gap-5 xl:grid-cols-[1.85fr_1fr]">
        <section className="panel overflow-hidden">
          <div className="flex items-center justify-between p-5"><div><h2 className="text-sm font-semibold">{t('dash.terbaru')}</h2><p className="mt-1 text-[10px] muted">Aktivitas keuangan terkini</p></div><Link className="flex items-center gap-1 text-[10px] font-medium text-primary" to="/app/transaksi">Lihat semua <ChevronRight size={12} /></Link></div>
          <div className="overflow-auto"><table className="data-table"><thead><tr><th>Transaksi</th><th>Tanggal</th><th>Akun</th><th className="!text-right">Nominal</th><th>Status</th></tr></thead><tbody>{latest.map(t => <tr key={t.id} className="cursor-pointer" onClick={() => go('/app/transaksi?q=' + t.number)}><td><div className="flex items-center gap-3"><span className={'flex h-7 w-7 items-center justify-center rounded-lg ' + (t.type === 'Pemasukan' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500')}>{t.type === 'Pemasukan' ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}</span><span><b className="block text-[10px] font-medium">{String(t.description)}</b><small className="muted">{t.number}</small></span></div></td><td className="muted">{dateLabel(t.date)}</td><td className="muted">{lookup('accounts', t.account)}</td><td className={'money ' + (t.type === 'Pemasukan' ? 'text-emerald-600' : 'text-foreground')}>{t.type === 'Pemasukan' ? '+' : '−'}{rupiah(t.amount)}</td><td><StatusBadge value={t.status} /></td></tr>)}</tbody></table></div>
        </section>
        <section className="panel p-5">
          <div className="flex justify-between"><h2 className="text-sm font-semibold">{t('dash.jatuhTempo')}</h2><Link to="/app/invoice" className="text-[10px] text-primary">Lihat semua</Link></div>
          <p className="mt-1 text-[10px] muted">Tagihan yang perlu ditindaklanjuti</p>
          <div className="mt-5 space-y-5">{invoices.filter(i => Number(i.total) > Number(i.paid || 0)).slice(0, 5).map(i => <Link to={'/app/invoice?q=' + i.number} key={i.id} className="block border-b pb-4 last:border-0"><div className="flex justify-between"><span className="text-[11px] font-semibold">{lookup('clients', i.client)}</span><span className="numeric text-[11px] font-semibold">{rupiah(Number(i.total) - Number(i.paid || 0))}</span></div><div className="mt-2 flex items-center justify-between"><span className="text-[9px] muted">{i.number} · {dateLabel(i.due)}</span><StatusBadge value={effectiveStatus(i)} /></div></Link>)}</div>
          <div className="mt-6 rounded-lg bg-secondary p-4 text-[10px] muted"><p className="mb-1 font-semibold text-foreground">Pengingat otomatis aktif</p>Email H−3, H−1 dan jatuh tempo diproses melalui antrean. Mode simulasi sampai Anda mengaktifkan email.</div>
        </section>
      </div>

      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between p-5"><h2 className="text-sm font-semibold">{t('dash.proyek')}</h2><Link to="/app/proyek" className="text-[10px] text-primary">Semua proyek →</Link></div>
        <div className="overflow-auto"><table className="data-table"><thead><tr><th>Proyek</th><th>Status</th><th>Nilai kontrak</th><th>Terbayar</th><th>Pengeluaran</th><th>Profit</th></tr></thead><tbody>{(data.projects || []).slice(0, 5).map(p => { const rows = approved.filter(t => t.project === p.id); const received = rows.filter(t => t.type === 'Pemasukan').reduce((s, t) => s + Number(t.amount), 0); const spent = rows.filter(t => t.type === 'Pengeluaran').reduce((s, t) => s + Number(t.amount), 0); return <tr key={p.id} className="cursor-pointer" onClick={() => go('/app/proyek?q=' + p.name)}><td className="font-medium">{p.name}</td><td><StatusBadge value={p.status} /></td><td className="money">{rupiah(p.contract)}</td><td className="money">{rupiah(received)}</td><td className="money">{rupiah(spent)}</td><td className="money text-emerald-600">{rupiah(received - spent)}</td></tr>; })}</tbody></table></div>
      </section>
    </main>
  );
}

