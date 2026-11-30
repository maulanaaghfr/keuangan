import { useState } from 'react';
import { toast } from 'sonner';
import { Mail, Send, Eye, Clock, AlertCircle, CheckCircle2, Inbox, FileText, Settings as SettingsIcon, Save } from 'lucide-react';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { rupiah, dateLabel, errorText, type Row } from '@/lib/finance';
import { StatusBadge } from '@/components/finance/status-badge';
import type { FinanceData } from '@/lib/finance-data';
import { SmtpSettings } from '@/components/finance/smtp-settings';

const SAMPLE = { nama_klien: 'PT Sagara Digital', nomor_invoice: 'INV-2026-0001', total: 'Rp 16.500.000', sisa: 'Rp 16.500.000', jatuh_tempo: '30 Nov 2026', link_invoice: '#', nama_perusahaan: 'Aitoma' };
const fill = (body: string) => body.replace(/\{(\w+)\}/g, (_, k) => (SAMPLE as Record<string, string>)[k] ?? `{${k}}`);

export function EmailPage({ data, reload }: { data: FinanceData; reload: () => void }) {
  const [tab, setTab] = useState('antrean');
  const queue = data.email_queue || [];
  const logs = data.email_logs || [];
  const templates = data.email_templates || [];
  const settings = data.settings?.[0] || ({} as Row);
  const [tpl, setTpl] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [smtp, setSmtp] = useState({
    smtp_host: String(settings.smtp_host || ''), smtp_port: Number(settings.smtp_port || 587), smtp_username: String(settings.smtp_username || ''),
    smtp_password: String(settings.smtp_password || ''), smtp_tls: settings.smtp_tls ?? true, sender_address: String(settings.sender_address || ''),
    auto_invoice: settings.auto_invoice ?? false, reminder_days: String(settings.reminder_days || '3,1,0'), reminder_interval: Number(settings.reminder_interval || 3),
    reminder_enabled: settings.reminder_enabled ?? true, reminderMax: Number(settings.reminderMax ?? 5), mode: String(settings.mode || 'Simulasi'),
    sender: String(settings.sender || 'Aitoma Finance'), replyTo: String(settings.replyTo || ''),
  });

  async function saveSmtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await pb.collection('settings').update(settings.id, { auto_invoice: smtp.auto_invoice, reminder_days: smtp.reminder_days, reminder_interval: smtp.reminder_interval, reminder_enabled: smtp.reminder_enabled, reminderMax: smtp.reminderMax });
      toast.success('Pengaturan email tersimpan.');
      reload();
    } catch (err) { toast.error(errorText(err)); }
    finally { setBusy(false); }
  }

  async function sendTest() {
    if (!testEmail) { toast.error('Isi alamat email tujuan tes.'); return; }
    setBusy(true);
    try {
      await pb.collection('email_queue').create({ recipient: testEmail, subject: 'Email Tes — Aitoma Finance', body: 'Ini email tes dari Aitoma Finance. Jika Anda menerima ini, pengiriman email berfungsi.', status: 'Antri', kind: 'Tes' });
      toast.success('Email tes masuk antrean. Diproses dalam 5 menit (mode ' + String(settings.mode || 'Simulasi') + ').');
      reload();
    } catch (err) { toast.error(errorText(err)); }
    finally { setBusy(false); }
  }

  async function saveTpl(e: React.FormEvent) {
    e.preventDefault();
    if (!tpl) return;
    setBusy(true);
    try {
      await pb.collection('email_templates').update(tpl.id, { name: tpl.name, subject: tpl.subject, body: tpl.body });
      toast.success('Template tersimpan.');
      setTpl(null);
      reload();
    } catch (err) { toast.error(errorText(err)); }
    finally { setBusy(false); }
  }

  async function retry(id: string) {
    try { await pb.collection('email_queue').update(id, { status: 'Antri', attempts: 0 }); toast.success('Pengiriman dijadwalkan ulang.'); reload(); }
    catch (err) { toast.error(errorText(err)); }
  }

  const tabs = [['antrean', 'Antrean', Inbox], ['riwayat', 'Riwayat', Clock], ['template', 'Template', FileText], ['pengaturan', 'Pengaturan', SettingsIcon]] as const;

  return (
    <main className="page entrance">
      <div className="mb-5 flex items-center gap-2 text-[10px] muted"><span>Administrasi</span><span className="text-foreground">Email</span></div>
      <h1>Email</h1>
      <p className="mt-2 text-xs muted">Antrean, riwayat, template, dan pengaturan pengiriman email invoice.</p>
      <div className="mt-6 flex gap-1 border-b">
        {tabs.map(([k, label, Icon]) => <button key={k} onClick={() => setTab(k)} className={'flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-medium ' + (tab === k ? 'border-primary text-primary' : 'border-transparent muted')}>{<Icon size={14} />}{label}</button>)}
      </div>

      {tab === 'antrean' && (
        <section className="panel mt-5 overflow-auto">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 m-4 mb-0 text-xs text-amber-800">Mode email: <b>{String(settings.mode || 'Simulasi')}</b>. Pengiriman diproses setiap 5 menit, maksimal 3 percobaan. <span className="block mt-1 text-[10px]">{String(settings.mode || 'Simulasi') === 'Simulasi' ? 'Simulasi tidak mengirim email nyata. Aktifkan mode Aktif pada Pengaturan untuk mengirim lewat SMTP.' : 'Pengiriman nyata aktif.'}</span></div>
          <table className="data-table mt-4">
            <thead><tr><th>Subjek</th><th>Penerima</th><th>Jenis</th><th>Status</th><th>Dibuka</th><th>Keterangan</th><th>Aksi</th></tr></thead>
            <tbody>
              {queue.map(r => <tr key={r.id}>
                <td className="font-medium">{r.subject}</td>
                <td className="muted">{r.recipient}</td>
                <td><span className="badge blue">{r.kind}</span></td>
                <td><StatusBadge value={r.status} /></td>
                <td>{r.opened ? <span className="badge good"><Eye size={10} /> Dibuka</span> : <span className="muted">—</span>}</td>
                <td className="muted max-w-48 truncate" title={String(r.reason || '')}>{r.reason || '—'}</td>
                <td>{['Gagal', 'Simulasi'].includes(r.status||'') && <button className="btn !min-h-6 !px-2 !py-1 text-[10px]" onClick={() => void retry(r.id)}>Kirim ulang</button>}</td>
              </tr>)}
            </tbody>
          </table>
          {!queue.length && <p className="py-16 text-center muted">Antrean kosong.</p>}
          <p className="px-5 pb-4 text-[10px] muted">Catatan: status Dibuka bergantung pada email client penerima memuat gambar pelacakan.</p>
        </section>
      )}

      {tab === 'riwayat' && (
        <section className="panel mt-5 overflow-auto">
          <table className="data-table">
            <thead><tr><th>Waktu</th><th>Subjek</th><th>Penerima</th><th>Jenis</th><th>Status</th><th>Keterangan</th></tr></thead>
            <tbody>
              {logs.map(r => <tr key={r.id}>
                <td className="muted">{dateLabel(r.created)}</td>
                <td className="font-medium">{r.subject}</td>
                <td className="muted">{r.recipient}</td>
                <td><span className="badge blue">{r.kind}</span></td>
                <td><StatusBadge value={r.status} /></td>
                <td className="muted">{r.reason || '—'}</td>
              </tr>)}
            </tbody>
          </table>
          {!logs.length && <p className="py-16 text-center muted">Belum ada riwayat pengiriman.</p>}
        </section>
      )}

      {tab === 'template' && (
        <section className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
          <div className="panel p-5">
            <h2 className="text-sm font-semibold">Daftar Template</h2>
            <div className="mt-4 space-y-2">
              {templates.map(tpl2 => <button key={tpl2.id} onClick={() => setTpl({ ...tpl2 })} className={'block w-full rounded-lg border p-3 text-left text-xs ' + (tpl?.id === tpl2.id ? 'border-primary bg-blue-50' : 'hover:bg-secondary')}><b>{tpl2.name}</b><p className="muted mt-1">{String(tpl2.subject||'')}</p></button>)}
            </div>
            <p className="mt-4 text-[10px] muted">Variabel: {'{nama_klien} {nomor_invoice} {total} {sisa} {jatuh_tempo} {link_invoice} {nama_perusahaan}'}</p>
          </div>
          <div className="panel p-5">
            {tpl ? (
              <form onSubmit={saveTpl} className="space-y-3">
                <h2 className="text-sm font-semibold">Edit: {tpl.name}</h2>
                <label className="block"><span className="label">Nama template</span><input className="field" value={tpl.name} onChange={e => setTpl({ ...tpl, name: e.target.value })} /></label>
                <label className="block"><span className="label">Subjek</span><input className="field" value={tpl.subject} onChange={e => setTpl({ ...tpl, subject: e.target.value })} /></label>
                <label className="block"><span className="label">Isi email</span><textarea className="field min-h-32" value={tpl.body} onChange={e => setTpl({ ...tpl, body: e.target.value })} /></label>
                <div className="rounded-lg bg-secondary p-4">
                  <p className="label">Pratinjau</p>
                  <div className="rounded-lg bg-white p-4 text-xs shadow-sm">
                    <p className="mb-2 font-bold text-primary">AITOMA <span className="text-[9px] muted">FINANCE</span></p>
                    <p className="whitespace-pre-wrap leading-6">{fill(tpl.body)}</p>
                    <div className="mt-3 rounded bg-slate-50 p-3"><b>{SAMPLE.nomor_invoice}</b><p className="muted">Jatuh tempo: {SAMPLE.jatuh_tempo}</p><p>Total: {SAMPLE.total}</p></div>
                    <button type="button" className="mt-3 rounded bg-primary px-3 py-1.5 text-[10px] text-white">Lihat Invoice</button>
                  </div>
                </div>
                <div className="flex gap-2"><button type="button" className="btn" onClick={() => setTpl(null)}>Tutup</button><button className="btn primary" disabled={busy}><Save size={14} />Simpan template</button></div>
              </form>
            ) : <p className="py-16 text-center text-xs muted">Pilih template untuk mengedit.</p>}
          </div>
        </section>
      )}

      {tab === 'pengaturan' && (
        <section className="mt-5 grid gap-5 lg:grid-cols-2">
          <SmtpSettings settings={settings} reload={reload} />

          <div className="space-y-5">
            <form onSubmit={saveSmtp} className="panel p-5 space-y-4">
              <h2 className="text-sm font-semibold">Otomasi Email</h2>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={smtp.auto_invoice} onChange={e => setSmtp({ ...smtp, auto_invoice: e.target.checked })} />Kirim invoice otomatis saat status berubah menjadi Terkirim</label>
              <p className="text-[10px] muted">Diproses tiap 5 menit, berisi tautan invoice (tanpa lampiran PDF). Invoice lama yang sudah terkirim tidak ikut dikirim saat saklar dinyalakan.</p>
              <label className="block"><span className="label">Hari pengingat sebelum jatuh tempo (pisah koma)</span><input className="field" value={smtp.reminder_days} onChange={e => setSmtp({ ...smtp, reminder_days: e.target.value })} placeholder="3,1,0" /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="label">Interval keterlambatan (hari)</span><input className="field" type="number" value={smtp.reminder_interval} onChange={e => setSmtp({ ...smtp, reminder_interval: Number(e.target.value) })} /></label>
                <label className="block"><span className="label">Maksimum pengingat</span><input className="field" type="number" value={smtp.reminderMax} onChange={e => setSmtp({ ...smtp, reminderMax: Number(e.target.value) })} /></label>
              </div>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={smtp.reminder_enabled} onChange={e => setSmtp({ ...smtp, reminder_enabled: e.target.checked })} />Aktifkan pengingat otomatis</label>
              <button className="btn primary" disabled={busy}><Save size={14} />Simpan otomasi</button>
            </form>
            <div className="panel p-5 space-y-3">
              <h2 className="text-sm font-semibold">Kirim Email Tes</h2>
              <p className="text-[11px] muted">Kirim email tes untuk memverifikasi pengiriman. Hasil tampil sebagai toast.</p>
              <input className="field" type="email" placeholder="email tujuan tes" value={testEmail} onChange={e => setTestEmail(e.target.value)} />
              <button className="btn primary" disabled={busy} onClick={() => void sendTest()}><Send size={14} />Kirim Email Tes</button>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
