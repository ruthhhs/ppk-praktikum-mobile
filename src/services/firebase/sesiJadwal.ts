import {
  query,
  runTransaction,
  where,
} from "@react-native-firebase/firestore";
import type { SesiDoc } from "@/data/firestoreType";
import { rnAuth, rnDb } from "./index";
import {
  firestoreRefs,
  readCollection,
  serverTimestamp,
} from "./firestore";
import { statusJendelaSesi } from "../validasi/sesi";

export type KodeValidasiSesi =
  | "BELUM_LOGIN"
  | "KODE_TIDAK_VALID"
  | "SESI_TIDAK_AKTIF"
  | "SESI_TERLEWAT"
  | "STATUS_SESI_TIDAK_VALID"
  | "KELAS_TIDAK_AKTIF"
  | "WAKTU_SESI_TIDAK_VALID"
  | "DI_LUAR_JENDELA_WAKTU"
  | "SESI_LAIN_DIBUKA"
  | "KUNCI_SESI_TIDAK_COCOK";

export class SesiLainSedangDibukaError extends Error {
  public readonly kode = "SESI_LAIN_DIBUKA" as const;
  public readonly pesan: string;

  constructor() {
    const pesan = "Tutup sesi yang sedang dibuka sebelum membuka sesi lain.";
    super(pesan);
    this.name = "SesiLainSedangDibukaError";
    this.pesan = pesan;
  }
}

export class SesiDiLuarJadwalError extends Error {
  public readonly kode: KodeValidasiSesi;
  public readonly pesan: string;

  constructor(message: string, kode: KodeValidasiSesi = "DI_LUAR_JENDELA_WAKTU") {
    super(message);
    this.name = "SesiDiLuarJadwalError";
    this.kode = kode;
    this.pesan = message;
  }
}

export class SesiTidakDapatDitutupError extends Error {
  public readonly kode = "KUNCI_SESI_TIDAK_COCOK" as const;
  public readonly pesan: string;

  constructor() {
    const pesan =
      "Kunci sesi aktif Asprak tidak cocok dengan sesi yang akan ditutup.";
    super(pesan);
    this.name = "SesiTidakDapatDitutupError";
    this.pesan = pesan;
  }
}

export async function validasiDanSinkronkanWaktuSesiDiServer(
  sesiId: string,
): Promise<void> {
  const pengguna = rnAuth.currentUser;
  if (!pengguna) {
    throw new Error("Sesi login tidak ditemukan. Silakan masuk kembali.");
  }

  const projectId = rnDb.app.options.projectId;
  if (!projectId) {
    throw new Error("Project Firebase belum dikonfigurasi.");
  }

  const token = await pengguna.getIdToken();
  const response = await fetch(
    `https://asia-southeast2-${projectId}.cloudfunctions.net/sinkronkanWaktuSesiSebelumBuka`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ sesiId }),
    },
  );

  const isiRespons = await response.text();
  let hasil: unknown;
  try {
    hasil = JSON.parse(isiRespons);
  } catch {
    const tipeKonten = response.headers.get("content-type") ?? "tidak diketahui";
    throw new Error(
      `Endpoint sinkronisasi waktu mengembalikan respons non-JSON (HTTP ${response.status}, ${tipeKonten}). Pastikan Cloud Function sinkronkanWaktuSesiSebelumBuka sudah di-deploy di asia-southeast2.`,
    );
  }

  if (!response.ok) {
    const pesan =
      typeof hasil === "object" &&
      hasil !== null &&
      "message" in hasil &&
      typeof hasil.message === "string"
        ? hasil.message
        : `Sinkronisasi waktu sesi gagal (${response.status}).`;

    if (
      response.status === 400 ||
      response.status === 401 ||
      response.status === 403 ||
      response.status === 409
    ) {
      throw new SesiDiLuarJadwalError(
        pesan,
        response.status === 409 ? "DI_LUAR_JENDELA_WAKTU" : "WAKTU_SESI_TIDAK_VALID",
      );
    }

    throw new Error(pesan);
  }

  if (
    typeof hasil !== "object" ||
    hasil === null ||
    !("success" in hasil) ||
    hasil.success !== true
  ) {
    throw new Error("Sinkronisasi waktu sesi tidak berhasil.");
  }
}

async function pastikanTidakAdaSesiLainDibuka(
  asprakUid: string,
  sesiId: string,
): Promise<void> {
  const kelasAsprak = await readCollection(
    query(
      firestoreRefs.kelas(),
      where("asistenUids", "array-contains", asprakUid),
    ),
  );
  const sesiPerKelas = await Promise.all(
    kelasAsprak.map((kelas) =>
      readCollection(
        query(
          firestoreRefs.sesi(),
          where("kelasId", "==", kelas.id),
          where("status", "==", "dibuka"),
        ),
      ),
    ),
  );

  if (sesiPerKelas.flat().some((sesi) => sesi.id !== sesiId)) {
    throw new SesiLainSedangDibukaError();
  }
}

export async function bukaSesiDenganKode(params: {
  sesiId: string;
  asprakUid: string;
  kode: string;
  catatan: string;
  gunakanValidasiWaktuFirestore?: boolean;
}): Promise<void> {
  const asprakUid = rnAuth.currentUser?.uid;
  if (!asprakUid) {
    throw new SesiDiLuarJadwalError(
      "Sesi login tidak ditemukan. Silakan masuk kembali.",
      "BELUM_LOGIN",
    );
  }
  if (params.asprakUid !== asprakUid) {
    throw new Error("Identitas Asprak tidak sesuai dengan akun yang login.");
  }
  if (!/^\d{4}$/.test(params.kode)) {
    throw new SesiDiLuarJadwalError(
      "Kode presensi harus tepat 4 digit.",
      "KODE_TIDAK_VALID",
    );
  }

  await pastikanTidakAdaSesiLainDibuka(asprakUid, params.sesiId);

  try {
    await runTransaction(rnDb, async (transaction) => {
      const sesiRef = firestoreRefs.sesiDoc(params.sesiId);
      const lockAsprakRef = firestoreRefs.kunciSesiAsprak(asprakUid);

      const [sesiSnap, lockAsprakSnap] = await Promise.all([
        transaction.get(sesiRef),
        transaction.get(lockAsprakRef),
      ]);

      if (!sesiSnap.exists()) {
        throw new Error("Data sesi tidak ditemukan.");
      }

      const sesi = sesiSnap.data() as SesiDoc & {
        aktif?: boolean;
        tanggal?: string;
        jamMulai?: string;
        jamSelesai?: string;
      };

      if (sesi.aktif === false) {
        throw new SesiDiLuarJadwalError(
          "Sesi ini sudah tidak aktif.",
          "SESI_TIDAK_AKTIF",
        );
      }
      if (sesi.terlewat === true) {
        throw new SesiDiLuarJadwalError(
          "Sesi yang sudah terlewat tidak dapat dibuka lagi.",
          "SESI_TERLEWAT",
        );
      }
      if (sesi.status !== "belum_dibuka") {
        throw new SesiDiLuarJadwalError(
          "Hanya sesi yang belum dibuka yang dapat dimulai.",
          "STATUS_SESI_TIDAK_VALID",
        );
      }
      if (lockAsprakSnap.exists()) {
        throw new SesiLainSedangDibukaError();
      }

      const kelasSnap = await transaction.get(firestoreRefs.kelasDoc(sesi.kelasId));
      if (!kelasSnap.exists()) {
        throw new Error("Kelas sesi tidak ditemukan.");
      }

      const kelas = kelasSnap.data();
      if (
        !kelas ||
        !Array.isArray(kelas.asistenUids) ||
        !kelas.asistenUids.includes(asprakUid)
      ) {
        throw new Error("Anda tidak memiliki akses untuk membuka sesi ini.");
      }
      if (kelas.aktif !== true) {
        throw new SesiDiLuarJadwalError(
          "Kelas sesi sudah tidak aktif.",
          "KELAS_TIDAK_AKTIF",
        );
      }

      const laboratoriumId = kelas.labId?.trim();
      if (!laboratoriumId) {
        throw new Error("Kelas sesi ini belum memiliki laboratorium.");
      }

      if (!sesi.mulaiAt || !sesi.selesaiAt) {
        throw new SesiDiLuarJadwalError(
          "Jadwal sesi belum memiliki waktu mulai dan selesai yang valid. Minta Aslab memperbarui jadwal.",
          "WAKTU_SESI_TIDAK_VALID",
        );
      }

      if (!params.gunakanValidasiWaktuFirestore) {
        const jendela = statusJendelaSesi(
          {
            mulaiAt: sesi.mulaiAt,
            selesaiAt: sesi.selesaiAt,
            terlewat: sesi.terlewat,
            tanggal: sesi.tanggal,
            jamMulai: sesi.jamMulai,
            jamSelesai: sesi.jamSelesai,
          },
          new Date(),
        );
        if (!jendela.bisaDibuka) {
          throw new SesiDiLuarJadwalError(
            jendela.alasan,
            "DI_LUAR_JENDELA_WAKTU",
          );
        }
      }

      transaction.update(sesiRef, {
        status: "dibuka",
        openedAt: serverTimestamp(),
        dibukaPada: serverTimestamp(),
        catatan: params.catatan,
      });
      transaction.set(lockAsprakRef, {
        sesiId: params.sesiId,
        dibukaPada: serverTimestamp(),
      });
      transaction.set(firestoreRefs.kunciSesiLaboratorium(laboratoriumId), {
        sesiId: params.sesiId,
        dibukaPada: serverTimestamp(),
      });
      transaction.set(firestoreRefs.kodePresensi(params.sesiId), {
        kode: params.kode,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code.includes("permission-denied")) {
      throw new SesiDiLuarJadwalError(
        "Sesi ditolak oleh aturan server. Pastikan tidak ada sesi lain yang sedang dibuka di lab yang sama, praktikum aktif, dan waktu saat ini masih dalam jendela sesi.",
        "DI_LUAR_JENDELA_WAKTU",
      );
    }
    throw error;
  }
}

export async function tutupSesi(params: {
  sesiId: string;
  asprakUid: string;
}): Promise<void> {
  const asprakUid = rnAuth.currentUser?.uid;
  if (!asprakUid) {
    throw new Error("Asprak harus login untuk menutup sesi.");
  }
  if (params.asprakUid !== asprakUid) {
    throw new SesiTidakDapatDitutupError();
  }

  await runTransaction(rnDb, async (transaction) => {
    const sesiRef = firestoreRefs.sesiDoc(params.sesiId);
    const lockAsprakRef = firestoreRefs.kunciSesiAsprak(asprakUid);

    const [sesiSnap, lockSnap] = await Promise.all([
      transaction.get(sesiRef),
      transaction.get(lockAsprakRef),
    ]);

    if (!sesiSnap.exists()) {
      throw new Error("Data sesi tidak ditemukan.");
    }

    const sesi = sesiSnap.data() as SesiDoc & { aktif?: boolean };
    if (sesi.status !== "dibuka" || sesi.aktif === false) {
      throw new Error("Hanya sesi yang dibuka yang dapat ditutup.");
    }
    if (lockSnap.exists() && lockSnap.data()?.sesiId !== params.sesiId) {
      throw new SesiTidakDapatDitutupError();
    }

    const kelasSnap = await transaction.get(firestoreRefs.kelasDoc(sesi.kelasId));
    const laboratoriumId = kelasSnap.data()?.labId?.trim();

    transaction.update(sesiRef, {
      status: "ditutup",
      closedAt: serverTimestamp(),
    });
    if (lockSnap.exists() && lockSnap.data()?.sesiId === params.sesiId) {
      transaction.delete(lockAsprakRef);
    }
    if (laboratoriumId) {
      transaction.delete(firestoreRefs.kunciSesiLaboratorium(laboratoriumId));
    }
  });
}