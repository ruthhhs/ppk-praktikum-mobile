import { tambahLaboratorium } from '@/services/firebase/firestore';
import type { ImportRow } from './csvValidator';

export async function importLaboratorium(
  row: ImportRow,
  praktikumId: string,
): Promise<void> {
  const latitude = Number(row.values.latitude);
  const longitude = Number(row.values.longitude);
  const radiusMeter = Number(row.values.radiusmeter);

  await tambahLaboratorium({
    nama: row.values.nama.trim(),
    deskripsi: row.values.deskripsi?.trim() ?? '',
    lat: latitude,
    lng: longitude,
    radiusMeter,
    aktif: true,
    praktikumId,
  });
}