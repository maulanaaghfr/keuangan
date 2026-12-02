import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useFormSubmission } from '@/hooks/use-form-submission';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import type { Module } from '@/data/modules';
import type { FinanceData } from '@/lib/finance-data';
import { rupiah, today, errorText, type Row } from '@/lib/finance';

export function RecordEditor({ module, data, row, initialType, onClose, onSaved }: {
	module: Module;
	data: FinanceData;
	row: Row | null;
	initialType?: string;
	onClose: () => void;
	onSaved: () => void;
}) {
	const requestedType = ['Pemasukan', 'Pengeluaran', 'Transfer'].find(type => type === initialType);
	const [preview, setPreview] = useState(String(row?.body || ''));
	const [txType, setTxType] = useState(String(row?.type || requestedType || 'Pemasukan'));
	const [amount, setAmount] = useState(row?.amount ? String(row.amount) : '');
	const [formKey, setFormKey] = useState(0);
	const addAnother = useRef(false);
	const threshold = Number(data.settings?.[0]?.threshold ?? 5000000);
	const needsApproval = module.collection === 'transactions' && txType === 'Pengeluaran' && Number(amount) > threshold;

	const form = useFormSubmission({
		resetOnSuccess: false,
		submit: async (_values, formData) => {
			const payload = new FormData();
			module.fields.forEach(field => {
				if (field.type === 'file') {
					formData.getAll(field.key).forEach(value => {
						if (value instanceof File && value.size) payload.append(field.key, value);
					});
				} else {
					payload.set(field.key, field.type === 'checkbox' ? (formData.has(field.key) ? 'true' : 'false') : String(formData.get(field.key) || ''));
				}
			});

			if (module.collection === 'transactions') {
				if (!row) payload.set('number', 'TRX-' + today().slice(0, 4) + '-' + crypto.randomUUID().slice(0, 8).toUpperCase());
				if (Number(payload.get('amount')) <= 0) throw new Error('Nominal harus lebih besar dari nol.');
				if (payload.get('type') === 'Transfer') {
					payload.delete('category');
					payload.delete('client');
					payload.delete('vendor');
				} else payload.delete('destination');
			}

			if (module.collection === 'recurring_transactions') {
				payload.set('payload', JSON.stringify({
					amount: Number(formData.get('amount')),
					account: formData.get('account'),
					category: formData.get('category'),
					type: 'Pengeluaran',
					description: formData.get('name'),
				}));
				payload.delete('amount');
				payload.delete('account');
				payload.delete('category');
			}

			if (module.collection === 'users' && !row) {
				const password = crypto.randomUUID() + crypto.randomUUID();
				payload.set('password', password);
				payload.set('passwordConfirm', password);
			}

			try {
				if (row) await pb.collection(module.collection).update(row.id, payload);
				else await pb.collection(module.collection).create(payload);
				if (module.collection === 'users' && !row) await pb.collection('users').requestPasswordReset(String(formData.get('email')));
				toast.success('Data berhasil disimpan.');
				onSaved();
				if (addAnother.current && !row) {
					addAnother.current = false;
					setAmount('');
					setPreview('');
					setFormKey(key => key + 1);
				} else onClose();
			} catch (error) {
				toast.error(errorText(error));
				throw error;
			}
		},
	});

	return <Dialog open onOpenChange={open => !open && onClose()}>
		<DialogContent className="max-h-[90dvh] max-w-2xl overflow-auto rounded-xl">
			<DialogTitle>{row ? 'Edit' : 'Tambah'} {module.title}</DialogTitle>
			<DialogDescription>{module.collection === 'users'
				? 'Pengguna baru menerima tautan untuk membuat password.'
				: module.collection === 'settings'
					? 'Email Aktif memakai mailer bawaan platform. Reply-to mengikuti alamat relay platform.'
					: 'Lengkapi data berikut. Perubahan akan tersimpan di database.'}</DialogDescription>
			<form key={formKey} onSubmit={form.onSubmit}>
				<input {...form.honeypotProps}/>
				<div className="grid gap-4 sm:grid-cols-2">
					{module.fields.map(field => <div key={field.key} className={field.type === 'textarea' ? 'sm:col-span-2' : ''}>
						<label className="label" htmlFor={'f-' + field.key}>{field.label}</label>
						{module.collection === 'transactions' && field.key === 'type' ? <div>
							<input type="hidden" name="type" value={txType}/>
							<div className="flex gap-1">{['Pemasukan', 'Pengeluaran', 'Transfer'].map(option => <button type="button" key={option} onClick={() => setTxType(option)} className={'flex-1 rounded-lg border py-2 text-xs font-medium ' + (txType === option ? (option === 'Pemasukan' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : option === 'Pengeluaran' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-blue-50 text-primary border-blue-200') : 'hover:bg-secondary')}>{option}</button>)}</div>
						</div> : module.collection === 'transactions' && field.key === 'amount' ? <div>
							<input type="hidden" name="amount" value={amount}/>
							<input className="field numeric" inputMode="numeric" value={amount ? Number(amount).toLocaleString('id-ID') : ''} onChange={event => setAmount(event.target.value.replace(/\D/g, ''))}/>
						</div> : field.type === 'select' ? <select id={'f-' + field.key} name={field.key} className="field" defaultValue={String(row?.[field.key] || '')} required={['account', 'role', 'mode'].includes(field.key)}>
							<option value="">Pilih {field.label.toLowerCase()}</option>
							{(field.relation ? data[field.relation] || [] : field.options || []).map(option => typeof option === 'string'
								? <option key={option}>{option}</option>
								: <option key={option.id} value={option.id}>{option.name}</option>)}
						</select> : field.type === 'textarea' ? <textarea id={'f-' + field.key} name={field.key} className="field min-h-24" defaultValue={String(row?.[field.key] || '')} onChange={field.key === 'body' ? event => setPreview(event.target.value) : undefined}/>
							: field.type === 'checkbox' ? <input id={'f-' + field.key} name={field.key} type="checkbox" defaultChecked={Boolean(row?.[field.key] ?? field.key === 'active')}/>
								: field.type === 'file' ? <input id={'f-' + field.key} name={field.key} type="file" multiple={field.key === 'proof'} accept={field.key === 'logo' ? 'image/*' : 'image/*,application/pdf'} className="field"/>
									: <input id={'f-' + field.key} name={field.key} className="field" type={field.type || 'text'} defaultValue={String(row?.[field.key] ?? (field.type === 'date' ? today() : ''))} min={field.type === 'number' ? 0 : undefined} required={['name', 'email', 'date', 'amount', 'number', 'month'].includes(field.key)} pattern={field.key === 'month' ? '[0-9]{4}-[0-9]{2}' : undefined}/>}
						{form.fieldErrors[field.key] && <p className="mt-1 text-xs text-red-600">{form.fieldErrors[field.key]}</p>}
					</div>)}
				</div>
				{module.collection === 'transactions' && <p role="status" className={'mt-4 rounded-lg border p-3 text-xs ' + (needsApproval ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-800')}>
					{txType === 'Pengeluaran'
						? needsApproval ? `Pengeluaran di atas ${rupiah(threshold)} akan masuk antrean approval dan belum memengaruhi saldo sebelum disetujui.`
							: `Pengeluaran sampai dengan ${rupiah(threshold)} disetujui otomatis.`
						: 'Tipe transaksi ini tidak memerlukan approval pengeluaran.'}
				</p>}
				{module.collection === 'email_templates' && <div className="mt-4 rounded-xl bg-secondary p-5"><p className="label">Preview template</p><p className="whitespace-pre-wrap text-sm">{preview.replaceAll('{nama_klien}', 'PT Sagara Digital').replaceAll('{nomor_invoice}', 'INV-2026-0001').replaceAll('{total}', 'Rp 16.500.000').replaceAll('{jatuh_tempo}', '30 Nov 2026')}</p><p className="mt-3 text-xs muted">Variabel: {'{nama_klien} {nomor_invoice} {total} {jatuh_tempo}'}</p></div>}
				{form.isError && <p className="mt-3 text-xs text-red-600">Gagal menyimpan. Periksa kolom wajib, akses, dan penguncian periode.</p>}
				<div className="mt-6 flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Batal</button>{!row && <button type="button" className="btn" disabled={form.isSubmitting} onClick={event => { addAnother.current = true; event.currentTarget.form?.requestSubmit(); }}>Simpan & Tambah Lagi</button>}<button className="btn primary" disabled={form.isSubmitting} onClick={() => { addAnother.current = false; }}>{form.isSubmitting ? 'Menyimpan...' : 'Simpan data'}</button></div>
			</form>
		</DialogContent>
	</Dialog>;
}
