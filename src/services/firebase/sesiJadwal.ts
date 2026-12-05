import {
  getFirestore,
  query,
  where,
  writeBatch,
} from "@react-native-firebase/firestore";
import { rnAuth } from "./index";
import {
  firestoreRefs,
  readCollection,
  readDocument,
  serverTimestamp,
} from "./firestore";

// Asprak hanya berwenang mengubah status sesi. Rules membatasi perubahan
// jadwal Asprak pada tanggal, jam, dan lokasi.
// Simpan perubahan status sesi dan kode presensi secara atomik.

export class SesiLainSedangDibukaError extends Error {
  constructor() {
    super("Tutup sesi yang sedang dibuka sebelum membuka sesi lain.");
    this.name = "SesiLainSedangDibukaError";
  }
}

export class SesiDiLuarJadwalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SesiDiLuarJadwalError";
  }
}

export class SesiTidakDapatDitutupError extends Error {
  constructor() {
    super("Kunci sesi aktif Asprak tidak cocok dengan sesi yang akan ditutup.");
    this.name = "SesiTidakDapatDitutupError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function sinkronkanWaktuSesiSebelumBuka(sesiId: string): Promise<void> {
  const pengguna = rnAuth.currentUser;
  if (!pengguna) {
    throw new SesiDiLuarJadwalError(
      "Sesi login tidak ditemukan. Silakan masuk kembali.",
    );
  }

  const projectId = rnAuth.app.options.projectId;
  if (!projectId) {
    throw new Error("Konfigurasi project Firebase belum tersedia.");
  }

  const token = await pengguna.getIdToken();
  const response = await fetch(
    `https://asia-southeast2-${projectId}.cloudfunctions.net/sinkronkanWaktuSesiSebelumBuka`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({sesiId}),
    },
  );
  const isiRespons = await response.text();
  let hasil: unknown;
  try {
    hasil = JSON.parse(isiRespons);
  } catch {
    throw new Error(
      `Respons sinkronisasi waktu sesi tidak valid (HTTP ${response.status}).`,
    );
  }

  if (!isRecord(hasil)) {
    throw new Error("Format respons sinkronisasi waktu sesi tidak valid.");
  }

  if (!response.ok) {
    const pesan =
      typeof hasil.message === "string"
        ? hasil.message
        : `Sinkronisasi waktu sesi gagal (HTTP ${response.status}).`;
    throw new SesiDiLuarJadwalError(pesan);
  }

  if (hasil.success !== true) {
    throw new Error("Sinkronisasi waktu sesi tidak berhasil.");
  }
}

async function pastikanTidakAdaSesiLainDibuka(
  asprakUid: string,
  sesiId: string,
): Promise<void> {
  const kunciSesi = await readDocument(
    firestoreRefs.kunciSesiAsprak(asprakUid),
  );
  if (kunciSesi) {
    throw new SesiLainSedangDibukaError();
  }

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
}): Promise<void> {
  await sinkronkanWaktuSesiSebelumBuka(params.sesiId);
  await pastikanTidakAdaSesiLainDibuka(params.asprakUid, params.sesiId);

  const batch = writeBatch(getFirestore());

  batch.update(firestoreRefs.sesiDoc(params.sesiId), {
    status: "dibuka",
    openedAt: serverTimestamp(),
    dibukaPada: serverTimestamp(),
    catatan: params.catatan,
  });
  batch.set(firestoreRefs.kunciSesiAsprak(params.asprakUid), {
    sesiId: params.sesiId,
    dibukaPada: serverTimestamp(),
  });
  batch.set(firestoreRefs.kodePresensi(params.sesiId), {
    kode: params.kode,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function tutupSesi(params: {
  sesiId: string;
  asprakUid: string;
}): Promise<void> {
  const lockRef = firestoreRefs.kunciSesiAsprak(params.asprakUid);
  const lock = await readDocument(lockRef);
  if (lock && lock.sesiId !== params.sesiId) {
    throw new SesiTidakDapatDitutupError();
  }

  const batch = writeBatch(getFirestore());

  batch.update(firestoreRefs.sesiDoc(params.sesiId), {
    status: "ditutup",
    closedAt: serverTimestamp(),
  });
  if (lock?.sesiId === params.sesiId) {
    batch.delete(lockRef);
  }
  await batch.commit();
}
