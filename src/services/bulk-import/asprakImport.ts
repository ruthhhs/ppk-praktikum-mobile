import {
  ambilDetailKelas,
  simpanAsprakKelas,
} from '@/services/aslab/pesertaService';
import type { UserProfile } from '@/data/types';
import { resolveImportAccount, type ImportRow } from './csvValidator';

export async function importAsprak(
  kelasId: string,
  rows: ImportRow[],
  akunAsprak: UserProfile[],
): Promise<number> {
  const kelas = await ambilDetailKelas(kelasId);
  if (!kelas) throw new Error('Kelas tujuan tidak ditemukan.');

  const barisBermasalah = rows.find((row) => row.error);
  if (barisBermasalah?.error) {
    throw new Error(barisBermasalah.error);
  }

  const existing = new Set(kelas.asistenUids ?? []);
  const requested = rows.map(
    (row) => resolveImportAccount('asprak', row.values, akunAsprak).uid,
  );
  const added = [...new Set(requested)].filter((uid) => !existing.has(uid));

  if (added.length > 0) {
    await simpanAsprakKelas(kelasId, [...existing, ...added]);
  }

  return added.length;
}