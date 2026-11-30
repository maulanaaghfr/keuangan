import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Save, Send } from 'lucide-react';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { errorText, type Row } from '@/lib/finance';

type SmtpStatus = { enabled: boolean; host: string; port: number; username: string; tls: boolean; password_set: boolean; sender_address: string; sender: string };

/** Form SMTP yang benar-benar menulis ke pengaturan SMTP PocketBase (via /aitoma/smtp). Hanya Admin. */
export function SmtpSettings({ settings, reload }: { settings: Row; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<SmtpStatus | null>(null);
  const [testTo, setTestTo] = useState('');
  const [f, setF] = useState({
    smtp_host: '', smtp_port: 587, smtp_username: '', smtp_password: '', smtp_tls: false,
    sender_address: String(settings.sender_address || ''), sender: String(settings.sender || 'Aitoma Finance'),
    replyTo: String(settings.replyTo || ''), mode: String(settings.mode || 'Simulasi'),
  });

  useEffect(() => {
    pb.send<SmtpStatus>('/aitoma/smtp', { method: 'GET' }).then(s => {
      setStatus(s);
      setF(prev => ({ ...prev, smtp_host: s.host, smtp_port: s.port, smtp_username: s.username, smtp_tls: s.tls, sender_address: s.sender_address || prev.sender_address, sender: s.sender || prev.sender }));
    }).catch(() => setStatus(null));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await pb.send<{ password_set: boolean }>('/aitoma/smtp', { method: 'POST', body: f });
      setStatus(s => ({ ...(s as SmtpStatus), enabled: true, host: f.smtp_host, port: f.smtp_port, username: f.smtp_username, password_set: res.password_set }));
      setF(prev => ({ ...prev, smtp_password: '' }));
      toast.success('SMTP tersimpan dan aktif.');
      reload();
    } catch (err) { toast.error(errorText(err)); }
    finally { setBusy(false); }
  }

  async function test() {
    setBusy(true);
    try {
      await pb.send('/aitoma/smtp/test', { method: 'POST', body: { to: testTo } });
      toast.success('Email tes terkirim lewat SMTP. Periksa kotak masuk.');
    } catch (err) { toast.error(errorText(err)); }
    finally { setBusy(false); }
  }

  const live = status?.enabled && status.host;
  return (
    <form onSubmit={save} className="panel p-5 space-y-4">
      <h2 className="text-sm font-semibold">Konfigurasi SMTP</h2>
      <div className={'rounded-lg p-3 text-[11px] ' + (live ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800')}>
        {live ? <>SMTP aktif: <b>{status!.host}:{status!.port}</b>{status!.password_set ? ' · password tersimpan' : ' · password belum diisi'}.</> : 'SMTP belum dikonfigurasi. Email memakai mailer bawaan platform.'}
      </div>
      <p className="text-[11px] muted">Port 465 memakai SSL langsung; port 587 memakai STARTTLS (otomatis). Password disimpan di server dan tidak ditampilkan lagi. Kosongkan untuk mempertahankan password lama.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">SMTP Host</span><input className="field" value={f.smtp_host} onChange={e => setF({ ...f, smtp_host: e.target.value })} placeholder="smtp.gmail.com" required /></label>
        <label className="block"><span className="label">Port</span><input className="field" type="number" value={f.smtp_port} onChange={e => setF({ ...f, smtp_port: Number(e.target.value) })} /></label>
        <label className="block"><span className="label">Username</span><input className="field" autoComplete="off" value={f.smtp_username} onChange={e => setF({ ...f, smtp_username: e.target.value })} /></label>
        <label className="block"><span className="label">Password</span><input className="field" type="password" autoComplete="new-password" value={f.smtp_password} onChange={e => setF({ ...f, smtp_password: e.target.value })} placeholder={status?.password_set ? '•••••••• (tersimpan)' : ''} /></label>
      </div>
      {![465, 587].includes(f.smtp_port) && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={f.smtp_tls} onChange={e => setF({ ...f, smtp_tls: e.target.checked })} />SSL langsung (bukan STARTTLS)</label>}
      <label className="block"><span className="label">Alamat pengirim</span><input className="field" type="email" value={f.sender_address} onChange={e => setF({ ...f, sender_address: e.target.value })} placeholder="finance@perusahaan.co.id" required /></label>
      <label className="block"><span className="label">Nama pengirim</span><input className="field" value={f.sender} onChange={e => setF({ ...f, sender: e.target.value })} /></label>
      <label className="block"><span className="label">Mode</span><select className="field" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}><option>Simulasi</option><option>Aktif</option></select><span className="mt-1 block text-[10px] muted">Simulasi: antrean diproses tanpa mengirim email nyata. Aktif: email dikirim lewat SMTP di atas.</span></label>
      <button className="btn primary" disabled={busy}><Save size={14} />Simpan & aktifkan SMTP</button>
      <div className="border-t pt-4">
        <span className="label">Tes langsung (tanpa antrean)</span>
        <div className="flex gap-2"><input className="field" type="email" placeholder="email tujuan" value={testTo} onChange={e => setTestTo(e.target.value)} /><button type="button" className="btn" disabled={busy || !testTo || !live} onClick={() => void test()}><Send size={14} />Tes</button></div>
      </div>
    </form>
  );
}
