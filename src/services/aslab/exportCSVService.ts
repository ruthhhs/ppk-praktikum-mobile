import {
  collection,
  query, Query,
  where,
} from "@react-native-firebase/firestore";

import type {
  KelasDoc,
  JadwalDoc,
  PesertaDoc,
  WithId,
} from "../../data/firestoreType";

import type {
  UserProfile,
} from "../../data/types";

import {
  firestoreRefs,
  readCollection,
} from "../firebase/firestore";



type BarisExport = Record<string, unknown>;

type UserExport = WithId<UserProfile> & {
  uid?: string;
  nama?: string;
  email?: string;
  nim?: string;
  role?: string;
};

/**
 * Mengambil kelas dalam satu praktikum.
 */
async function ambilKelas(
  praktikumId: string,
): Promise<WithId<KelasDoc>[]> {
  return readCollection(
    query(
      firestoreRefs.kelas(),
      where("praktikumId", "==", praktikumId),
    ),
  );
}

/**
 * Mengambil seluruh akun Asprak.
 */
async function ambilAkunAsprak(): Promise<UserExport[]> {
  return readCollection(
    query(
      firestoreRefs.users(),
      where("role", "in", ["asprak", "asisten"]),
    ),
  ) as Promise<UserExport[]>;
}

/**
 * Mengambil seluruh jadwal berdasarkan kelas.
 */
async function ambilJadwalKelas(
  kelasId: string,
): Promise<WithId<JadwalDoc>[]> {
  return readCollection(
    query(
      firestoreRefs.jadwal(),
      where("kelasId", "==", kelasId),
    ),
  );
}

/**
 * Ekspor daftar kelas.
 */
export async function eksporDataKelas(
  praktikumId: string,
): Promise<BarisExport[]> {
  const kelas = await ambilKelas(praktikumId);

  return kelas.map((item) => ({
    nama: item.nama,
    labId: item.labId ?? "",
    jumlahAsprak: item.asistenUids?.length ?? 0,
    jumlahPraktikan: item.praktikanUids?.length ?? 0,
    status: item.aktif ? "Aktif" : "Nonaktif",
  }));
}

/**
 * Ekspor daftar praktikan dari subkoleksi peserta.
 */
export async function eksporDataPraktikan(
  praktikumId: string,
): Promise<BarisExport[]> {
  const kelas = await ambilKelas(praktikumId);
  const hasil: BarisExport[] = [];

  for (const itemKelas of kelas) {
    const pesertaRef = collection(
      firestoreRefs.kelasDoc(itemKelas.id),
      "peserta",
    );

    const peserta = await readCollection<PesertaDoc>(
      pesertaRef as Query<PesertaDoc, PesertaDoc>,
    );

    for (const item of peserta) {
      hasil.push({
        nama: item.nama,
        nim: item.nim ?? "",
        kelas: itemKelas.nama,
        uid: item.uid,
        status: item.aktif ? "Aktif" : "Nonaktif",
      });
    }
  }

  return hasil;
}

/**
 * Ekspor daftar Asprak berdasarkan penugasan kelas.
 */
export async function eksporDataAsprak(
  praktikumId: string,
): Promise<BarisExport[]> {
  const kelas = await ambilKelas(praktikumId);
  const semuaAsprak = await ambilAkunAsprak();

  const hasil: BarisExport[] = [];

  for (const itemKelas of kelas) {
    for (const uid of itemKelas.asistenUids ?? []) {
      const user = semuaAsprak.find(
        (item) => item.uid === uid || item.id === uid,
      );

      hasil.push({
        nama: user?.nama ?? "Akun tidak ditemukan",
        email: user?.email ?? "",
        nim: user?.nim ?? "",
        kelas: itemKelas.nama,
        uid,
      });
    }
  }

  return hasil;
}

/**
 * Ekspor jadwal seluruh kelas dalam praktikum.
 */
export async function eksporDataJadwal(
  praktikumId: string,
): Promise<BarisExport[]> {
  const kelas = await ambilKelas(praktikumId);
  const hasil: BarisExport[] = [];

  for (const itemKelas of kelas) {
    const jadwal = await ambilJadwalKelas(itemKelas.id);

    for (const item of jadwal) {
      hasil.push({
        kelas: itemKelas.nama,
        pertemuan: item.pertemuanKe,
        tanggal: item.tanggal,
        jamMulai: item.jamMulai,
        jamSelesai: item.jamSelesai,
        lokasi: item.lokasi,
        status: item.aktif ? "Aktif" : "Nonaktif",
      });
    }
  }

  return hasil;
}
