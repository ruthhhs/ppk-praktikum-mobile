import { BATAS_JADWAL } from "../../data/validasi";

export type JadwalSesi = {
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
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

export function statusJendelaSesi(
  jadwal: JadwalSesi,
  now: Date = new Date(),
): StatusJendelaSesi {
  const rentang = rentangJadwalJakarta(jadwal);
  if (!rentang) {
    return {
      bisaDibuka: false,
      alasan: "Jadwal sesi memiliki tanggal atau waktu yang tidak valid.",
      waktuMulai: null,
      waktuSelesai: null,
    };
  }
  const { mulai, selesai } = rentang;

  if (now.getTime() < mulai.getTime()) {
    return {
      bisaDibuka: false,
      alasan: "Sesi belum masuk rentang waktu jadwal.",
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
