import type { UserProfile } from '@/data/types';
import { tambahBanyakPraktikan } from '@/services/aslab/pesertaService';
import { resolveImportAccount, type ImportRow } from './csvValidator';

export async function importPraktikan(
  kelasId: string,
  row: ImportRow,
  akunPraktikan: UserProfile[],
): Promise<void> {
  if (row.error) {
    throw new Error(row.error);
  }
  const akun = resolveImportAccount('praktikan', row.values, akunPraktikan);

  await tambahBanyakPraktikan(kelasId, [akun]);
}