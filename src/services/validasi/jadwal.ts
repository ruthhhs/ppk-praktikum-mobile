import { BATAS_JADWAL } from "../../data/validasi";
import {
  periksaBentrokJadwal,
  rentangJadwalJakarta,
} from "./sesi";

export type KodeValidasiJadwal =
  | "JUMLAH_PERTEMUAN_TIDAK_VALID"
  | "PERTEMUAN_TIDAK_VALID"
  | "KELAS_TIDAK_VALID"
  | "KELAS_ACUAN_TIDAK_VALID"
  | "JADWAL_ACUAN_TIDAK_VALID"
  | "TANGGAL_TIDAK_VALID"
  | "TANGGAL_LAMPAU"
  | "HARI_TIDAK_VALID"
  | "JADWAL_SUDAH_DIMULAI"
  | "JAM_TIDAK_VALID"
  | "DURASI_TIDAK_VALID"
  | "PERTEMUAN_DUPLIKAT"
  | "ASPRAK_TIDAK_VALID"
  | "PRAKTIKAN_TIDAK_VALID"
  | "SESI_DIBUKA"
  | "BENTROK_LAB"
  | "BENTROK_ASPRAK"
  | "BENTROK_PRAKTIKAN"
  | "PRAKTIKAN_SUDAH_KELAS_AKTIF";

export class ValidasiError extends Error {
  public readonly pesan: string;

  constructor(
    public readonly kode: KodeValidasiJadwal,
    pesan: string,
  ) {
    super(pesan);
    this.name = "ValidasiError";
    this.pesan = pesan;
  }
}

export type KelasUntukValidasiJadwal = {
  id: string;
  praktikumId: string;
  labId?: string;
  asistenUids: readonly string[];
  praktikanUidsAktif: readonly string[];
  aktif: boolean;
};

export type JadwalUntukValidasi = {
  id: string;
  kelasId: string;
  pertemuanKe: number;
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  aktif: boolean;
};

export type InputValidasiJadwal = Omit<
  JadwalUntukValidasi,
  "id" | "aktif"
> & {
  id?: string;
};

type RentangJadwal = Pick<
  InputValidasiJadwal,
  "tanggal" | "jamMulai" | "jamSelesai"
>;

function jamKeMenit(jam: string): number | null {
  const cocok = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(jam);
  if (!cocok) return null;
  return Number(cocok[1]) * 60 + Number(cocok[2]);
}

function tanggalValid(tanggal: string): boolean {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggal);
  if (!cocok) return false;

  const tahun = Number(cocok[1]);
  const bulan = Number(cocok[2]);
  const hari = Number(cocok[3]);
  const date = new Date(tahun, bulan - 1, hari);

  return (
    date.getFullYear() === tahun &&
    date.getMonth() === bulan - 1 &&
    date.getDate() === hari
  );
}

function tanggalJakarta(date: Date): string {
  const waktuJakarta = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return waktuJakarta.toISOString().slice(0, 10);
}

function apakahAkhirPekan(tanggal: string): boolean {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggal);
  if (!cocok) return false;

  const tahun = Number(cocok[1]);
  const bulan = Number(cocok[2]);
  const hari = Number(cocok[3]);
  const hariDalamMinggu = new Date(
    Date.UTC(tahun, bulan - 1, hari),
  ).getUTCDay();

  // 0 = Minggu, 6 = Sabtu
  return hariDalamMinggu === 0 || hariDalamMinggu === 6;
}

function pastikanTanggalTidakLampau(tanggal: string, sekarang: Date): void {
  if (!tanggalValid(tanggal)) {
    throw new ValidasiError(
      "TANGGAL_TIDAK_VALID",
      "Tanggal harus valid dengan format YYYY-MM-DD.",
    );
  }

  if (tanggal < tanggalJakarta(sekarang)) {
    throw new ValidasiError(
      "TANGGAL_LAMPAU",
      "Jadwal tidak dapat dibuat pada tanggal yang sudah lewat.",
    );
  }

  if (apakahAkhirPekan(tanggal)) {
    throw new ValidasiError(
      "HARI_TIDAK_VALID",
      "Jadwal praktikum hanya tersedia pada hari Senin sampai Jumat.",
    );
  }
}

function pastikanRentangJamValid(
  jamMulai: string,
  jamSelesai: string,
): { mulai: number; selesai: number } {
  const mulai = jamKeMenit(jamMulai);
  const selesai = jamKeMenit(jamSelesai);

  if (mulai === null || selesai === null) {
    throw new ValidasiError(
      "JAM_TIDAK_VALID",
      "Jam harus menggunakan format 24 jam HH:mm.",
    );
  }

  if (
    mulai < BATAS_JADWAL.jamMulaiMinimumMenit ||
    mulai > BATAS_JADWAL.jamSelesaiMaksimumMenit ||
    selesai < BATAS_JADWAL.jamMulaiMinimumMenit ||
    selesai > BATAS_JADWAL.jamSelesaiMaksimumMenit
  ) {
    throw new ValidasiError(
      "JAM_TIDAK_VALID",
      `Jam jadwal praktikum hanya diperbolehkan antara ${BATAS_JADWAL.jamMulaiMinimum} sampai ${BATAS_JADWAL.jamSelesaiMaksimum}.`,
    );
  }

  const durasi = selesai - mulai;
  if (
    durasi < BATAS_JADWAL.durasiMinimumMenit ||
    durasi > BATAS_JADWAL.durasiMaksimumMenit
  ) {
    throw new ValidasiError(
      "DURASI_TIDAK_VALID",
      "Jam selesai harus setelah jam mulai pada hari yang sama.",
    );
  }

  return { mulai, selesai };
}

function pastikanJadwalBelumDimulai(
  jadwal: RentangJadwal,
  sekarang: Date,
): void {
  const rentang = rentangJadwalJakarta(jadwal);
  if (!rentang) {
    throw new ValidasiError(
      "DURASI_TIDAK_VALID",
      "Tanggal atau rentang jam jadwal tidak valid.",
    );
  }

  if (rentang.mulai.getTime() <= sekarang.getTime()) {
    throw new ValidasiError(
      "JADWAL_SUDAH_DIMULAI",
      "Waktu mulai jadwal harus masih di masa depan.",
    );
  }
}

function jadwalBentrok(
  kandidat: RentangJadwal,
  jadwalLain: Pick<JadwalUntukValidasi, "tanggal" | "jamMulai" | "jamSelesai">,
): boolean {
  const status = periksaBentrokJadwal(kandidat, jadwalLain);
  if (status === "jadwal_tidak_valid") {
    throw new ValidasiError(
      "JADWAL_ACUAN_TIDAK_VALID",
      "Ada jadwal aktif dengan waktu tidak valid; periksa data jadwal tersebut.",
    );
  }

  return status === "bentrok";
}

function punyaIrisan(
  daftarPertama: readonly string[],
  daftarKedua: readonly string[],
): boolean {
  const nilaiKedua = new Set(daftarKedua);
  return daftarPertama.some((nilai) => nilaiKedua.has(nilai));
}

export function validasiJumlahPertemuan(jumlah: number): void {
  if (
    !Number.isInteger(jumlah) ||
    jumlah < BATAS_JADWAL.jumlahPertemuanMinimum ||
    jumlah > BATAS_JADWAL.jumlahPertemuanMaksimum
  ) {
    throw new ValidasiError(
      "JUMLAH_PERTEMUAN_TIDAK_VALID",
      `Jumlah pertemuan harus ${BATAS_JADWAL.jumlahPertemuanMinimum}-${BATAS_JADWAL.jumlahPertemuanMaksimum}.`,
    );
  }
}

export function validasiSatuKelasPerPraktikum(input: {
  praktikumId: string;
  praktikanUids: readonly string[];
  kelasAktif: readonly KelasUntukValidasiJadwal[];
  kecualikanKelasId?: string;
}): void {
  const { praktikumId, praktikanUids, kelasAktif, kecualikanKelasId } = input;

  for (const kelas of kelasAktif) {
    if (
      !kelas.aktif ||
      kelas.praktikumId !== praktikumId ||
      kelas.id === kecualikanKelasId
    ) {
      continue;
    }

    if (punyaIrisan(praktikanUids, kelas.praktikanUidsAktif)) {
      throw new ValidasiError(
        "PRAKTIKAN_SUDAH_KELAS_AKTIF",
        "Praktikan sudah terdaftar pada kelas aktif lain di praktikum ini.",
      );
    }
  }
}

export function validasiPenugasanAsprak(input: {
  asprakUids: readonly string[];
  kelasTerkait: readonly KelasUntukValidasiJadwal[];
  jadwalAktif: readonly JadwalUntukValidasi[];
}): void {
  const asprakUids = [...new Set(input.asprakUids)];
  if (
    asprakUids.length !== input.asprakUids.length ||
    asprakUids.some((uid) => !uid.trim())
  ) {
    throw new ValidasiError(
      "ASPRAK_TIDAK_VALID",
      "Daftar Asprak untuk penugasan tidak valid.",
    );
  }
  if (asprakUids.length === 0) return;

  const kelasPerId = new Map(
    input.kelasTerkait.map((kelas) => [kelas.id, kelas]),
  );
  const jadwalPerAsprak = new Map<string, JadwalUntukValidasi[]>(
    asprakUids.map((uid) => [uid, []]),
  );

  for (const jadwal of input.jadwalAktif) {
    if (!jadwal.aktif) continue;

    const kelas = kelasPerId.get(jadwal.kelasId);
    if (!kelas) {
      throw new ValidasiError(
        "KELAS_ACUAN_TIDAK_VALID",
        "Data kelas dari jadwal aktif tidak tersedia untuk pemeriksaan penugasan.",
      );
    }

    if (!kelas.aktif) continue;

    const rentang = rentangJadwalJakarta(jadwal);
    if (!rentang) {
      throw new ValidasiError(
        "JADWAL_ACUAN_TIDAK_VALID",
        "Ada jadwal aktif dengan waktu tidak valid; periksa data jadwal tersebut.",
      );
    }

    for (const uid of asprakUids) {
      if (kelas.asistenUids.includes(uid)) {
        jadwalPerAsprak.get(uid)?.push(jadwal);
      }
    }
  }

  for (const jadwalAsprak of jadwalPerAsprak.values()) {
    for (let i = 0; i < jadwalAsprak.length; i += 1) {
      for (let j = i + 1; j < jadwalAsprak.length; j += 1) {
        const pertama = jadwalAsprak[i];
        const kedua = jadwalAsprak[j];
        if (pertama.kelasId === kedua.kelasId) continue;

        if (jadwalBentrok(pertama, kedua)) {
          throw new ValidasiError(
            "BENTROK_ASPRAK",
            `Asprak memiliki jadwal bentrok di lebih dari satu kelas.`,
          );
        }
      }
    }
  }
}

/**
 * Memvalidasi penugasan praktikan ke sebuah kelas:
 * satu kelas aktif per praktikum dan tidak bentrok jadwal dengan kelas aktif lain.
 */
export function validasiPenugasanPraktikan(input: {
  kelasId: string;
  praktikumId: string;
  praktikanUids: readonly string[];
  kelasTerkait: readonly KelasUntukValidasiJadwal[];
  jadwalAktif: readonly JadwalUntukValidasi[];
  kecualikanKelasId?: string;
}): void {
  const praktikanUids = [...new Set(input.praktikanUids)];
  if (
    praktikanUids.length !== input.praktikanUids.length ||
    praktikanUids.some((uid) => !uid.trim())
  ) {
    throw new ValidasiError(
      "PRAKTIKAN_TIDAK_VALID",
      "Daftar praktikan tidak valid atau berisi duplikat.",
    );
  }
  if (praktikanUids.length === 0) return;

  const kelasPerId = new Map(
    input.kelasTerkait.map((kelas) => [kelas.id, kelas]),
  );
  const kelasTarget = kelasPerId.get(input.kelasId);
  if (
    !kelasTarget ||
    !kelasTarget.aktif ||
    kelasTarget.praktikumId !== input.praktikumId
  ) {
    throw new ValidasiError(
      "KELAS_TIDAK_VALID",
      "Kelas tujuan tidak aktif atau tidak sesuai dengan praktikum.",
    );
  }

  validasiSatuKelasPerPraktikum({
    praktikumId: input.praktikumId,
    praktikanUids,
    kelasAktif: input.kelasTerkait,
    kecualikanKelasId: input.kecualikanKelasId,
  });

  const jadwalTarget: JadwalUntukValidasi[] = [];
  const jadwalKelasLain: {
    jadwal: JadwalUntukValidasi;
    kelas: KelasUntukValidasiJadwal;
  }[] = [];

  for (const jadwal of input.jadwalAktif) {
    if (!jadwal.aktif) continue;

    const kelas = kelasPerId.get(jadwal.kelasId);
    if (!kelas) {
      throw new ValidasiError(
        "KELAS_ACUAN_TIDAK_VALID",
        "Data kelas dari jadwal aktif tidak tersedia untuk pemeriksaan bentrok praktikan.",
      );
    }

    if (!kelas.aktif) continue;

    if (!rentangJadwalJakarta(jadwal)) {
      throw new ValidasiError(
        "JADWAL_ACUAN_TIDAK_VALID",
        "Ada jadwal aktif dengan waktu tidak valid; periksa data jadwal tersebut.",
      );
    }

    if (jadwal.kelasId === input.kelasId) {
      jadwalTarget.push(jadwal);
    } else if (jadwal.kelasId !== input.kecualikanKelasId) {
      jadwalKelasLain.push({ jadwal, kelas });
    }
  }

  if (jadwalTarget.length === 0) return;

  for (const { jadwal: jadwalLain, kelas: kelasLain } of jadwalKelasLain) {
    if (!punyaIrisan(praktikanUids, kelasLain.praktikanUidsAktif)) continue;

    for (const jadwalTujuan of jadwalTarget) {
      if (jadwalBentrok(jadwalTujuan, jadwalLain)) {
        throw new ValidasiError(
          "BENTROK_PRAKTIKAN",
          "Praktikan memiliki jadwal bentrok dengan kelas lain.",
        );
      }
    }
  }
}

export function validasiJadwal(input: {
  jadwal: InputValidasiJadwal;
  kelas: KelasUntukValidasiJadwal;
  jadwalAktif: readonly JadwalUntukValidasi[];
  kelasTerkait: readonly KelasUntukValidasiJadwal[];
  sekarang: Date;
}): void {
  const { jadwal, kelas, jadwalAktif, kelasTerkait, sekarang } = input;

  if (jadwal.kelasId !== kelas.id) {
    throw new ValidasiError(
      "KELAS_TIDAK_VALID",
      "Kelas pada jadwal tidak sesuai dengan data kelas yang dipilih.",
    );
  }

  if (
    !Number.isInteger(jadwal.pertemuanKe) ||
    jadwal.pertemuanKe < BATAS_JADWAL.jumlahPertemuanMinimum ||
    jadwal.pertemuanKe > BATAS_JADWAL.jumlahPertemuanMaksimum
  ) {
    throw new ValidasiError(
      "PERTEMUAN_TIDAK_VALID",
      `Nomor pertemuan harus ${BATAS_JADWAL.jumlahPertemuanMinimum}-${BATAS_JADWAL.jumlahPertemuanMaksimum}.`,
    );
  }

  pastikanTanggalTidakLampau(jadwal.tanggal, sekarang);
  pastikanRentangJamValid(jadwal.jamMulai, jadwal.jamSelesai);
  pastikanJadwalBelumDimulai(jadwal, sekarang);

  const kelasPerId = new Map(
    [...kelasTerkait, kelas].map((item) => [item.id, item]),
  );

  for (const jadwalLain of jadwalAktif) {
    if (
      !jadwalLain.aktif ||
      jadwalLain.id === jadwal.id
    ) {
      continue;
    }

    if (
      jadwalLain.kelasId === kelas.id &&
      jadwalLain.pertemuanKe === jadwal.pertemuanKe
    ) {
      throw new ValidasiError(
        "PERTEMUAN_DUPLIKAT",
        "Nomor pertemuan ini sudah memiliki jadwal aktif.",
      );
    }

    const kelasLain = kelasPerId.get(jadwalLain.kelasId);
    if (!kelasLain) {
      throw new ValidasiError(
        "KELAS_ACUAN_TIDAK_VALID",
        "Data kelas dari jadwal aktif tidak tersedia untuk pemeriksaan bentrok.",
      );
    }

    if (!kelasLain.aktif || !jadwalBentrok(jadwal, jadwalLain)) continue;

    if (kelas.labId && kelas.labId === kelasLain.labId) {
      throw new ValidasiError(
        "BENTROK_LAB",
        "Laboratorium sudah digunakan oleh jadwal lain pada waktu tersebut.",
      );
    }

    if (punyaIrisan(kelas.asistenUids, kelasLain.asistenUids)) {
      throw new ValidasiError(
        "BENTROK_ASPRAK",
        "Asprak yang ditugaskan memiliki jadwal lain pada waktu tersebut.",
      );
    }

    if (
      punyaIrisan(kelas.praktikanUidsAktif, kelasLain.praktikanUidsAktif)
    ) {
      throw new ValidasiError(
        "BENTROK_PRAKTIKAN",
        "Praktikan memiliki jadwal lain pada waktu tersebut.",
      );
    }
  }
}

export function validasiRentangJadwal(input: {
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  sekarang: Date;
}): void {
  pastikanTanggalTidakLampau(input.tanggal, input.sekarang);
  pastikanRentangJamValid(input.jamMulai, input.jamSelesai);
  pastikanJadwalBelumDimulai(input, input.sekarang);
}
