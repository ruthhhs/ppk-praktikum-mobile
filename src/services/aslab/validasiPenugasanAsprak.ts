import { query, where } from "@react-native-firebase/firestore";
import type { KelasDoc } from "../../data/firestoreType";
import type { WithId } from "../firebase/firestore";
import {
  firestoreRefs,
  readCollection,
  readDocument,
} from "../firebase/firestore";
import {
  type KelasUntukValidasiJadwal,
  type JadwalUntukValidasi,
  ValidasiError,
  validasiPenugasanAsprak,
} from "../validasi/jadwal";
import { pastikanTidakAdaSesiDibuka } from "./validasiSesiAktif";

type PerubahanPenugasanAsprak = {
  kelasId: string;
  asistenUids: readonly string[];
};

export async function validasiPerubahanPenugasanAsprak(
  kelasTerkait: readonly WithId<KelasDoc>[],
  perubahan: readonly PerubahanPenugasanAsprak[],
): Promise<void> {
  const kelasPerId = new Map(kelasTerkait.map((kelas) => [kelas.id, kelas]));
  const perubahanPerKelas = new Map<string, readonly string[]>();

  for (const item of perubahan) {
    if (perubahanPerKelas.has(item.kelasId)) {
      throw new ValidasiError(
        "KELAS_TIDAK_VALID",
        "Kelas penugasan Asprak terdaftar lebih dari satu kali.",
      );
    }
    if (new Set(item.asistenUids).size !== item.asistenUids.length) {
      throw new ValidasiError(
        "ASPRAK_TIDAK_VALID",
        "Daftar Asprak untuk penugasan tidak boleh berisi duplikat.",
      );
    }
    if (
      item.asistenUids.some(
        (uid) => typeof uid !== "string" || !uid.trim(),
      )
    ) {
      throw new ValidasiError(
        "ASPRAK_TIDAK_VALID",
        "Daftar Asprak untuk penugasan tidak valid.",
      );
    }
    if (item.asistenUids.length === 0) {
      throw new ValidasiError(
        "ASPRAK_TIDAK_VALID",
        "Setiap kelas harus memiliki minimal satu Asprak.",
      );
    }
    if (!kelasPerId.has(item.kelasId)) {
      throw new ValidasiError(
        "KELAS_TIDAK_VALID",
        "Kelas penugasan tidak termasuk dalam lingkup Aslab.",
      );
    }

    perubahanPerKelas.set(item.kelasId, item.asistenUids);
  }

  const kelasFinal = kelasTerkait.map((kelas) => ({
    ...kelas,
    asistenUids: [
      ...(perubahanPerKelas.get(kelas.id) ?? kelas.asistenUids ?? []),
    ],
  }));
  const kelasAsistenLama = new Map(
    kelasTerkait.map((kelas) => [
      kelas.id,
      new Set(kelas.asistenUids ?? []),
    ]),
  );
  const asprakBaru = new Set<string>();
  const praktikumBaru = new Set<string>();
  const kelasDenganAsprakDilepas: string[] = [];

  for (const item of perubahan) {
    const kelas = kelasPerId.get(item.kelasId);
    if (!kelas) continue;

    const asistenLama = kelasAsistenLama.get(item.kelasId) ?? new Set();
    const asistenBaruSet = new Set(item.asistenUids);
    if ([...asistenLama].some((uid) => !asistenBaruSet.has(uid))) {
      kelasDenganAsprakDilepas.push(item.kelasId);
    }

    const tambahan = item.asistenUids.filter(
      (uid) => !asistenLama.has(uid),
    );
    if (tambahan.length > 0 && !kelas.aktif) {
      throw new ValidasiError(
        "KELAS_TIDAK_VALID",
        "Asprak hanya dapat ditugaskan ke kelas aktif.",
      );
    }
    if (tambahan.length > 0) {
      praktikumBaru.add(kelas.praktikumId);
    }
    tambahan.forEach((uid) => asprakBaru.add(uid));
  }

  if (kelasDenganAsprakDilepas.length > 0) {
    await pastikanTidakAdaSesiDibuka(
      kelasDenganAsprakDilepas,
      "Asprak tidak dapat dilepas selama kelas memiliki sesi yang sedang dibuka.",
    );
  }

  if (asprakBaru.size === 0) return;

  const praktikumAktif = await Promise.all(
    [...praktikumBaru].map((id) =>
      readDocument(firestoreRefs.praktikumDoc(id)),
    ),
  );
  if (praktikumAktif.some((praktikum) => !praktikum?.aktif)) {
    throw new ValidasiError(
      "KELAS_TIDAK_VALID",
      "Asprak hanya dapat ditugaskan ke kelas pada praktikum aktif.",
    );
  }

  const profilAsprak = await Promise.all(
    [...asprakBaru].map((uid) => readDocument(firestoreRefs.user(uid))),
  );
  if (
    profilAsprak.some(
      (profil) => !profil || !["asprak", "asisten"].includes(profil.role),
    )
  ) {
    throw new ValidasiError(
      "ASPRAK_TIDAK_VALID",
      "Akun yang dipilih bukan akun Asprak yang valid.",
    );
  }

  const kelasUntukDiperiksa = kelasFinal.filter(
    (kelas) =>
      kelas.aktif &&
      kelas.asistenUids.some((uid) => asprakBaru.has(uid)),
  );
  const jadwalPerKelas = await Promise.all(
    kelasUntukDiperiksa.map((kelas) =>
      readCollection(
        query(
          firestoreRefs.jadwal(),
          where("kelasId", "==", kelas.id),
        ),
      ),
    ),
  );

  const kelasValidasi = kelasUntukDiperiksa.map(
    (kelas): KelasUntukValidasiJadwal => ({
      id: kelas.id,
      praktikumId: kelas.praktikumId,
      labId: kelas.labId,
      asistenUids: kelas.asistenUids,
      praktikanUidsAktif: [],
      aktif: kelas.aktif,
    }),
  );
  const jadwalAktif = jadwalPerKelas.flatMap(
    (jadwal): JadwalUntukValidasi[] => jadwal,
  );

  validasiPenugasanAsprak({
    asprakUids: [...asprakBaru],
    kelasTerkait: kelasValidasi,
    jadwalAktif,
  });
}
