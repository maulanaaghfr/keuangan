import { toast } from 'sonner';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { errorText, type Row } from '@/lib/finance';

const NOT_RESTORABLE = ['users'];
const FILE_FIELDS = ['proof', 'pdf', 'logo', 'avatar'];
const SYSTEM_FIELDS = ['collectionId', 'collectionName', 'created', 'updated', 'expand'];

/** Hapus data, lalu tampilkan toast "Urungkan" selama 8 detik yang membuat ulang record dengan id yang sama. */
export async function deleteWithUndo(collection: string, row: Row, reload: () => void) {
  const snapshot: Record<string, unknown> = { ...row };
  SYSTEM_FIELDS.forEach(k => delete snapshot[k]);
  const hadFiles = FILE_FIELDS.some(k => Array.isArray(snapshot[k]) ? (snapshot[k] as unknown[]).length > 0 : Boolean(snapshot[k]));
  FILE_FIELDS.forEach(k => delete snapshot[k]);

  await pb.collection(collection).delete(row.id);

  if (NOT_RESTORABLE.includes(collection)) {
    toast.success('Data dihapus.');
    return;
  }
  toast('Data dihapus.', {
    duration: 8000,
    description: hadFiles ? 'Lampiran file tidak dapat dikembalikan.' : undefined,
    action: {
      label: 'Urungkan',
      onClick: async () => {
        try {
          await pb.collection(collection).create(snapshot);
          toast.success('Data dikembalikan.');
          reload();
        } catch (e) {
          toast.error(errorText(e));
        }
      },
    },
  });
  reload();
}
