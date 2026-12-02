import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import pb from '@/lib/pocketbase-client';

export type Lang = 'id' | 'en';

type Dict = Record<string, string>;

const id: Dict = {
  'app.name': 'aitoma', 'app.tagline': 'Keuangan yang lebih terarah',
  'nav.beranda': 'Beranda', 'nav.keuangan': 'Keuangan', 'nav.penjualan': 'Penjualan', 'nav.pembelian': 'Pembelian', 'nav.laporan': 'Laporan', 'nav.admin': 'Administrasi',
  'nav.dashboard': 'Dashboard', 'nav.transaksi': 'Transaksi', 'nav.approval': 'Antrean Approval', 'nav.berulang': 'Transaksi Berulang', 'nav.akun-kas': 'Akun Kas', 'nav.anggaran': 'Anggaran',
  'nav.invoice': 'Invoice', 'nav.klien': 'Klien', 'nav.proyek': 'Proyek', 'nav.hutang': 'Hutang Vendor', 'nav.vendor': 'Vendor',
  'nav.email': 'Email', 'nav.pengguna': 'Pengguna', 'nav.kategori': 'Kategori', 'nav.audit': 'Log Aktivitas',
  'nav.kunci-periode': 'Kunci Periode', 'nav.backup': 'Backup', 'nav.pengaturan': 'Pengaturan', 'nav.rekonsiliasi': 'Rekonsiliasi Bank',
  'nav.notifikasi': 'Notifikasi', 'nav.profil': 'Profil', 'nav.bantuan': 'Bantuan & Panduan',
  'nav.utama': 'UTAMA', 'nav.bisnis': 'BISNIS', 'nav.perencanaan': 'PERENCANAAN', 'nav.administrasi': 'ADMINISTRASI',
  'common.tambah': 'Tambah', 'common.simpan': 'Simpan', 'common.batal': 'Batal', 'common.hapus': 'Hapus', 'common.edit': 'Edit', 'common.detail': 'Detail',
  'common.cari': 'Cari', 'common.ekspor': 'Ekspor Excel', 'common.impor': 'Import', 'common.filter': 'Filter', 'common.semua': 'Semua',
  'common.tutup': 'Tutup', 'common.konfirmasi': 'Konfirmasi', 'common.kembali': 'Kembali', 'common.lanjut': 'Lanjut',
  'common.draft': 'Draft', 'common.menunggu': 'Menunggu', 'common.lunas': 'Lunas', 'common.terlambat': 'Terlambat',
  'common.tambahCepat': 'Tambah Cepat', 'common.aksiCepat': 'Aksi Cepat', 'common.perluPerhatian': 'Perlu Perhatian', 'common.mulaiCepat': 'Mulai Cepat',
  'dash.judul': 'Dashboard', 'dash.salam': 'Selamat datang kembali. Berikut ringkasan keuangan Aitoma.',
  'dash.saldo': 'Total Saldo', 'dash.pemasukan': 'Pemasukan Bulan Ini', 'dash.pengeluaran': 'Pengeluaran Bulan Ini', 'dash.piutang': 'Total Piutang',
  'dash.arusKas': 'Arus Kas', 'dash.arusKasSub': 'Tren pemasukan dan pengeluaran sepanjang tahun',
  'dash.kategori': 'Pengeluaran per Kategori', 'dash.terbaru': 'Transaksi Terbaru', 'dash.jatuhTempo': 'Invoice Jatuh Tempo', 'dash.proyek': 'Ringkasan Proyek',
  'dash.catatPemasukan': 'Catat Pemasukan', 'dash.catatPengeluaran': 'Catat Pengeluaran', 'dash.buatInvoice': 'Buat Invoice', 'dash.lihatLaporan': 'Lihat Laporan',
  'dash.unduh': 'Unduh laporan', 'dash.transaksiBaru': 'Transaksi baru', 'dash.bulanIni': 'bulan ini', 'dash.vsBulan': 'vs bulan sebelumnya',
  'dash.akunAktif': 'akun kas aktif', 'dash.invoiceBelum': 'invoice belum lunas',
  'quickadd.transaksi': 'Transaksi', 'quickadd.invoice': 'Invoice', 'quickadd.klien': 'Klien', 'quickadd.proyek': 'Proyek', 'quickadd.hutang': 'Hutang',
  'login.masuk': 'Masuk ke Aitoma Finance', 'login.email': 'Alamat email', 'login.password': 'Password', 'login.selamat': 'Selamat datang kembali',
  'login.lupa': 'Lupa password?', 'login.daftar': 'Belum punya akun? Hubungi Admin.', 'login.demo': 'Akun demo',
  'email.antrean': 'Antrean', 'email.riwayat': 'Riwayat', 'email.template': 'Template', 'email.pengaturan': 'Pengaturan',
  'email.kirimTes': 'Kirim Email Tes', 'email.dibuka': 'Dibuka', 'email.terkirim': 'Terkirim', 'email.gagal': 'Gagal', 'email.antri': 'Antri', 'email.simulasi': 'Simulasi',
  'email.catatanDibuka': 'Status Dibuka bergantung pada email client penerima memuat gambar.',
  'status.Disetujui': 'Disetujui', 'status.Ditolak': 'Ditolak', 'status.Void': 'Void', 'status.Dibatalkan': 'Dibatalkan', 'status.Aktif': 'Aktif', 'status.Jeda': 'Jeda', 'status.Selesai': 'Selesai',
  'status.Sebagian': 'Sebagian', 'status.Belum Bayar': 'Belum Bayar', 'status.Menunggu Approval': 'Menunggu Approval', 'status.Prospek': 'Prospek', 'status.Berjalan': 'Berjalan',
  'msg.simpan': 'Data berhasil disimpan.', 'msg.hapus': 'Data berhasil dihapus.', 'msg.gagal': 'Tidak dapat menyimpan. Periksa koneksi dan akses Anda.',
  'toast.urungkan': 'Urungkan', 'toast.terhapus': 'Data dihapus.',
};

const en: Dict = {
  'app.name': 'aitoma', 'app.tagline': 'Finance, on course',
  'nav.beranda': 'Home', 'nav.keuangan': 'Finance', 'nav.penjualan': 'Sales', 'nav.pembelian': 'Purchases', 'nav.laporan': 'Reports', 'nav.admin': 'Administration',
  'nav.dashboard': 'Dashboard', 'nav.transaksi': 'Transactions', 'nav.approval': 'Approval Queue', 'nav.berulang': 'Recurring Transactions', 'nav.akun-kas': 'Cash Accounts', 'nav.anggaran': 'Budgets',
  'nav.invoice': 'Invoices', 'nav.klien': 'Clients', 'nav.proyek': 'Projects', 'nav.hutang': 'Vendor Payables', 'nav.vendor': 'Vendors',
  'nav.email': 'Email', 'nav.pengguna': 'Users', 'nav.kategori': 'Categories', 'nav.audit': 'Activity Log',
  'nav.kunci-periode': 'Period Lock', 'nav.backup': 'Backup', 'nav.pengaturan': 'Settings', 'nav.rekonsiliasi': 'Bank Reconciliation',
  'nav.notifikasi': 'Notifications', 'nav.profil': 'Profile', 'nav.bantuan': 'Help & Guide',
  'nav.utama': 'MAIN', 'nav.bisnis': 'BUSINESS', 'nav.perencanaan': 'PLANNING', 'nav.administrasi': 'ADMIN',
  'common.tambah': 'Add', 'common.simpan': 'Save', 'common.batal': 'Cancel', 'common.hapus': 'Delete', 'common.edit': 'Edit', 'common.detail': 'Detail',
  'common.cari': 'Search', 'common.ekspor': 'Export Excel', 'common.impor': 'Import', 'common.filter': 'Filter', 'common.semua': 'All',
  'common.tutup': 'Close', 'common.konfirmasi': 'Confirm', 'common.kembali': 'Back', 'common.lanjut': 'Next',
  'common.draft': 'Draft', 'common.menunggu': 'Pending', 'common.lunas': 'Paid', 'common.terlambat': 'Overdue',
  'common.tambahCepat': 'Quick Add', 'common.aksiCepat': 'Quick Actions', 'common.perluPerhatian': 'Needs Attention', 'common.mulaiCepat': 'Getting Started',
  'dash.judul': 'Dashboard', 'dash.salam': 'Welcome back. Here is your Aitoma finance summary.',
  'dash.saldo': 'Total Balance', 'dash.pemasukan': 'Income This Month', 'dash.pengeluaran': 'Expenses This Month', 'dash.piutang': 'Total Receivables',
  'dash.arusKas': 'Cash Flow', 'dash.arusKasSub': 'Income and expense trend over the year',
  'dash.kategori': 'Expenses by Category', 'dash.terbaru': 'Recent Transactions', 'dash.jatuhTempo': 'Invoices Due', 'dash.proyek': 'Project Summary',
  'dash.catatPemasukan': 'Record Income', 'dash.catatPengeluaran': 'Record Expense', 'dash.buatInvoice': 'Create Invoice', 'dash.lihatLaporan': 'View Reports',
  'dash.unduh': 'Download report', 'dash.transaksiBaru': 'New transaction', 'dash.bulanIni': 'this month', 'dash.vsBulan': 'vs last month',
  'dash.akunAktif': 'active cash accounts', 'dash.invoiceBelum': 'unpaid invoices',
  'quickadd.transaksi': 'Transaction', 'quickadd.invoice': 'Invoice', 'quickadd.klien': 'Client', 'quickadd.proyek': 'Project', 'quickadd.hutang': 'Payable',
  'login.masuk': 'Sign in to Aitoma Finance', 'login.email': 'Email address', 'login.password': 'Password', 'login.selamat': 'Welcome back',
  'login.lupa': 'Forgot password?', 'login.daftar': 'No account? Contact Admin.', 'login.demo': 'Demo accounts',
  'email.antrean': 'Queue', 'email.riwayat': 'History', 'email.template': 'Templates', 'email.pengaturan': 'Settings',
  'email.kirimTes': 'Send Test Email', 'email.dibuka': 'Opened', 'email.terkirim': 'Sent', 'email.gagal': 'Failed', 'email.antri': 'Queued', 'email.simulasi': 'Simulated',
  'email.catatanDibuka': 'The Opened status depends on the recipient email client loading images.',
  'status.Disetujui': 'Approved', 'status.Ditolak': 'Rejected', 'status.Void': 'Void', 'status.Dibatalkan': 'Cancelled', 'status.Aktif': 'Active', 'status.Jeda': 'Paused', 'status.Selesai': 'Done',
  'status.Sebagian': 'Partial', 'status.Belum Bayar': 'Unpaid', 'status.Menunggu Approval': 'Pending Approval', 'status.Prospek': 'Prospect', 'status.Berjalan': 'In Progress',
  'msg.simpan': 'Data saved successfully.', 'msg.hapus': 'Data deleted.', 'msg.gagal': 'Could not save. Check your connection and access.',
  'toast.urungkan': 'Undo', 'toast.terhapus': 'Deleted.',
};

const dicts: Record<Lang, Dict> = { id, en };

let currentLang: Lang = 'id';

export function setLang(l: Lang) { currentLang = l; }
export function getLang(): Lang { return currentLang; }

export function t(key: string, vars?: Record<string, string | number>): string {
  const raw = dicts[currentLang][key] ?? dicts.id[key] ?? key;
  if (!vars) return raw;
  return Object.keys(vars).reduce((acc, k) => acc.replaceAll(`{${k}}`, String(vars[k])), raw);
}

export function formatDate(v: unknown, lang: Lang = currentLang): string {
  if (!v) return '—';
  const d = new Date(String(v).slice(0, 10) + 'T05:00:00Z');
  if (isNaN(d.getTime())) return String(v);
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(d);
}

export function formatNumber(v: unknown, lang: Lang = currentLang): string {
  return (Number(v) || 0).toLocaleString(lang === 'en' ? 'en-GB' : 'id-ID');
}

export function useLang() {
  const { user } = useAuth();
  const [lang, setLangState] = useState<Lang>('id');

  useEffect(() => {
    const resolved = (localStorage.getItem('lang') as Lang) || (user?.language as Lang) || 'id';
    setLangState(resolved);
    currentLang = resolved;
  }, [user?.language]);

  const setLang = async (l: Lang) => {
    setLangState(l);
    currentLang = l;
    if (typeof window !== 'undefined') localStorage.setItem('lang', l);
    if (user) {
      try { await pb.collection('users').update(user.id, { language: l }); } catch { /* ignore */ }
    }
  };

  return { lang, setLang, t, formatDate: (v: unknown) => formatDate(v, lang), formatNumber: (v: unknown) => formatNumber(v, lang) };
}
