import { useState } from 'react';
import { toast } from 'sonner';
import { Bell } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { errorText } from '@/lib/finance';

const NOTIF_TYPES = [['approval', 'Approval'], ['budget', 'Anggaran'], ['invoice', 'Invoice jatuh tempo'], ['payment', 'Pembayaran diterima'], ['email_failed', 'Email gagal']] as const;

export function Profile({ role }: { role: string }) {
	const { user } = useAuth();
	const [busy, setBusy] = useState(false);
	const canUpdate = ['Admin', 'Finance'].includes(role);
	const prefs = (user?.notify_prefs || {}) as Record<string, { inApp: boolean; email: boolean }>;
	const [np, setNp] = useState(() => Object.fromEntries(NOTIF_TYPES.map(([key]) => [key, prefs[key] || { inApp: true, email: false }])) as Record<string, { inApp: boolean; email: boolean }>);

	async function savePrefs() {
		if (!canUpdate || !user) return;
		setBusy(true);
		try {
			await pb.collection('users').update(user.id, { notify_prefs: np });
			await pb.collection('users').authRefresh();
			toast.success('Preferensi notifikasi disimpan.');
		} catch (error) {
			toast.error(errorText(error));
		} finally {
			setBusy(false);
		}
	}

	async function save(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!canUpdate || !user) return;
		setBusy(true);
		try {
			const form = new FormData(event.currentTarget);
			const avatar = form.get('avatar');
			if (avatar instanceof File && !avatar.size) form.delete('avatar');
			await pb.collection('users').update(user.id, form);
			await pb.collection('users').authRefresh();
			toast.success('Profil diperbarui.');
		} catch (error) {
			toast.error(errorText(error));
		} finally {
			setBusy(false);
		}
	}

	return <main className="page">
		<h1>Profil Saya</h1>
		<p className="mt-2 text-xs muted">{canUpdate ? 'Identitas dan keamanan akun Anda.' : 'Informasi profil hanya dapat dilihat. Hak Manager dibatasi pada keputusan approval.'}</p>
		<div className="mt-6 grid max-w-3xl gap-5 sm:grid-cols-2">
			<form onSubmit={save} className="panel space-y-4 p-6">
				<h2 className="font-semibold">Data profil</h2>
				<label className="block"><span className="label">Nama lengkap</span><input className="field" name="name" defaultValue={user?.name} required disabled={!canUpdate}/></label>
				<label className="block"><span className="label">Telepon</span><input className="field" name="phone" defaultValue={user?.phone} disabled={!canUpdate}/></label>
				{canUpdate && <label className="block"><span className="label">Foto profil</span><input className="field" type="file" name="avatar" accept="image/*"/></label>}
				{canUpdate && <label className="block"><span className="label">Mode warna</span><select name="theme" className="field" defaultValue={user?.theme || 'light'}><option value="light">Terang</option><option value="dark">Gelap</option></select></label>}
				{canUpdate && <button className="btn primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan profil'}</button>}
			</form>
			<section className="panel p-6">
				<h2 className="font-semibold">Keamanan</h2>
				<p className="my-4 text-xs muted">{user?.email} · {role}</p>
				{canUpdate ? <><p className="my-4 text-xs muted">Ubah password melalui tautan aman yang dikirim ke email Anda. Sesi berakhir otomatis setelah 30 menit tidak aktif.</p><button className="btn" onClick={async () => { try { await pb.collection('users').requestPasswordReset(String(user?.email)); toast.success('Tautan ganti password dikirim ke email.'); } catch (error) { toast.error(errorText(error)); } }}>Kirim tautan ganti password</button></> : <p className="my-4 text-xs muted">Pengaturan keamanan akun dikelola oleh Admin.</p>}
			</section>
			<section className="panel p-6 sm:col-span-2">
				<h2 className="flex items-center gap-2 font-semibold"><Bell size={16}/>Preferensi Notifikasi</h2>
				<p className="my-3 text-xs muted">Atur notifikasi yang ingin Anda terima di aplikasi dan melalui email.</p>
				<div className="space-y-3">{NOTIF_TYPES.map(([key, label]) => <div key={key} className="flex items-center justify-between rounded-lg border p-3"><span className="text-xs font-medium">{label}</span><div className="flex gap-4 text-[11px]"><label className="flex items-center gap-1.5"><input type="checkbox" checked={np[key].inApp} disabled={!canUpdate} onChange={event => setNp({ ...np, [key]: { ...np[key], inApp: event.target.checked } })}/>In-app</label><label className="flex items-center gap-1.5"><input type="checkbox" checked={np[key].email} disabled={!canUpdate} onChange={event => setNp({ ...np, [key]: { ...np[key], email: event.target.checked } })}/>Email</label></div></div>)}</div>
				{canUpdate && <button className="btn primary mt-4" disabled={busy} onClick={() => void savePrefs()}>Simpan preferensi</button>}
			</section>
		</div>
	</main>;
}
