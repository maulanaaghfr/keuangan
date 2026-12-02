import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { LayoutDashboard, ArrowLeftRight, Wallet, Users, FolderKanban, FileText, ChartNoAxesCombined, Settings, Bell, Search, ChevronDown, ChevronRight, Sun, Moon, Menu, LogOut, CircleHelp, ShieldCheck, CalendarClock, Mail, Tags, Archive, LockKeyhole, Building2, PanelLeftClose, CircleDollarSign, Plus, CheckCheck, Globe, Zap, CircleAlert, Receipt } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useLang } from '@/lib/i18n';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { usePocketbaseRecords } from '@/hooks/use-pocketbase-records';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { modules } from '@/data/modules';
import type { Row } from '@/lib/finance';
import { dateLabel } from '@/lib/finance';
import { toast } from 'sonner';

type NavItem = { key: string; label: string; Icon: typeof LayoutDashboard };
const groups: { name: string; items: NavItem[] }[] = [
  { name: 'nav.beranda', items: [{ key: 'dashboard', label: 'nav.dashboard', Icon: LayoutDashboard }] },
  { name: 'nav.keuangan', items: [
    { key: 'transaksi', label: 'nav.transaksi', Icon: ArrowLeftRight },
    { key: 'approval', label: 'nav.approval' as string, Icon: ShieldCheck },
    { key: 'berulang', label: 'nav.berulang' as string, Icon: CalendarClock },
    { key: 'akun-kas', label: 'nav.akun-kas', Icon: Wallet },
    { key: 'rekonsiliasi', label: 'nav.rekonsiliasi', Icon: CheckCheck },
    { key: 'anggaran', label: 'nav.anggaran', Icon: ChartNoAxesCombined },
  ] },
  { name: 'nav.penjualan', items: [
    { key: 'invoice', label: 'nav.invoice', Icon: FileText },
    { key: 'klien', label: 'nav.klien', Icon: Users },
    { key: 'proyek', label: 'nav.proyek', Icon: FolderKanban },
  ] },
  { name: 'nav.pembelian', items: [
    { key: 'hutang', label: 'nav.hutang', Icon: CircleDollarSign },
    { key: 'vendor', label: 'nav.vendor', Icon: Building2 },
  ] },
  { name: 'nav.laporan', items: [{ key: 'laporan', label: 'nav.laporan', Icon: ChartNoAxesCombined }] },
  { name: 'nav.admin', items: [
    { key: 'email', label: 'nav.email', Icon: Mail },
    { key: 'pengguna', label: 'nav.pengguna', Icon: Users },
    { key: 'kategori', label: 'nav.kategori', Icon: Tags },
    { key: 'audit', label: 'nav.audit', Icon: Archive },
    { key: 'kunci-periode', label: 'nav.kunci-periode', Icon: LockKeyhole },
    { key: 'backup', label: 'nav.backup', Icon: Archive },
    { key: 'pengaturan', label: 'nav.pengaturan', Icon: Settings },
  ] },
];

const quickAdd: { key: string; label: string; Icon: typeof Plus }[] = [
  { key: 'transaksi', label: 'quickadd.transaksi', Icon: ArrowLeftRight },
  { key: 'invoice', label: 'quickadd.invoice', Icon: FileText },
  { key: 'klien', label: 'quickadd.klien', Icon: Users },
  { key: 'proyek', label: 'quickadd.proyek', Icon: FolderKanban },
  { key: 'hutang', label: 'quickadd.hutang', Icon: CircleDollarSign },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const { lang, setLang, t } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const role = String(user?.role || 'Viewer');
  const canWrite = ['Admin', 'Finance'].includes(role);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ label: string; path: string; group: string }[]>([]);
  const [dark, setDark] = useState(false);
  const [profile, setProfile] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const notifications = usePocketbaseRecords<Row>('notifications', { sort: '-created', perPage: 20, realtime: true, enabled: !!user && role !== 'Viewer' });
  const roleBadgeClass = role === 'Admin'
    ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
    : role === 'Finance'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : role === 'Manager'
        ? 'border-amber-200 bg-amber-50 text-amber-700'
        : 'border-slate-200 bg-slate-50 text-slate-600';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k' && role !== 'Viewer') { e.preventDefault(); setSearchOpen(v => !v); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); if (canWrite) navigate('/app/transaksi?new=1'); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') { e.preventDefault(); if (canWrite) navigate('/app/invoice?new=1'); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [canWrite, navigate, role]);

  useEffect(() => {
    if (user) { const enabled = canWrite ? user.theme === 'dark' : localStorage.getItem('aitoma-theme-' + user.id) === 'dark'; setDark(enabled); document.documentElement.classList.toggle('dark', enabled); }
  }, [user, canWrite]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => { clearTimeout(timer); timer = setTimeout(() => { logout(); navigate('/login'); }, 30 * 60 * 1000); };
    reset();
    window.addEventListener('pointerdown', reset);
    window.addEventListener('keydown', reset);
    return () => { clearTimeout(timer); window.removeEventListener('pointerdown', reset); window.removeEventListener('keydown', reset); };
  }, [logout, navigate]);

  const isAdmin = role === 'Admin';
  const page = modules.find(m => location.pathname.endsWith(m.key))?.title || ({ dashboard: t('nav.dashboard'), laporan: t('nav.laporan'), approval: t('nav.approval' as string) || 'Antrean Approval', profil: t('nav.profil'), bantuan: t('nav.bantuan'), email: t('nav.email'), rekonsiliasi: t('nav.rekonsiliasi') } as Record<string, string>)[location.pathname.split('/').pop() || 'dashboard'] || t('nav.dashboard');
  const unread = notifications.records.filter(n => !n.read);
  const recent5 = notifications.records.slice(0, 5);

  async function find(q: string) {
    setQuery(q);
    if (q.length < 2) { setResults([]); return; }
    const found = await Promise.all(['transactions', 'invoices', 'clients', 'projects', 'vendors'].map(async name => {
      try {
        const { items } = await pb.collection(name).getList<Row>(1, 6, { filter: pb.filter(name === 'transactions' ? 'description ~ {:q} || number ~ {:q}' : name === 'invoices' ? 'number ~ {:q}' : 'name ~ {:q}', { q }), requestKey: 'search-' + name });
        const mod = modules.find(m => m.collection === name)!;
        return items.map(r => ({ label: String(r.name || r.number || r.description), path: '/app/' + mod.key + '?q=' + encodeURIComponent(String(r.name || r.number || r.description)), group: mod.title }));
      } catch { return []; }
    }));
    setResults(found.flat());
  }

  async function markAllRead() {
    try { await pb.send('/aitoma/read', { method: 'POST', body: {} }); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Notifikasi gagal diperbarui.'); }
  }

  async function toggleTheme() {
    const next = !dark;
    if (user && canWrite) {
      try { await pb.collection('users').update(user.id, { theme: next ? 'dark' : 'light' }); }
      catch (error) { toast.error(error instanceof Error ? error.message : 'Tema gagal disimpan.'); return; }
    } else if (user) localStorage.setItem('aitoma-theme-' + user.id, next ? 'dark' : 'light');
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
  }

  if (isLoading) return <div className="p-12"><div className="skeleton h-16" /></div>;

  return (
    <div>
      {open && <button className="fixed inset-0 z-20 bg-slate-900/40 lg:hidden" aria-label="Tutup menu" onClick={() => setOpen(false)} />}
      <aside className={'sidebar ' + (open ? 'open' : '')} style={collapsed ? { width: 76 } : undefined}>
        <Link to="/app/dashboard" className="flex h-[72px] items-center gap-3 border-b px-6">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-lg font-bold text-primary-foreground">a<span className="text-blue-300">.</span></div>
          {!collapsed && <div><div className="text-[19px] font-semibold tracking-tight">aitoma<span className="text-primary">.</span></div><div className="text-[8px] font-semibold tracking-[3px] muted">FINANCE</div></div>}
        </Link>
        <nav className="flex-1 overflow-y-auto px-4 py-4">
          {groups.map(group => {
            const visible = group.items.filter(it => {
              if (group.name === 'nav.admin' && !isAdmin) return false;
              const mod = modules.find(m => m.key === it.key);
              if (mod?.admin && !isAdmin) return false;
              if (it.key === 'approval' && !['Admin', 'Manager'].includes(role)) return false;
              if (role === 'Viewer' && !['dashboard', 'laporan'].includes(it.key)) return false;
              return true;
            });
            if (!visible.length) return null;
            return (
              <div key={group.name} className="mb-5">
                {!collapsed && <p className="mb-2 px-3 text-[9px] font-semibold tracking-[1.4px] muted">{t(group.name)}</p>}
                {visible.map(({ key, label, Icon }) => (
                  <NavLink onClick={() => setOpen(false)} key={key} to={'/app/' + key} title={t(label)} className={({ isActive }) => 'navlink ' + (isActive ? 'active' : '')}>
                    <Icon size={16} />
                    {!collapsed && <span className="flex-1">{t(label)}</span>}
                    {!collapsed && key === 'approval' && <span className="rounded bg-amber-100 px-1.5 text-[9px] text-amber-700">!</span>}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="border-t p-4">
          {role !== 'Viewer' && <NavLink to="/app/bantuan" className="navlink"><CircleHelp size={16} />{!collapsed && t('nav.bantuan')}</NavLink>}
          <button className="navlink hidden w-full lg:flex" onClick={() => setCollapsed(!collapsed)}><PanelLeftClose size={16} />{!collapsed && 'Ciutkan sidebar'}</button>
        </div>
      </aside>

      <div className="appbody" style={collapsed ? { marginLeft: 76 } : undefined}>
        <header className="topbar">
          <div className="flex items-center gap-3">
            <button onClick={() => setOpen(true)} className="lg:hidden" aria-label="Buka menu"><Menu size={20} /></button>
            <span className="hidden text-xs muted sm:inline">{t('nav.beranda')}</span>
            <ChevronRight className="hidden muted sm:block" size={13} />
            <span className="text-xs font-medium">{page}</span>
          </div>
          <div className="flex items-center gap-4">
            {role !== 'Viewer' && <button className="flex items-center gap-3 text-[11px] muted" onClick={() => setSearchOpen(true)}><Search size={16} /><span className="hidden xl:inline">Cari di Aitoma...</span><kbd className="hidden rounded border px-1.5 py-1 text-[10px] xl:inline">⌘ K</kbd></button>}
            <span className="h-5 border-l" />
            {canWrite && <div className="relative">
              <button className="btn !min-h-8 !px-2.5 primary" onClick={() => setQuickOpen(!quickOpen)} aria-label={t('common.tambahCepat')}><Plus size={14} /><span className="hidden text-[11px] md:inline">{t('common.tambahCepat')}</span><ChevronDown size={11} /></button>
              {quickOpen && <div className="panel absolute right-0 top-11 z-40 w-48 p-1">{quickAdd.map(({ key, label, Icon }) => <button key={key} className="navlink" onClick={() => { setQuickOpen(false); navigate('/app/' + key + '?new=1'); }}><Icon size={14} />{t(label)}</button>)}</div>}
            </div>}
            <button aria-label="Bahasa" className="flex items-center gap-1 text-[11px] font-medium" onClick={() => void setLang(lang === 'id' ? 'en' : 'id')}><Globe size={15} /><span>{lang === 'id' ? 'ID' : 'EN'}</span></button>
            <button aria-label="Ubah mode warna" onClick={() => void toggleTheme()}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
            {role !== 'Viewer' && <div className="relative">
              <button aria-label="Notifikasi" onClick={() => setBellOpen(!bellOpen)}><Bell size={18} />{unread.length > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[8px] font-bold text-white border-2 border-white">{unread.length}</span>}</button>
              {bellOpen && <div className="panel absolute right-0 top-12 z-40 w-80 p-0 overflow-hidden"><div className="flex items-center justify-between border-b p-3"><span className="text-xs font-semibold">Notifikasi</span>{canWrite && <button className="text-[10px] text-primary" onClick={() => void markAllRead()}>Tandai semua dibaca</button>}</div><div className="max-h-80 overflow-auto">{recent5.length ? recent5.map(n => <Link key={n.id} to="/app/notifikasi" onClick={() => setBellOpen(false)} className="block border-b p-3 last:border-0 hover:bg-secondary"><div className="flex items-start gap-2">{!n.read && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />}<div className="flex-1"><p className="text-[11px] font-medium">{n.title}</p><p className="mt-0.5 text-[10px] muted line-clamp-2">{n.message}</p><p className="mt-1 text-[9px] muted">{dateLabel(n.created)}</p></div></div></Link>) : <p className="py-8 text-center text-xs muted">Tidak ada notifikasi.</p>}</div><Link to="/app/notifikasi" onClick={() => setBellOpen(false)} className="block border-t p-3 text-center text-[11px] font-medium text-primary">Lihat semua notifikasi</Link></div>}
            </div>
            }
            <span className="h-6 border-l" />
            <div className="relative">
              <button className="flex items-center gap-2" onClick={() => setProfile(!profile)}>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-primary to-indigo-600 text-xs font-semibold text-white">{String(user?.name || 'AF').slice(0, 2).toUpperCase()}</span>
                <span className="hidden text-left md:block"><span className="block text-[11px] font-semibold">{user?.name || 'Aitoma'}</span><span className={'mt-0.5 inline-block rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ' + roleBadgeClass}>{role}</span></span>
                <ChevronDown size={12} />
              </button>
              {profile && <div className="panel absolute right-0 top-12 z-40 w-44 p-2">{role !== 'Viewer' && <Link onClick={() => setProfile(false)} to="/app/profil" className="navlink"><Users size={14} />{t('nav.profil')}</Link>}<button className="navlink w-full" onClick={() => { logout(); navigate('/login'); }}><LogOut size={14} />Keluar</button></div>}
            </div>
          </div>
        </header>
        {children}
        <footer className="flex justify-between px-8 py-5 text-[10px] muted"><span>© {new Date().getFullYear()} Aitoma. {t('app.tagline')}.</span>{role !== 'Viewer' && <Link to="/app/bantuan">{t('nav.bantuan')}</Link>}</footer>
      </div>
      <nav className="bottom-nav">
        <NavLink to="/app/dashboard" className={({ isActive }) => isActive ? 'active' : ''}><LayoutDashboard size={18} /><span>Beranda</span></NavLink>
        {role !== 'Viewer' && <NavLink to="/app/transaksi" className={({ isActive }) => isActive ? 'active' : ''}><ArrowLeftRight size={18} /><span>Transaksi</span></NavLink>}
        {canWrite && <button onClick={() => setQuickOpen(true)}><Plus size={20} /><span>Tambah</span></button>}
        {role === 'Viewer' && <NavLink to="/app/laporan" className={({ isActive }) => isActive ? 'active' : ''}><ChartNoAxesCombined size={18} /><span>Laporan</span></NavLink>}
        {role !== 'Viewer' && <NavLink to="/app/invoice" className={({ isActive }) => isActive ? 'active' : ''}><FileText size={18} /><span>Invoice</span></NavLink>}
        <button onClick={() => setOpen(true)}><Menu size={18} /><span>Menu</span></button>
      </nav>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="rounded-xl">
          <DialogTitle>Pencarian global</DialogTitle>
          <DialogDescription>Temukan transaksi, invoice, klien, proyek, dan vendor.</DialogDescription>
          <input autoFocus className="field" placeholder="Ketik minimal 2 karakter..." value={query} onChange={e => void find(e.target.value)} />
          <div className="max-h-72 overflow-auto">{results.map((r, i) => <Link key={i} className="navlink" to={r.path} onClick={() => setSearchOpen(false)}><Search size={14} /><span className="flex-1">{r.label}</span><small>{r.group}</small></Link>)}{query.length > 1 && !results.length && <p className="muted py-8 text-center">Tidak ada hasil.</p>}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
