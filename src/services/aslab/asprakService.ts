import { query, where } from "@react-native-firebase/firestore";

import type { KelasDoc, PraktikumDoc } from "@/data/firestoreType";
import type { UserProfile } from "@/data/types";

import {
  firestoreRefs,
  readCollection,
  readDocument,
  serverTimestamp,
  updateDocument,
} from "@/services/firebase/firestore";
import { validasiPerubahanPenugasanAsprak } from "./validasiPenugasanAsprak";

import type { WithId } from "@/services/firebase/firestore";

/**
 * Mengambil seluruh akun Asprak.
 * Role "asisten" tetap disertakan untuk mendukung data lama.
 */
export async function ambilDaftarAsprak(): Promise<WithId<UserProfile>[]> {
  return readCollection(
    query(firestoreRefs.users(), where("role", "in", ["asprak", "asisten"])),
  );
}

/**
 * Mengambil praktikum yang dimiliki/dikelola oleh Aslab yang login.
 */
export async function ambilPraktikumAslab(
  aslabUid: string,
): Promise<WithId<PraktikumDoc>[]> {
  return readCollection(
    query(
      firestoreRefs.praktikum(),
      where("aslabUids", "array-contains", aslabUid),
    ),
  );
}

/**
 * Mengambil kelas dari seluruh praktikum yang dikelola Aslab.
 */
export async function ambilKelasKelolaanAslab(
  aslabUid: string,
): Promise<WithId<KelasDoc>[]> {
  const dataKelolaan = await ambilPraktikumDanKelasKelolaanAslab(aslabUid);

  return dataKelolaan.kelas;
}

/** Mengambil praktikum dan kelas dalam lingkup Aslab dengan satu query praktikum. */
export async function ambilPraktikumDanKelasKelolaanAslab(
  aslabUid: string,
): Promise<{
  praktikum: WithId<PraktikumDoc>[];
  kelas: WithId<KelasDoc>[];
}> {
  const daftarPraktikum = await ambilPraktikumAslab(aslabUid);

  if (daftarPraktikum.length === 0) {
    return { praktikum: daftarPraktikum, kelas: [] };
  }

  const hasil = await Promise.all(
    daftarPraktikum.map((praktikum) =>
      readCollection(
        query(firestoreRefs.kelas(), where("praktikumId", "==", praktikum.id)),
      ),
    ),
  );

  return { praktikum: daftarPraktikum, kelas: hasil.flat() };
}

/**
 * Mengambil kelas yang ditugaskan kepada Asprak tertentu,
 * tetapi hanya dalam lingkup praktikum milik Aslab yang login.
 */
export async function ambilKelasAsprak(
  aslabUid: string,
  asprakUid: string,
): Promise<WithId<KelasDoc>[]> {
  const daftarKelas = await ambilKelasKelolaanAslab(aslabUid);

  return daftarKelas.filter((kelas) =>
    (kelas.asistenUids ?? []).includes(asprakUid),
  );
}

/**
 * Mengambil detail profil Asprak berdasarkan UID.
 */
export async function ambilDetailAsprak(
  asprakUid: string,
): Promise<UserProfile | null> {
  return readDocument(firestoreRefs.user(asprakUid));
}

/**
 * Menyimpan penugasan Asprak.
 *
 * kelasIdsTerpilih = daftar kelas yang harus ditugaskan kepada Asprak.
 * Perubahan hanya dilakukan pada kelas yang berada dalam lingkup Aslab.
 *
 * Asisten lain pada kelas yang sama tetap dipertahankan.
 */
export async function simpanPenugasanAsprak(
  aslabUid: string,
  asprakUid: string,
  kelasIdsTerpilih: string[],
): Promise<void> {
  if (!asprakUid.trim()) {
    throw new Error("Akun Asprak tidak valid.");
  }
  if (new Set(kelasIdsTerpilih).size !== kelasIdsTerpilih.length) {
    throw new Error("Daftar kelas penugasan tidak boleh berisi duplikat.");
  }

  const daftarKelas = await ambilKelasKelolaanAslab(aslabUid);

  const idKelasKelolaan = new Set(daftarKelas.map((kelas) => kelas.id));

  // Mencegah penugasan ke kelas di luar kewenangan Aslab.
  const adaKelasDiLuarLingkup = kelasIdsTerpilih.some(
    (kelasId) => !idKelasKelolaan.has(kelasId),
  );

  if (adaKelasDiLuarLingkup) {
    throw new Error(
      "Terdapat kelas yang tidak termasuk dalam praktikum yang Anda kelola.",
    );
  }

  const kelasTerpilih = new Set(kelasIdsTerpilih);

  const perubahan = daftarKelas.flatMap((kelas) => {
    const sudahDitugaskan = (kelas.asistenUids ?? []).includes(asprakUid);
    const harusDitugaskan = kelasTerpilih.has(kelas.id);

    if (sudahDitugaskan === harusDitugaskan) return [];

    const asistenLama = kelas.asistenUids ?? [];
    const asistenBaru = harusDitugaskan
      ? [...new Set([...asistenLama, asprakUid])]
      : asistenLama.filter((uid) => uid !== asprakUid);

    return [{ kelas, asistenBaru }];
  });

  await validasiPerubahanPenugasanAsprak(
    daftarKelas,
    perubahan.map(({ kelas, asistenBaru }) => ({
      kelasId: kelas.id,
      asistenUids: asistenBaru,
    })),
  );

  await Promise.all(
    perubahan.map(({ kelas, asistenBaru }) => {
      return updateDocument(firestoreRefs.kelasDoc(kelas.id), {
        asistenUids: asistenBaru,
        updatedAt: serverTimestamp(),
      });
    }),
  );
}
