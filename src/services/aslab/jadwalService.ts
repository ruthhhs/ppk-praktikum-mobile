import {
  Timestamp,
  query,
  where,
  updateDoc,
} from "@react-native-firebase/firestore";

import type {
  JadwalDoc,
  SesiDoc,
} from "../../data/firestoreType";
import { BATAS_JADWAL } from "../../data/validasi";

import {
  firestoreRefs,
  listenCollection,
  readCollection,
  readDocument,
  updateDocument,
  type WithId,
  type FirestoreListenerError,
  buatJadwalDanSesiMassalAtomik,
} from "../firebase/firestore";
import {
  type KelasUntukValidasiJadwal,
  type JadwalUntukValidasi,
  validasiJadwal,
  validasiJumlahPertemuan,
  validasiRentangJadwal,
} from "../validasi/jadwal";
import { rentangJadwalJakarta } from "../validasi/sesi";

export type InputGenerateJadwal = {
  kelasId: string;
  tanggalMulai: string; // YYYY-MM-DD
  jumlahPertemuan: number;
  jamMulai: string; // HH:mm
  jamSelesai: string; // HH:mm
  lokasi: string;
};

export type InputUbahJadwal = {
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
};

/**
 * Parse tanggal kalender tanpa bergantung pada timezone perangkat.
 */
function parseTanggal(tanggal: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    throw new Error("Format tanggal harus YYYY-MM-DD.");
  }

  const [tahun, bulan, hari] = tanggal.split("-").map(Number);
  const date = new Date(Date.UTC(tahun, bulan - 1, hari));

  if (
    date.getUTCFullYear() !== tahun ||
    date.getUTCMonth() !== bulan - 1 ||
    date.getUTCDate() !== hari
  ) {
    throw new Error("Tanggal tidak valid.");
  }

  return date;
}

function formatTanggal(date: Date): string {
  const tahun = date.getUTCFullYear();
  const bulan = String(date.getUTCMonth() + 1).padStart(2, "0");
  const hari = String(date.getUTCDate()).padStart(2, "0");

  return `${tahun}-${bulan}-${hari}`;
}

function buatTimestampJadwal(
  tanggal: string,
  jamMulai: string,
  jamSelesai: string,
) {
  const rentang = rentangJadwalJakarta({ tanggal, jamMulai, jamSelesai });
  if (!rentang) {
    throw new Error("Tanggal atau rentang jam jadwal tidak valid.");
  }

  return {
    mulaiAt: Timestamp.fromDate(rentang.mulai),
    selesaiAt: Timestamp.fromDate(rentang.selesai),
  };
}

async function ambilKonteksValidasi(kelasId: string): Promise<{
  kelas: KelasUntukValidasiJadwal;
  kelasTerkait: KelasUntukValidasiJadwal[];
  jadwalAktif: JadwalUntukValidasi[];
}> {
  const kelasTarget = await readDocument(firestoreRefs.kelasDoc(kelasId));
  if (!kelasTarget) {
    throw new Error("Kelas tidak ditemukan.");
  }
  if (!kelasTarget.aktif) {
    throw new Error("Jadwal tidak dapat dibuat untuk kelas nonaktif.");
  }
  const praktikumTarget = await readDocument(
    firestoreRefs.praktikumDoc(kelasTarget.praktikumId),
  );
  if (!praktikumTarget?.aktif) {
    throw new Error("Jadwal tidak dapat dibuat untuk praktikum nonaktif.");
  }

  const kelasPraktikum = await readCollection(
    query(
      firestoreRefs.kelas(),
      where("praktikumId", "==", kelasTarget.praktikumId),
    ),
  );
  const semuaKelas = kelasPraktikum.some((item) => item.id === kelasId)
    ? kelasPraktikum
    : [...kelasPraktikum, { ...kelasTarget, id: kelasId }];

  const dataKelas = await Promise.all(
    semuaKelas.map(async (item) => {
      const [peserta, jadwal] = await Promise.all([
        readCollection(firestoreRefs.peserta(item.id)),
        readCollection(
          query(firestoreRefs.jadwal(), where("kelasId", "==", item.id)),
        ),
      ]);

      return {
        kelas: {
          id: item.id,
          praktikumId: item.praktikumId,
          labId: item.labId,
          asistenUids: item.asistenUids,
          praktikanUidsAktif: peserta
            .filter((anggota) => anggota.aktif)
            .map((anggota) => anggota.uid),
          aktif: item.aktif,
        } satisfies KelasUntukValidasiJadwal,
        jadwal,
      };
    }),
  );
  const kelasUntukValidasi = dataKelas.map((item) => item.kelas);
  const kelas = kelasUntukValidasi.find((item) => item.id === kelasId);
  if (!kelas) {
    throw new Error("Data kelas tidak tersedia untuk pemeriksaan jadwal.");
  }

  return {
    kelas,
    kelasTerkait: kelasUntukValidasi,
    jadwalAktif: dataKelas.flatMap((item) => item.jadwal),
  };
}

/**
 * Membuat tanggal pertemuan hanya pada hari Senin–Jumat.
 * Sabtu dan Minggu dilewati.
 */
function generateTanggalPertemuan(
  tanggalMulai: string,
  jumlahPertemuan: number
): string[] {
  const tanggal = parseTanggal(tanggalMulai);
  const hasil: string[] = [];

  while (hasil.length < jumlahPertemuan) {
    const hari = tanggal.getUTCDay();

    // 0 = Minggu, 6 = Sabtu
    if (hari !== 0 && hari !== 6) {
      hasil.push(formatTanggal(tanggal));
    }

    tanggal.setUTCDate(tanggal.getUTCDate() + 1);
  }

  return hasil;
}

/**
 * Memantau jadwal berdasarkan kelas.
 */
export function pantauJadwalKelas(
  kelasId: string,
  onData: (data: WithId<JadwalDoc>[]) => void,
  onError: FirestoreListenerError
) {
  const jadwalQuery = query(
    firestoreRefs.jadwal(),
    where("kelasId", "==", kelasId)
  );

  return listenCollection(jadwalQuery, (data) => {
    const hasil = data.sort((a, b) => {
      if (a.tanggal !== b.tanggal) {
        return a.tanggal.localeCompare(b.tanggal);
      }

      return a.pertemuanKe - b.pertemuanKe;
    });

    onData(hasil);
  }, onError);
}

/**
 * Generate jadwal dan sesi sekaligus.
 * Setiap jadwal mendapatkan satu dokumen sesi.
 */
export async function generateJadwalOtomatis(
  input: InputGenerateJadwal
) {
  const {
    kelasId,
    tanggalMulai,
    jumlahPertemuan,
    jamMulai,
    jamSelesai,
    lokasi,
  } = input;

  if (!kelasId.trim()) {
    throw new Error("Kelas tidak ditemukan.");
  }

  if (!lokasi.trim()) {
    throw new Error("Lokasi wajib diisi.");
  }

  validasiJumlahPertemuan(jumlahPertemuan);
  validasiRentangJadwal({
    tanggal: tanggalMulai,
    jamMulai,
    jamSelesai,
    sekarang: new Date(),
  });

  const daftarTanggal = generateTanggalPertemuan(
    tanggalMulai,
    jumlahPertemuan
  );
  const konteks = await ambilKonteksValidasi(kelasId);
  const pertemuanTerakhir = konteks.jadwalAktif
    .filter((jadwal) => jadwal.kelasId === kelasId && jadwal.aktif)
    .reduce(
      (terakhir, jadwal) => Math.max(terakhir, jadwal.pertemuanKe),
      0,
    );
  if (
    pertemuanTerakhir + jumlahPertemuan >
    BATAS_JADWAL.jumlahPertemuanMaksimum
  ) {
    throw new Error(
      `Nomor pertemuan tidak boleh melebihi ${BATAS_JADWAL.jumlahPertemuanMaksimum}.`,
    );
  }
  const sekarang = new Date();

  const items = daftarTanggal.map((tanggal, index) => {
    const jadwal = {
      kelasId,
      pertemuanKe: pertemuanTerakhir + index + 1,
      tanggal,
      jamMulai,
      jamSelesai,
      ...buatTimestampJadwal(tanggal, jamMulai, jamSelesai),
      lokasi: lokasi.trim(),
      aktif: true,
    } satisfies JadwalDoc;

    validasiJadwal({
      jadwal,
      kelas: konteks.kelas,
      jadwalAktif: konteks.jadwalAktif,
      kelasTerkait: konteks.kelasTerkait,
      sekarang,
    });

    return {
      jadwal,
      sesi: {
        kelasId,
        status: "belum_dibuka",
        catatan: "",
        openedAt: null,
        closedAt: null,
        ...buatTimestampJadwal(tanggal, jamMulai, jamSelesai),
      } satisfies Omit<SesiDoc, "jadwalId">,
    };
  });

  return buatJadwalDanSesiMassalAtomik(items);
}

/**
 * Mengubah jadwal setelah memeriksa bentrok dan menyimpan waktu server.
 */
export async function ubahJadwal(
  jadwalId: string,
  input: InputUbahJadwal
) {
  if (!input.lokasi.trim()) {
    throw new Error("Lokasi wajib diisi.");
  }

  const jadwalSaatIni = await readDocument(firestoreRefs.jadwalDoc(jadwalId));
  if (!jadwalSaatIni) {
    throw new Error("Jadwal tidak ditemukan.");
  }
  const mulaiSaatIni = jadwalSaatIni.mulaiAt?.toDate();
  if (!mulaiSaatIni) {
    throw new Error(
      "Waktu jadwal belum tersinkron. Muat ulang atau hubungi Aslab.",
    );
  }
  if (mulaiSaatIni.getTime() <= Date.now()) {
    throw new Error("Jadwal yang sudah dimulai tidak dapat diubah.");
  }

  const konteks = await ambilKonteksValidasi(jadwalSaatIni.kelasId);
  validasiJadwal({
    jadwal: {
      id: jadwalId,
      kelasId: jadwalSaatIni.kelasId,
      pertemuanKe: jadwalSaatIni.pertemuanKe,
      tanggal: input.tanggal,
      jamMulai: input.jamMulai,
      jamSelesai: input.jamSelesai,
    },
    kelas: konteks.kelas,
    jadwalAktif: konteks.jadwalAktif,
    kelasTerkait: konteks.kelasTerkait,
    sekarang: new Date(),
  });

  await updateDocument(firestoreRefs.jadwalDoc(jadwalId), {
    tanggal: input.tanggal,
    jamMulai: input.jamMulai,
    jamSelesai: input.jamSelesai,
    ...buatTimestampJadwal(input.tanggal, input.jamMulai, input.jamSelesai),
    lokasi: input.lokasi.trim(),
  });
}

/**
 * Menonaktifkan jadwal tanpa menghapus riwayat sesi.
 * Dipilih agar data presensi dan riwayat sesi tetap aman.
 */
export async function nonaktifkanJadwal(jadwalId: string) {
  await updateDoc(firestoreRefs.jadwalDoc(jadwalId), {
    aktif: false,
  });
}
