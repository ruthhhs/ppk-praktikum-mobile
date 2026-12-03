
import {
  query,
  where,
} from '@react-native-firebase/firestore';

import type {
  KelasDoc,
  PesertaDoc,
  WithId,
} from '../../data/firestoreType';

import type {
  UserProfile,
} from '../../data/types';

import {
  ambilDaftarPraktikan,
  firestoreRefs,
  nonaktifkanPeserta,
  pantauPesertaKelas,
  readCollection,
  readDocument,
  serverTimestamp,
  tambahPeserta,
  updateDocument,
} from '../firebase/firestore';

import type {
  FirestoreListenerError,
} from '../firebase/firestore';

/**
 * Memantau daftar peserta pada suatu kelas.
 */
export function pantauDaftarPeserta(
  kelasId: string,
  onData: (data: WithId<PesertaDoc>[]) => void,
  onError: FirestoreListenerError,
) {
  return pantauPesertaKelas(kelasId, onData, onError);
}

/**
 * Mengambil semua akun praktikan.
 */
export async function ambilSemuaPraktikan() {
  return ambilDaftarPraktikan();
}

/**
 * Mengambil semua akun Asprak.
 * Role asisten disertakan untuk mendukung data lama.
 */
export async function ambilSemuaAsprak(): Promise<WithId<UserProfile>[]> {
  return readCollection(
    query(
      firestoreRefs.users(),
      where('role', 'in', ['asprak', 'asisten']),
    ),
  );
}

/**
 * Mengambil kelas aktif lain dalam praktikum yang sama.
 */
export async function ambilKelasTujuan(
  praktikumId: string,
): Promise<WithId<KelasDoc>[]> {
  const kelasQuery = query(
    firestoreRefs.kelas(),
    where('praktikumId', '==', praktikumId),
    where('aktif', '==', true),
  );

  return readCollection(kelasQuery);
}

/**
 * Mengambil data satu kelas.
 */
export async function ambilDetailKelas(
  kelasId: string,
): Promise<KelasDoc | null> {
  return readDocument(firestoreRefs.kelasDoc(kelasId));
}

/**
 * Mengambil seluruh keanggotaan peserta pada suatu kelas.
 */
export async function ambilPesertaKelas(
  kelasId: string,
): Promise<WithId<PesertaDoc>[]> {
  return readCollection(firestoreRefs.peserta(kelasId));
}

/**
 * Menambahkan beberapa praktikan sekaligus.
 * Menggunakan helper tambahPeserta yang sudah tersedia.
 */
export async function tambahBanyakPraktikan(
  kelasId: string,
  praktikan: UserProfile[],
): Promise<void> {
  for (const user of praktikan) {
    await tambahPeserta(
      kelasId,
      user.uid,
      user.nama,
      user.nim,
    );
  }
}

/**
 * Menonaktifkan keanggotaan praktikan pada kelas.
 * Dokumen peserta tidak dihapus.
 */
export async function keluarkanPraktikan(
  kelasId: string,
  uid: string,
): Promise<void> {
  return nonaktifkanPeserta(kelasId, uid);
}

/**
 * Memindahkan praktikan ke kelas lain.
 * Keanggotaan lama dinonaktifkan, lalu dibuat keanggotaan baru.
 */
export async function pindahkanPraktikan(
  kelasAsalId: string,
  kelasTujuanId: string,
  peserta: Pick<PesertaDoc, 'uid' | 'nama'>,
): Promise<void> {
  if (kelasAsalId === kelasTujuanId) {
    throw new Error('Kelas tujuan sama dengan kelas asal.');
  }

  await nonaktifkanPeserta(kelasAsalId, peserta.uid);

  await tambahPeserta(
    kelasTujuanId,
    peserta.uid,
    peserta.nama,
  );
}

/**
 * Menyimpan daftar Asprak pada suatu kelas.
 */
export async function simpanAsprakKelas(
  kelasId: string,
  asistenUids: string[],
): Promise<void> {
  return updateDocument(
    firestoreRefs.kelasDoc(kelasId),
    {
      asistenUids,
      updatedAt: serverTimestamp(),
    },
  );
}
