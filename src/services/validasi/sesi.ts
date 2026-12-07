import { BATAS_JADWAL } from "../../data/validasi";

export type JadwalSesi = {
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
};

export type NilaiWaktuSesi =
  | Date
  | { toDate: () => Date }
  | null
  | undefined;

export type InputJendelaSesi =
  | JadwalSesi
  | {
      tanggal?: string;
      jamMulai?: string;
      jamSelesai?: string;
      mulaiAt?: NilaiWaktuSesi;
      selesaiAt?: NilaiWaktuSesi;
      terlewat?: boolean;
    };

export type StatusBentrokJadwal =
  | "bentrok"
  | "tidak_bentrok"
  | "jadwal_tidak_valid";

export type StatusJendelaSesi = {
  bisaDibuka: boolean;
  alasan: string;
  waktuMulai: Date | null;
  waktuSelesai: Date | null;
};

export type StatusJadwalSesi = Pick<
  StatusJendelaSesi,
  "bisaDibuka" | "alasan"
>;

function waktuJadwalJakarta(tanggal: string, jam: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)) {
    return null;
  }

  const tanggalValid = new Date(`${tanggal}T00:00:00.000Z`);
  if (
    Number.isNaN(tanggalValid.getTime()) ||
    tanggalValid.toISOString().slice(0, 10) !== tanggal
  ) {
    return null;
  }

  const waktu = new Date(`${tanggal}T${jam}:00+07:00`);
  return Number.isNaN(waktu.getTime()) ? null : waktu;
}

export function rentangJadwalJakarta(
  jadwal: JadwalSesi,
): { mulai: Date; selesai: Date } | null {
  const mulai = waktuJadwalJakarta(jadwal.tanggal, jadwal.jamMulai);
  const selesai = waktuJadwalJakarta(jadwal.tanggal, jadwal.jamSelesai);

  if (
    !mulai ||
    !selesai ||
    selesai.getTime() <= mulai.getTime() ||
    selesai.getTime() - mulai.getTime() >
      BATAS_JADWAL.durasiMaksimumMenit * 60_000
  ) {
    return null;
  }

  return { mulai, selesai };
}

function menitDalamHari(jam: string): number | null {
  const cocok = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(jam);
  if (!cocok) return null;
  return Number(cocok[1]) * 60 + Number(cocok[2]);
}

export function periksaBentrokJadwal(
  pertama: JadwalSesi,
  kedua: JadwalSesi,
): StatusBentrokJadwal {
  if (pertama.tanggal !== kedua.tanggal) return "tidak_bentrok";

  const mulaiPertama = menitDalamHari(pertama.jamMulai);
  const selesaiPertama = menitDalamHari(pertama.jamSelesai);
  const mulaiKedua = menitDalamHari(kedua.jamMulai);
  const selesaiKedua = menitDalamHari(kedua.jamSelesai);

  if (
    mulaiPertama === null ||
    selesaiPertama === null ||
    mulaiKedua === null ||
    selesaiKedua === null ||
    selesaiPertama <= mulaiPertama ||
    selesaiKedua <= mulaiKedua ||
    selesaiPertama - mulaiPertama > BATAS_JADWAL.durasiMaksimumMenit ||
    selesaiKedua - mulaiKedua > BATAS_JADWAL.durasiMaksimumMenit
  ) {
    return "jadwal_tidak_valid";
  }

  return mulaiPertama < selesaiKedua && mulaiKedua < selesaiPertama
    ? "bentrok"
    : "tidak_bentrok";
}

function keDate(nilai: NilaiWaktuSesi): Date | null {
  if (!nilai) return null;
  const date = nilai instanceof Date ? nilai : nilai.toDate();
  return Number.isNaN(date.getTime()) ? null : date;
}

function rentangWaktuSesi(
  sesi: InputJendelaSesi,
): { mulai: Date; selesai: Date } | null {
  if ("mulaiAt" in sesi || "selesaiAt" in sesi) {
    const mulai = keDate(sesi.mulaiAt);
    const selesai = keDate(sesi.selesaiAt);
    if (mulai && selesai && selesai.getTime() > mulai.getTime()) {
      return { mulai, selesai };
    }
  }

  if (
    typeof sesi.tanggal === "string" &&
    typeof sesi.jamMulai === "string" &&
    typeof sesi.jamSelesai === "string"
  ) {
    return rentangJadwalJakarta({
      tanggal: sesi.tanggal,
      jamMulai: sesi.jamMulai,
      jamSelesai: sesi.jamSelesai,
    });
  }

  return null;
}

export function statusJendelaSesi(
  sesi: InputJendelaSesi,
  now: Date = new Date(),
): StatusJendelaSesi {
  const rentang = rentangWaktuSesi(sesi);
  if ("terlewat" in sesi && sesi.terlewat === true) {
    return {
      bisaDibuka: false,
      alasan: "Sesi yang sudah terlewat tidak dapat dibuka lagi.",
      waktuMulai: rentang?.mulai ?? null,
      waktuSelesai: rentang?.selesai ?? null,
    };
  }

  if (!rentang) {
    return {
      bisaDibuka: false,
      alasan: "Jadwal sesi memiliki tanggal atau waktu yang tidak valid.",
      waktuMulai: null,
      waktuSelesai: null,
    };
  }
  if (Number.isNaN(now.getTime())) {
    return {
      bisaDibuka: false,
      alasan: "Waktu saat ini tidak valid.",
      waktuMulai: rentang.mulai,
      waktuSelesai: rentang.selesai,
    };
  }

  const { mulai, selesai } = rentang;
  const batasAwalBuka =
    mulai.getTime() - BATAS_JADWAL.toleransiBukaSebelumMulaiMenit * 60_000;
  if (now.getTime() < batasAwalBuka) {
    return {
      bisaDibuka: false,
      alasan: `Sesi hanya dapat dibuka mulai ${BATAS_JADWAL.toleransiBukaSebelumMulaiMenit} menit sebelum waktu mulai jadwal.`,
      waktuMulai: mulai,
      waktuSelesai: selesai,
    };
  }

  if (now.getTime() >= selesai.getTime()) {
    return {
      bisaDibuka: false,
      alasan: "Waktu sesi sesuai jadwal sudah berakhir.",
      waktuMulai: mulai,
      waktuSelesai: selesai,
    };
  }

  return {
    bisaDibuka: true,
    alasan: "",
    waktuMulai: mulai,
    waktuSelesai: selesai,
  };
}

export function statusJadwalSesi(
  sesi: InputJendelaSesi,
  now: Date = new Date(),
): StatusJadwalSesi {
  const { bisaDibuka, alasan } = statusJendelaSesi(sesi, now);
  return { bisaDibuka, alasan };
}
