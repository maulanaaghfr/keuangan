import { useState } from 'react';
import { Link } from 'react-router';
import { FileText, ShieldCheck, Mail, CircleHelp, Search, Keyboard } from 'lucide-react';
const help = [
  { title: 'Mencatat transaksi', body: 'Buka Transaksi → Tambah transaksi. Pilih tanggal, tipe, akun, nominal, kategori, dan proyek. Lampirkan bukti gambar atau PDF. Pengeluaran di atas batas approval tidak mengurangi saldo sebelum disetujui.', link: 'transaksi', Icon: FileText },
  { title: 'Mengirim invoice', body: 'Buat invoice dengan item jasa, PPN, dan rekening. Gunakan Simpan & Kirim untuk langsung mengirim email beserta PDF. Mode simulasi tidak mengirim email nyata; ubah mode ke Aktif pada Pengaturan Email.', link: 'invoice', Icon: Mail },
  { title: 'Approval pengeluaran', body: 'Manager atau Admin membuka Antrean Approval dan memilih Setujui atau Tolak. Penolakan membutuhkan catatan. Hasil dicatat dan pembuat menerima notifikasi.', link: 'approval', Icon: ShieldCheck },
  { title: 'Rekonsiliasi bank', body: 'Pilih akun, unggah mutasi bank CSV/Excel, petakan kolom. Sistem mencocokkan otomatis (nominal sama, selisih tanggal ≤ 3 hari). Konfirmasi transaksi cocok sebagai reconciled.', link: 'rekonsiliasi', Icon: FileText },
  { title: 'Laporan dan ekspor', body: 'Pilih jenis laporan, tanggal awal/akhir, dan akun. Draft, menunggu approval, ditolak, serta void tidak masuk laporan. Unduh Excel atau PDF dengan kop perusahaan.', link: 'laporan', Icon: FileText },
  { title: 'Email dan pengaturan', body: 'Atur SMTP, mode email, template, dan otomasi pengingat di halaman Email. Kirim email tes untuk memverifikasi pengiriman.', link: 'email', Icon: Mail },
];
const shortcuts = [['⌘ / Ctrl + K', 'Pencarian global'], ['⌘ / Ctrl + N', 'Transaksi baru'], ['⌘ / Ctrl + I', 'Invoice baru'], ['Esc', 'Tutup dialog']];
export function Help() {
  const [q, setQ] = useState('');
  const filtered = help.filter(h => !q || (h.title + h.body).toLowerCase().includes(q.toLowerCase()));
  return (
    <main className="page">
      <h1>Bantuan & Panduan</h1>
      <p className="mt-2 text-xs muted">Panduan operasional Aitoma Finance.</p>
      <div className="relative mt-5 max-w-md"><Search className="absolute left-3 top-3 muted" size={14} /><input className="field !pl-9" placeholder="Cari panduan..." value={q} onChange={e => setQ(e.target.value)} /></div>
      <div className="mt-6 grid max-w-5xl gap-5 sm:grid-cols-2">{filtered.map(h => <section className="panel p-6" key={h.title}><h.Icon size={22} className="mb-4 text-primary" /><h2 className="font-semibold">{h.title}</h2><p className="my-4 text-sm leading-7 muted">{h.body}</p><Link className="text-xs font-semibold text-primary" to={'/app/' + h.link}>Buka modul →</Link></section>)}</div>
      <section className="panel mt-6 max-w-5xl p-6"><h2 className="mb-4 flex items-center gap-2 font-semibold"><Keyboard size={16} />Pintasan Keyboard</h2><div className="grid gap-2 sm:grid-cols-2">{shortcuts.map(([k, label]) => <div key={k} className="flex items-center justify-between border-b py-2 text-sm"><span className="muted">{label}</span><kbd className="rounded border bg-secondary px-2 py-1 text-[11px]">{k}</kbd></div>)}</div></section>
      <section className="panel mt-6 max-w-5xl p-6">
        <h2 className="mb-4 font-semibold">Pertanyaan umum</h2>
        <details className="border-b py-3"><summary className="cursor-pointer">Mengapa saldo tidak berubah?</summary><p className="mt-3 text-sm muted">Hanya transaksi berstatus Disetujui yang dihitung. Periksa approval, akun asal, dan akun tujuan transfer.</p></details>
        <details className="border-b py-3"><summary className="cursor-pointer">Apa itu aging, rekonsiliasi, dan void?</summary><p className="mt-3 text-sm muted">Aging: lama piutang/hutang tertunggak. Rekonsiliasi: mencocokkan mutasi bank dengan catatan sistem. Void: membatalkan transaksi dengan alasan, tanpa menghapus data.</p></details>
        <details className="border-b py-3"><summary className="cursor-pointer">Apakah data contoh merupakan keuangan nyata?</summary><p className="mt-3 text-sm muted">Tidak. Data disiapkan sebagai contoh perusahaan jasa teknologi. Ganti data dan kontak sebelum operasional nyata.</p></details>
        <details className="py-3"><summary className="cursor-pointer">Bagaimana mengaktifkan email nyata?</summary><p className="mt-3 text-sm muted">Buka Email → Pengaturan, ubah mode ke Aktif, dan isi konfigurasi SMTP. Mailer bawaan platform menangani pengiriman.</p></details>
      </section>
    </main>
  );
}
