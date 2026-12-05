
import {
  query,
  where,
} from '@react-native-firebase/firestore';

import type {
  JadwalDoc,
  KelasDoc,
  PesertaDoc,
  WithId,
} from '../../data/firestoreType';

import type {
  UserProfile,
} from '../../data/types';

import { rnAuth } from '../firebase';
import {
  ambilDaftarPraktikan,
  firestoreRefs,
  nonaktifkanPeserta,
  pantauPesertaKelas,
  pindahkanPeserta,
  readCollection,
  readDocument,
  serverTimestamp,
  tambahPeserta,
  updateDocument,
} from '../firebase/firestore';

import type {
  FirestoreListenerError,
} from '../firebase/firestore';
import {
  type JadwalUntukValidasi,
  type KelasUntukValidasiJadwal,
  validasiPenugasanPraktikan,
} from '../validasi/jadwal';
import { validasiPerubahanPenugasanAsprak } from './validasiPenugasanAsprak';
import { pastikanTidakAdaSesiDibuka } from './validasiSesiAktif';

export async function ambilSemuaKelasDalamLingkupAslab(
  kelasTarget: WithId<KelasDoc>,
): Promise<WithId<KelasDoc>[]> {
  const aslabUid = rnAuth.currentUser?.uid;
  const praktikumIds = new Set<string>([kelasTarget.praktikumId]);

  if (aslabUid) {
    const daftarPraktikum = await readCollection(
      query(
        firestoreRefs.praktikum(),
        where('aslabUids', 'array-contains', aslabUid),
      ),
    );
    daftarPraktikum.forEach((item) => praktikumIds.add(item.id));
  }

  const hasilPerPraktikum = await Promise.all(
    [...praktikumIds].map((praktikumId) =>
      readCollection(
        query(
          firestoreRefs.kelas(),
          where('praktikumId', '==', praktikumId),
        ),
      ),
    ),
  );

  const kelasMap = new Map<string, WithId<KelasDoc>>();
  for (const kelas of hasilPerPraktikum.flat()) {
    kelasMap.set(kelas.id, kelas);
  }
  if (!kelasMap.has(kelasTarget.id)) {
    kelasMap.set(kelasTarget.id, kelasTarget);
  }

  return [...kelasMap.values()];
}

async function ambilKonteksValidasiPeserta(
  kelasId: string,
  subjek = 'Praktikan',
): Promise<{
  praktikumId: string;
  kelasAktif: KelasUntukValidasiJadwal[];
  jadwalAktif: JadwalUntukValidasi[];
}> {
  const kelasTarget = await readDocument(firestoreRefs.kelasDoc(kelasId));
  if (!kelasTarget) {
    throw new Error('Kelas tujuan tidak ditemukan.');
  }
  if (!kelasTarget.aktif) {
    throw new Error(`${subjek} hanya dapat ditambahkan ke kelas aktif.`);
  }

  const praktikum = await readDocument(
    firestoreRefs.praktikumDoc(kelasTarget.praktikumId),
  );
  if (!praktikum?.aktif) {
    throw new Error(`${subjek} hanya dapat ditambahkan ke praktikum aktif.`);
  }

  const semuaKelas = await ambilSemuaKelasDalamLingkupAslab({
    ...kelasTarget,
    id: kelasId,
  });
  const dataKelas = await Promise.all(
    semuaKelas
      .filter((kelas) => kelas.aktif)
      .map(async (kelas): Promise<{
        kelas: KelasUntukValidasiJadwal;
        jadwal: WithId<JadwalDoc>[];
      }> => {
        const [peserta, jadwal] = await Promise.all([
          readCollection(firestoreRefs.peserta(kelas.id)),
          readCollection(
            query(firestoreRefs.jadwal(), where('kelasId', '==', kelas.id)),
          ),
        ]);
        return {
          kelas: {
            id: kelas.id,
            praktikumId: kelas.praktikumId,
            labId: kelas.labId,
            asistenUids: kelas.asistenUids ?? [],
            praktikanUidsAktif: peserta
              .filter((item) => item.aktif)
              .map((item) => item.uid),
            aktif: kelas.aktif,
          },
          jadwal,
        };
      }),
  );

  return {
    praktikumId: kelasTarget.praktikumId,
    kelasAktif: dataKelas.map((item) => item.kelas),
    jadwalAktif: dataKelas.flatMap((item) => item.jadwal),
  };
}

/**
 * Mengambil konteks kelas dan jadwal aktif lintas praktikum milik Aslab
 * untuk memvalidasi baris impor CSV praktikan dan Asprak.
 */
export async function ambilKonteksValidasiImpor(kelasId: string): Promise<{
  kelasId: string;
  praktikumId: string;
  kelasAktif: KelasUntukValidasiJadwal[];
  jadwalAktif: JadwalUntukValidasi[];
}> {
  const konteks = await ambilKonteksValidasiPeserta(kelasId, 'Data impor');
  return {
    kelasId,
    praktikumId: konteks.praktikumId,
    kelasAktif: konteks.kelasAktif,
    jadwalAktif: konteks.jadwalAktif,
  };
}

async function ambilAkunPraktikan(uid: string): Promise<UserProfile> {
  if (!uid.trim()) {
    throw new Error('UID praktikan tidak valid.');
  }

  const akun = await readDocument(firestoreRefs.user(uid));
  if (!akun || akun.role !== 'praktikan') {
    throw new Error('Akun yang dipilih bukan akun Praktikan yang valid.');
  }

  return akun;
}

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
  if (praktikan.length === 0) return;

  const uids = praktikan.map((user) => user.uid);
  if (new Set(uids).size !== uids.length) {
    throw new Error('Daftar praktikan tidak boleh berisi duplikat.');
  }

  const [konteks, akunPraktikan] = await Promise.all([
    ambilKonteksValidasiPeserta(kelasId),
    Promise.all(uids.map((uid) => ambilAkunPraktikan(uid))),
  ]);
  validasiPenugasanPraktikan({
    kelasId,
    praktikumId: konteks.praktikumId,
    praktikanUids: uids,
    kelasTerkait: konteks.kelasAktif,
    jadwalAktif: konteks.jadwalAktif,
  });

  for (const user of akunPraktikan) {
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
  await pastikanTidakAdaSesiDibuka(
    kelasId,
    'Praktikan tidak dapat dinonaktifkan selama kelas memiliki sesi yang sedang dibuka.',
  );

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

  await pastikanTidakAdaSesiDibuka(
    kelasAsalId,
    'Praktikan tidak dapat dipindahkan selama kelas asal memiliki sesi yang sedang dibuka.',
  );
  await pastikanTidakAdaSesiDibuka(
    kelasTujuanId,
    'Praktikan tidak dapat dipindahkan ke kelas tujuan yang memiliki sesi sedang dibuka.',
  );

  const [kelasAsal, keanggotaanAsal, konteksTujuan, akun] = await Promise.all([
    readDocument(firestoreRefs.kelasDoc(kelasAsalId)),
    readDocument(firestoreRefs.pesertaDoc(kelasAsalId, peserta.uid)),
    ambilKonteksValidasiPeserta(kelasTujuanId),
    ambilAkunPraktikan(peserta.uid),
  ]);
  if (!kelasAsal) {
    throw new Error('Kelas asal tidak ditemukan.');
  }
  if (
    !keanggotaanAsal ||
    !keanggotaanAsal.aktif ||
    keanggotaanAsal.uid !== peserta.uid
  ) {
    throw new Error('Praktikan tidak terdaftar aktif di kelas asal.');
  }
  if (kelasAsal.praktikumId !== konteksTujuan.praktikumId) {
    throw new Error('Pindah kelas hanya dapat dilakukan dalam praktikum yang sama.');
  }

  validasiPenugasanPraktikan({
    kelasId: kelasTujuanId,
    praktikumId: konteksTujuan.praktikumId,
    praktikanUids: [akun.uid],
    kelasTerkait: konteksTujuan.kelasAktif,
    jadwalAktif: konteksTujuan.jadwalAktif,
    kecualikanKelasId: kelasAsalId,
  });

  await pindahkanPeserta(
    kelasAsalId,
    kelasTujuanId,
    akun.uid,
    keanggotaanAsal.nama || peserta.nama,
    akun.nim,
  );
}

/**
 * Menyimpan daftar Asprak pada suatu kelas.
 */
export async function simpanAsprakKelas(
  kelasId: string,
  asistenUids: string[],
): Promise<void> {
  const kelasTarget = await readDocument(firestoreRefs.kelasDoc(kelasId));
  if (!kelasTarget) {
    throw new Error('Kelas tidak ditemukan.');
  }
  const kelasTerkait = await ambilSemuaKelasDalamLingkupAslab({
    ...kelasTarget,
    id: kelasId,
  });

  await validasiPerubahanPenugasanAsprak(kelasTerkait, [
    { kelasId, asistenUids },
  ]);

  return updateDocument(
    firestoreRefs.kelasDoc(kelasId),
    {
      asistenUids,
      updatedAt: serverTimestamp(),
    },
  );
}
