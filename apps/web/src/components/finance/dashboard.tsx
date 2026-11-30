import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Plus, Download, Wallet, CircleDollarSign, CalendarDays, Zap, CircleAlert, ShieldCheck, MailX, CheckCircle2, X } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useNavigate as useRRNavigate } from 'react-router';
import type { FinanceData } from '@/lib/finance-data';
import { rupiah, saldo, dateLabel, effectiveStatus, exportExcel, type Row } from '@/lib/finance';
import { StatusBadge } from '@/components/finance/status-badge';
import { useLang } from '@/lib/i18n';

export function Dashboard({ data, role }: { data: FinanceData; role: string }) {
  const { t } = useLang();
  const go = useRRNavigate();
  const [period, setPeriod] = useState('2026-11');
  const [range, setRange] = useState('month');
  const [onboarded, setOnboarded] = useState(typeof window !== 'undefined' && localStorage.getItem('onboarded') === '1');
  const tx = data.transactions || [];
  const accounts = data.accounts || [];
  const invoices = data.invoices || [];
  const approved = tx.filter(t => t.status === 'Disetujui');
  const inRange = (t: Row) => range === 'year' ? String(t.date).startsWith('2026') : range === 'quarter' ? String(t.date) >= '2026-09' && String(t.date) <= '2026-11' : String(t.date).startsWith(period);
  const month = approved.filter(inRange);
  const income = month.filter(t => t.type === 'Pemasukan').reduce((s, t) => s + Number(t.amount), 0);
  const expense = month.filter(t => t.type === 'Pengeluaran').reduce((s, t) => s + Number(t.amount), 0);
  const total = accounts.reduce((s, a) => s + saldo(a, tx), 0);
  const receivable = invoices.filter(i => i.status !== 'Dibatalkan').reduce((s, i) => s + Number(i.total) - Number(i.paid || 0), 0);
  const prevMonth = period === '2026-01' ? '2025-12' : period.slice(0, 5) + String(Number(period.slice(5)) - 1).padStart(2, '0');
  const previous = approved.filter(t => String(t.date).startsWith(prevMonth));
  const delta = (type: string, current: number) => { const v = previous.filter(t => t.type === type).reduce((s, t) => s + Number(t.amount), 0); return v ? ((current - v) / v * 100).toFixed(1) : '—'; };

  const trend = Array.from({ length: 12 }, (_, i) => { const m = '2026-' + String(i + 1).padStart(2, '0'); const rows = approved.filter(t => String(t.date).startsWith(m)); return { month: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][i], Pemasukan: rows.filter(t => t.type === 'Pemasukan').reduce((s, t) => s + Number(t.amount), 0), Pengeluaran: rows.filter(t => t.type === 'Pengeluaran').reduce((s, t) => s + Number(t.amount), 0) }; });
  const spark = trend.map(d => d.Pemasukan - d.Pengeluaran);
  const categories = (data.categories || []).filter(c => c.type === 'Pengeluaran').map(c => ({ name: String(c.name), value: month.filter(t => t.category === c.id).reduce((s, t) => s + Number(t.amount), 0) })).filter(c => c.value > 0);
  const colors = ['#1e3a8a', '#4f46e5', '#8197c3', '#b8c6e1', '#dbe3f0'];
  const latest = [...tx].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 10);
  const lookup = (name: string, id: unknown) => data[name]?.find(r => r.id === id)?.name || '—';

  const overdue = invoices.filter(i => Number(i.total) > Number(i.paid || 0) && effectiveStatus(i) === 'Terlambat');
  const pending = tx.filter(t => t.status === 'Menunggu Approval');
  const failedEmails = (data.email_queue || []).filter(q => q.status === 'Gagal');
  const budgetAlerts = (data.budgets || []).map(b => { const spent = (data.transactions || []).filter(t => t.status === 'Disetujui' && t.type === 'Pengeluaran' && (!b.category || t.category === b.category) && (!b.project || t.project === b.project) && String(t.date) >= String(b.start) && String(t.date) <= String(b.end)).reduce((s, t) => s + Number(t.amount), 0); return { b, pct: Number(b.amount) ? spent / Number(b.amount) * 100 : 0 }; }).filter(x => x.pct >= 80);

  const checklist = [
    { label: 'Isi data perusahaan', done: Boolean(data.settings?.[0]?.company) },
    { label: 'Tambah rekening kas', done: accounts.length > 0 },
    { label: 'Tambah klien', done: (data.clients || []).length > 0 },
    { label: 'Buat invoice pertama', done: invoices.length > 0 },
    { label: 'Atur email', done: Boolean(data.settings?.[0]?.mode) },
  ];
  const checklistDone = checklist.filter(c => c.done).length;

  const cards = [
    { name: t('dash.pemasukan'), value: income, Icon: ArrowDownLeft, change: delta('Pemasukan', income), color: 'emerald' },
    { name: t('dash.pengeluaran'), value: expense, Icon: ArrowUpRight, change: delta('Pengeluaran', expense), color: 'red' },
    { name: t('dash.piutang'), value: receivable, Icon: CircleDollarSign, change: '', color: 'blue' },
  ];

  return (
    <main className="page entrance">
      <div className="mb-5 flex items-center gap-2 text-[10px] muted"><span>Utama</span><ChevronRight size={12} /><span className="text-foreground">{t('dash.judul')}</span></div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div><h1>{t('dash.judul')}</h1><p className="mt-2 text-xs muted">{t('dash.salam')}</p></div>
        <div className="flex gap-2">
          <label className="btn"><CalendarDays size={14} /><select aria-label="Periode" className="bg-transparent text-xs" value={range} onChange={e => setRange(e.target.value)}><option value="month">Bulan ini</option><option value="quarter">3 bulan</option><option value="year">Tahun ini</option></select></label>
          {range === 'month' && <select aria-label="Bulan" className="field !w-auto !min-h-9 text-xs" value={period} onChange={e => setPeriod(e.target.value)}>{Array.from({ length: 6 }, (_, i) => <option key={i} value={'2026-' + String(i + 6).padStart(2, '0')}>{['Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November'][i]} 2026</option>)}</select>}
          <button className="btn" onClick={() => void exportExcel(month, 'Ringkasan Aitoma')}><Download size={14} /><span className="hidden sm:inline">{t('dash.unduh')}</span></button>
          <Link to="/app/transaksi?new=1" className="btn primary"><Plus size={14} />{t('dash.transaksiBaru')}</Link>
        </div>
      </div>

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
            <div className="mt-3 flex items-center gap-2 text-[10px] muted">{card.change && <span className={card.color === 'emerald' ? 'text-emerald-600' : 'text-red-500'}>{card.change}%</span>}{t('dash.vsBulan')}</div>
          </section>
        ))}
      </div>

      {/* Quick actions */}
      <div className="mb-6 flex flex-wrap gap-2">
        <Link to="/app/transaksi?new=1&type=Pemasukan" className="btn"><ArrowDownLeft size={14} className="text-emerald-600" />{t('dash.catatPemasukan')}</Link>
        <Link to="/app/transaksi?new=1&type=Pengeluaran" className="btn"><ArrowUpRight size={14} className="text-red-500" />{t('dash.catatPengeluaran')}</Link>
        <Link to="/app/invoice?new=1" className="btn primary"><Plus size={14} />{t('dash.buatInvoice')}</Link>
        <Link to="/app/laporan" className="btn"><Download size={14} />{t('dash.lihatLaporan')}</Link>
      </div>

      {/* Attention cards */}
      {(overdue.length > 0 || pending.length > 0 || budgetAlerts.length > 0 || failedEmails.length > 0) && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {overdue.length > 0 && <Link to="/app/invoice" className="panel flex items-center gap-3 p-4 hover:shadow-md"><CircleAlert className="text-red-500" size={20} /><div><p className="text-xs font-semibold">{overdue.length} invoice terlambat</p><p className="text-[10px] muted">Tinjau piutang jatuh tempo</p></div></Link>}
          {pending.length > 0 && <Link to="/app/approval" className="panel flex items-center gap-3 p-4 hover:shadow-md"><ShieldCheck className="text-amber-500" size={20} /><div><p className="text-xs font-semibold">{pending.length} approval menunggu</p><p className="text-[10px] muted">Putuskan pengeluaran</p></div></Link>}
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

