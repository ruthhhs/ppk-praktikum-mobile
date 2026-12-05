
import {
  query,
  where,
} from '@react-native-firebase/firestore';

import type {
  KelasDoc,
  WithId,
} from '../../data/firestoreType';

import type {
  UserProfile,
} from '../../data/types';

import {
  addDocument,
  firestoreRefs,
  listenCollection,
  readDocument,
  serverTimestamp,
  updateDocument,
} from '../firebase/firestore';
import { ambilSemuaKelasDalamLingkupAslab } from './pesertaService';
import { validasiPerubahanPenugasanAsprak } from './validasiPenugasanAsprak';
import { pastikanTidakAdaSesiDibuka } from './validasiSesiAktif';

/**
 * Mengambil seluruh kelas berdasarkan praktikumId.
 */
export function pantauKelasPraktikum(
  praktikumId: string,
  onData: (data: WithId<KelasDoc>[]) => void,
  onError: (error: Error) => void,
) {
  const kelasQuery = query(
    firestoreRefs.kelas(),
    where('praktikumId', '==', praktikumId),
  );

  return listenCollection(
    kelasQuery,
    onData,
    onError,
  );
}

/**
 * Mengambil daftar Asprak.
 * Role "asisten" ikut diakomodasi untuk data lama.
 */
export function pantauDaftarAsprak(
  onData: (data: WithId<UserProfile>[]) => void,
  onError: (error: Error) => void,
) {
  const asprakQuery = query(
    firestoreRefs.users(),
    where('role', 'in', ['asprak', 'asisten']),
  );

  return listenCollection(
    asprakQuery,
    onData,
    onError,
  );
}

/**
 * Menambahkan kelas baru.
 */
export async function tambahKelas(
  data: {
    praktikumId: string;
    nama: string;
    labId: string;
    asistenUids: string[];
  },
) {
  return addDocument(
    firestoreRefs.kelas(),
    {
      praktikumId: data.praktikumId,
      nama: data.nama.trim(),
      labId: data.labId,
      asistenUids: data.asistenUids,
      praktikanUids: [],
      aktif: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  );
}

/**
 * Mengubah informasi kelas.
 */
export async function ubahKelas(
  kelasId: string,
  data: {
    nama: string;
    labId: string;
    asistenUids: string[];
  },
) {
  const kelasSaatIni = await readDocument(firestoreRefs.kelasDoc(kelasId));
  if (!kelasSaatIni) {
    throw new Error('Kelas tidak ditemukan.');
  }

  if (data.labId !== kelasSaatIni.labId) {
    await pastikanTidakAdaSesiDibuka(
      kelasId,
      'Laboratorium kelas tidak dapat diubah selama ada sesi yang sedang dibuka.',
    );
  }

  const kelasTerkait = await ambilSemuaKelasDalamLingkupAslab({
    ...kelasSaatIni,
    id: kelasId,
  });
  await validasiPerubahanPenugasanAsprak(kelasTerkait, [
    { kelasId, asistenUids: data.asistenUids },
  ]);

  return updateDocument(
    firestoreRefs.kelasDoc(kelasId),
    {
      nama: data.nama.trim(),
      labId: data.labId,
      asistenUids: data.asistenUids,
      updatedAt: serverTimestamp(),
    },
  );
}

/**
 * Mengaktifkan atau menonaktifkan kelas.
 * Menggunakan soft delete, bukan menghapus dokumen.
 */
export async function ubahStatusKelas(
  kelasId: string,
  aktif: boolean,
) {
  if (!aktif) {
    await pastikanTidakAdaSesiDibuka(
      kelasId,
      'Kelas tidak dapat dinonaktifkan selama memiliki sesi yang sedang dibuka.',
    );
  }

  return updateDocument(
    firestoreRefs.kelasDoc(kelasId),
    {
      aktif,
      updatedAt: serverTimestamp(),
    },
  );
}
