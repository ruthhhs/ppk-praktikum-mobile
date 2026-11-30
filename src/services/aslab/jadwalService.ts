import {
  query,
  where,
  updateDoc,
} from "@react-native-firebase/firestore";

import type {
  JadwalDoc,
  SesiDoc,
} from "../../data/firestoreType";

import {
  firestoreRefs,
  listenCollection,
  updateDocument,
  type WithId,
  type FirestoreListenerError,
  buatJadwalDanSesiMassalAtomik,
} from "../firebase/firestore";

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
 * Mengubah YYYY-MM-DD menjadi Date lokal.
 * Tidak menggunakan new Date("YYYY-MM-DD") agar tidak terkena
 * pergeseran tanggal akibat timezone.
 */
function parseTanggal(tanggal: string): Date {
  const [tahun, bulan, hari] = tanggal.split("-").map(Number);

  if (!tahun || !bulan || !hari) {
    throw new Error("Format tanggal harus YYYY-MM-DD.");
  }

  const date = new Date(tahun, bulan - 1, hari);

  if (
    date.getFullYear() !== tahun ||
    date.getMonth() !== bulan - 1 ||
    date.getDate() !== hari
  ) {
    throw new Error("Tanggal tidak valid.");
  }

  return date;
}

function formatTanggal(date: Date): string {
  const tahun = date.getFullYear();
  const bulan = String(date.getMonth() + 1).padStart(2, "0");
  const hari = String(date.getDate()).padStart(2, "0");

  return `${tahun}-${bulan}-${hari}`;
}

function validasiJam(jamMulai: string, jamSelesai: string) {
  const polaJam = /^([01]\d|2[0-3]):[0-5]\d$/;

  if (!polaJam.test(jamMulai) || !polaJam.test(jamSelesai)) {
    throw new Error("Format jam harus HH:mm.");
  }

  if (jamSelesai <= jamMulai) {
    throw new Error("Jam selesai harus setelah jam mulai.");
  }
}

/**
 * Membuat tanggal pertemuan hanya pada hari Senin–Jumat.
 * Sabtu dan Minggu dilewati.
 */
function generateTanggalPertemuan(
  tanggalMulai: string,
  jumlahPertemuan: number
): string[] {
  if (!Number.isInteger(jumlahPertemuan) || jumlahPertemuan < 1) {
    throw new Error("Jumlah pertemuan minimal 1.");
  }

  const tanggal = parseTanggal(tanggalMulai);
  const hasil: string[] = [];

  while (hasil.length < jumlahPertemuan) {
    const hari = tanggal.getDay();

    // 0 = Minggu, 6 = Sabtu
    if (hari !== 0 && hari !== 6) {
      hasil.push(formatTanggal(tanggal));
    }

    tanggal.setDate(tanggal.getDate() + 1);
  }

  return hasil;
}

/**
 * Memantau jadwal berdasarkan kelas.
 */
export function pantauJadwalKelas(
  kelasId: string,
  onData: (data: WithId<JadwalDoc>[]) => void,
  onError?: FirestoreListenerError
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

  validasiJam(jamMulai, jamSelesai);

  const daftarTanggal = generateTanggalPertemuan(
    tanggalMulai,
    jumlahPertemuan
  );

  const items = daftarTanggal.map((tanggal, index) => ({
    jadwal: {
      kelasId,
      pertemuanKe: index + 1,
      tanggal,
      jamMulai,
      jamSelesai,
      lokasi: lokasi.trim(),
      aktif: true,
    } satisfies JadwalDoc,

    sesi: {
      kelasId,
      status: "belum_dibuka",
      catatan: "",
      openedAt: null,
      closedAt: null,
    } satisfies Omit<SesiDoc, "jadwalId">,
  }));

  return buatJadwalDanSesiMassalAtomik(items);
}

/**
 * Mengubah satu jadwal saja.
 * Dokumen sesi dan jadwal pertemuan lainnya tidak diubah.
 */
export async function ubahJadwal(
  jadwalId: string,
  input: InputUbahJadwal
) {
  if (!input.lokasi.trim()) {
    throw new Error("Lokasi wajib diisi.");
  }

  validasiJam(input.jamMulai, input.jamSelesai);
  parseTanggal(input.tanggal);

  await updateDocument(firestoreRefs.jadwalDoc(jadwalId), {
    tanggal: input.tanggal,
    jamMulai: input.jamMulai,
    jamSelesai: input.jamSelesai,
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
