import { useState } from 'react';
import { toast } from 'sonner';
import { Upload, CheckCircle2, XCircle, AlertTriangle, Check } from 'lucide-react';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { rupiah, dateLabel, errorText, type Row } from '@/lib/finance';
import type { FinanceData } from '@/lib/finance-data';

type Stmt = { date: string; desc: string; debit: number; credit: number };
type Match = { tx: Row; stmt: Stmt | null };

export function Reconciliation({ data, role, reload }: { data: FinanceData; role: string; reload: () => void }) {
  const accounts = data.accounts || [];
  const canWrite = ['Admin', 'Finance'].includes(role);
  const [account, setAccount] = useState(accounts[0]?.id || '');
  const [stmts, setStmts] = useState<Stmt[]>([]);
  const [mapping, setMapping] = useState({ date: 'Tanggal', desc: 'Keterangan', debit: 'Debit', credit: 'Kredit' });
  const [headers, setHeaders] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const txs = (data.transactions || []).filter(t => t.account === account && t.status === 'Disetujui');

  async function upload(file: File) {
    try {
      const x = await import('@e965/xlsx');
      const book = x.read(await file.arrayBuffer(), { type: 'array', raw: true });
      const items = x.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]]);
      if (!items.length) { toast.error('File kosong.'); return; }
      const hs = Object.keys(items[0]);
      setHeaders(hs);
      setMapping({ date: hs.find(h => /tanggal|date/i.test(h)) || hs[0], desc: hs.find(h => /ket|desc|uraian/i.test(h)) || hs[1] || hs[0], debit: hs.find(h => /debit|keluar|pengeluaran/i.test(h)) || hs[2] || hs[0], credit: hs.find(h => /kredit|masuk|pemasukan/i.test(h)) || hs[3] || hs[0] });
      setStmts(items.map(r => ({ date: String(r[mapping.date] || '').slice(0, 10), desc: String(r[mapping.desc] || ''), debit: Number(r[mapping.debit]) || 0, credit: Number(r[mapping.credit]) || 0 })));
    } catch (e) { toast.error(errorText(e)); }
  }

  // auto-match: same amount, date within 3 days
  const matched: Match[] = [];
  const usedStmt = new Set<number>();
  const unmatchedTx: Row[] = [];
  txs.forEach(t => {
    const amt = Number(t.amount);
    const isIncome = t.type === 'Pemasukan';
    const idx = stmts.findIndex((s, i) => !usedStmt.has(i) && Math.abs(Number(isIncome ? s.credit : s.debit) - amt) <= 0 && Math.abs(new Date(s.date + 'T00:00:00Z').getTime() - new Date(String(t.date).slice(0, 10) + 'T00:00:00Z').getTime()) <= 3 * 86400000);
    if (idx >= 0) { usedStmt.add(idx); matched.push({ tx: t, stmt: stmts[idx] }); } else unmatchedTx.push(t);
  });
  const unmatchedStmt = stmts.filter((_, i) => !usedStmt.has(i));
  const stmtBalance = stmts.reduce((s, r) => s + r.credit - r.debit, 0);
  const sysBalance = txs.reduce((s, t) => s + (t.type === 'Pemasukan' ? Number(t.amount) : -Number(t.amount)), 0);
  const diff = stmtBalance - sysBalance;

  async function confirmAll() {
    setBusy(true);
    try {
      await Promise.all(matched.filter(m => !m.tx.reconciled).map((m, i) => pb.collection('transactions').update(m.tx.id, { reconciled: true }, { requestKey: 'recon-' + i })));
      toast.success(matched.length + ' transaksi ditandai cocok.');
      reload();
    } catch (e) { toast.error(errorText(e)); }
    finally { setBusy(false); }
  }
  async function markOne(id: string) {
    try { await pb.collection('transactions').update(id, { reconciled: true }); toast.success('Transaksi ditandai direkonsiliasi.'); reload(); } catch (e) { toast.error(errorText(e)); }
  }

  return (
    <main className="page entrance">
      <div className="mb-5 flex items-center gap-2 text-[10px] muted"><span>Keuangan</span><span className="text-foreground">Rekonsiliasi Bank</span></div>
      <h1>Rekonsiliasi Bank</h1>
      <p className="mt-2 text-xs muted">Cocokkan mutasi rekening bank dengan transaksi sistem. Pencocokan otomatis: nominal sama dan selisih tanggal maksimal 3 hari.</p>
      {!canWrite && <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">Mode hanya-baca: Manager dapat meninjau pencocokan, tetapi tidak dapat mengubah status rekonsiliasi.</p>}

      <section className="panel mt-6 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block"><span className="label">Pilih akun</span><select className="field !w-auto" value={account} onChange={e => { setAccount(e.target.value); setStmts([]); }}>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <label className="btn cursor-pointer"><Upload size={14} />Unggah mutasi (CSV/Excel)<input className="hidden" type="file" accept=".csv,.xlsx,.xls" onChange={e => e.target.files?.[0] && void upload(e.target.files[0])} /></label>
        </div>
        {stmts.length > 0 && (
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            {(['date', 'desc', 'debit', 'credit'] as const).map(k => <label key={k} className="block"><span className="label">{k === 'date' ? 'Tanggal' : k === 'desc' ? 'Keterangan' : k === 'debit' ? 'Debit' : 'Kredit'}</span><select className="field" value={mapping[k]} onChange={e => { const m = { ...mapping, [k]: e.target.value }; setMapping(m); setStmts(s => s); }}>{headers.map(h => <option key={h}>{h}</option>)}</select></label>)}
          </div>
        )}
        {stmts.length > 0 && (
          <div className="mt-5 grid gap-4 sm:grid-cols-4">
            <div className="rounded-lg bg-secondary p-4"><p className="text-[10px] muted">Saldo mutasi</p><p className="numeric mt-1 font-semibold">{rupiah(stmtBalance)}</p></div>
            <div className="rounded-lg bg-secondary p-4"><p className="text-[10px] muted">Saldo sistem</p><p className="numeric mt-1 font-semibold">{rupiah(sysBalance)}</p></div>
            <div className="rounded-lg p-4" style={{ background: Math.abs(diff) < 1 ? '#ecfdf5' : '#fffbeb' }}><p className="text-[10px] muted">Selisih</p><p className="numeric mt-1 font-semibold" style={{ color: Math.abs(diff) < 1 ? '#047857' : '#b45309' }}>{rupiah(diff)}</p></div>
            {canWrite && <button className="btn primary" disabled={busy || !matched.length} onClick={() => void confirmAll()}><CheckCircle2 size={14} />Konfirmasi {matched.length} cocok</button>}
          </div>
        )}
      </section>

      {stmts.length > 0 && (
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          <section className="panel overflow-hidden">
            <div className="border-b p-4"><h2 className="flex items-center gap-2 text-sm font-semibold text-emerald-600"><CheckCircle2 size={15} />Cocok ({matched.length})</h2></div>
            <div className="max-h-96 overflow-auto">{matched.map(m => <div key={m.tx.id} className="border-b p-3 text-xs"><div className="flex justify-between"><span className="font-medium">{m.tx.description}</span>{m.tx.reconciled ? <Check size={13} className="text-emerald-600" /> : canWrite && <button className="text-[10px] text-primary" onClick={() => void markOne(m.tx.id)}>Tandai</button>}</div><p className="muted mt-1">{dateLabel(m.tx.date)} · {rupiah(m.tx.amount)}</p></div>)}</div>
          </section>
          <section className="panel overflow-hidden">
            <div className="border-b p-4"><h2 className="flex items-center gap-2 text-sm font-semibold text-amber-600"><AlertTriangle size={15} />Belum cocok di mutasi ({unmatchedStmt.length})</h2></div>
            <div className="max-h-96 overflow-auto">{unmatchedStmt.map((s, i) => <div key={i} className="border-b p-3 text-xs"><div className="flex justify-between"><span className="font-medium truncate">{s.desc}</span><span className="numeric">{rupiah(s.credit - s.debit)}</span></div><p className="muted mt-1">{dateLabel(s.date)}</p></div>)}</div>
          </section>
          <section className="panel overflow-hidden">
            <div className="border-b p-4"><h2 className="flex items-center gap-2 text-sm font-semibold text-red-500"><XCircle size={15} />Belum cocok di sistem ({unmatchedTx.length})</h2></div>
            <div className="max-h-96 overflow-auto">{unmatchedTx.map(t => <div key={t.id} className="border-b p-3 text-xs"><div className="flex justify-between"><span className="font-medium">{t.description}</span><span className="numeric">{rupiah(t.amount)}</span></div><p className="muted mt-1">{dateLabel(t.date)} · {t.number}</p></div>)}</div>
          </section>
        </div>
      )}
      {stmts.length === 0 && <div className="panel mt-5 py-16 text-center"><Upload className="mx-auto mb-3 muted" size={30} /><p className="font-medium">Unggah mutasi bank untuk memulai</p><p className="mt-1 text-xs muted">Pilih akun lalu unggah file CSV/Excel dari bank Anda.</p></div>}
    </main>
  );
}
