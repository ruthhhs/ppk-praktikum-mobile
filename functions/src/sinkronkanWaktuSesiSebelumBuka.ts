import {getAuth} from "firebase-admin/auth";
import {Timestamp, getFirestore} from "firebase-admin/firestore";
import {logger} from "firebase-functions";
import {onRequest} from "firebase-functions/v2/https";
import {samaWaktu, waktuJakarta} from "./jadwalWaktu.js";

/** Represents a validation or authorization failure for session sync. */
class PermintaanSinkronisasiError extends Error {
  /**
   * @param {number} status HTTP status to return.
   * @param {string} message User-facing failure reason.
   */
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Narrows JSON input to a non-null object.
 * @param {unknown} value Value to check.
 * @return {boolean} Whether the value is a non-null object.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export const sinkronkanWaktuSesiSebelumBuka = onRequest(
  {region: "asia-southeast2"},
  async (request, response) => {
    if (request.method !== "POST") {
      response.status(405).json({
        message: "Metode permintaan tidak didukung.",
      });
      return;
    }

    const authorization = request.get("authorization");
    let token = "";
    if (authorization?.startsWith("Bearer ")) {
      token = authorization.slice("Bearer ".length);
    }
    if (!token) {
      response.status(401).json({
        message: "Sesi login tidak ditemukan. Silakan masuk kembali.",
      });
      return;
    }

    let uid: string;
    try {
      uid = (await getAuth().verifyIdToken(token)).uid;
    } catch (error) {
      logger.warn("Token sinkronisasi waktu sesi tidak valid.", {error});
      response.status(401).json({
        message: "Sesi login tidak valid. Silakan masuk kembali.",
      });
      return;
    }

    const body: unknown = request.body;
    const sesiId = isRecord(body) ? body.sesiId : undefined;
    if (typeof sesiId !== "string" || sesiId.length === 0) {
      response.status(400).json({
        message: "ID sesi tidak valid.",
      });
      return;
    }

    try {
      const db = getFirestore();
      const sesiRef = db.collection("sesi").doc(sesiId);

      await db.runTransaction(async (transaction) => {
        const sesiSnapshot = await transaction.get(sesiRef);
        if (!sesiSnapshot.exists) {
          throw new PermintaanSinkronisasiError(404, "Sesi tidak ditemukan.");
        }

        const sesi = sesiSnapshot.data();
        const jadwalId = sesi?.jadwalId;
        const kelasId = sesi?.kelasId;
        if (typeof jadwalId !== "string" || typeof kelasId !== "string") {
          throw new PermintaanSinkronisasiError(
            409,
            "Sesi tidak terhubung ke jadwal dan kelas yang valid.",
          );
        }
        if (
          sesi?.status !== "belum_dibuka" ||
          sesi?.aktif === false ||
          sesi?.terlewat === true
        ) {
          throw new PermintaanSinkronisasiError(
            409,
            "Sesi ini tidak dapat dibuka.",
          );
        }

        const jadwalRef = db.collection("jadwal").doc(jadwalId);
        const kelasRef = db.collection("kelas").doc(kelasId);
        const penggunaRef = db.collection("users").doc(uid);
        const [jadwalSnapshot, kelasSnapshot, penggunaSnapshot] =
          await Promise.all([
            transaction.get(jadwalRef),
            transaction.get(kelasRef),
            transaction.get(penggunaRef),
          ]);

        if (!jadwalSnapshot.exists || !kelasSnapshot.exists) {
          throw new PermintaanSinkronisasiError(
            409,
            "Jadwal atau kelas sesi tidak ditemukan.",
          );
        }

        const jadwal = jadwalSnapshot.data();
        const kelas = kelasSnapshot.data();
        if (
          !penggunaSnapshot.exists ||
          !["asprak", "asisten"].includes(
            String(penggunaSnapshot.get("role")),
          ) ||
          !Array.isArray(kelas?.asistenUids) ||
          !kelas.asistenUids.includes(uid)
        ) {
          throw new PermintaanSinkronisasiError(
            403,
            "Anda tidak memiliki akses untuk membuka sesi ini.",
          );
        }

        const praktikumId = kelas?.praktikumId;
        if (
          kelas?.aktif !== true ||
          typeof praktikumId !== "string" ||
          jadwal?.aktif !== true ||
          jadwal?.kelasId !== kelasId
        ) {
          throw new PermintaanSinkronisasiError(
            409,
            "Jadwal atau kelas sesi sudah tidak aktif.",
          );
        }

        const praktikumRef = db.collection("praktikum").doc(praktikumId);
        const praktikumSnapshot = await transaction.get(praktikumRef);
        if (
          !praktikumSnapshot.exists ||
          praktikumSnapshot.get("aktif") !== true
        ) {
          throw new PermintaanSinkronisasiError(
            409,
            "Praktikum sesi sudah tidak aktif.",
          );
        }

        const mulai = waktuJakarta(jadwal?.tanggal, jadwal?.jamMulai);
        const selesai = waktuJakarta(jadwal?.tanggal, jadwal?.jamSelesai);
        if (!mulai || !selesai || selesai.getTime() <= mulai.getTime()) {
          throw new PermintaanSinkronisasiError(
            409,
            "Tanggal atau rentang waktu jadwal tidak valid.",
          );
        }

        const mulaiAt = Timestamp.fromDate(mulai);
        const selesaiAt = Timestamp.fromDate(selesai);
        const batasAwalBuka = mulaiAt.toMillis() - 15 * 60_000;
        const sekarang = Timestamp.now().toMillis();
        if (
          sekarang < batasAwalBuka ||
          sekarang >= selesaiAt.toMillis()
        ) {
          throw new PermintaanSinkronisasiError(
            409,
            "Sesi hanya dapat dibuka mulai 15 menit sebelum jadwal " +
              "hingga waktu sesi berakhir.",
          );
        }

        if (
          !samaWaktu(jadwal?.mulaiAt, mulaiAt) ||
          !samaWaktu(jadwal?.selesaiAt, selesaiAt)
        ) {
          transaction.update(jadwalRef, {mulaiAt, selesaiAt});
        }

        if (
          !samaWaktu(sesi?.mulaiAt, mulaiAt) ||
          !samaWaktu(sesi?.selesaiAt, selesaiAt)
        ) {
          transaction.update(sesiRef, {mulaiAt, selesaiAt});
        }
      });

      response.status(200).json({success: true});
    } catch (error) {
      if (error instanceof PermintaanSinkronisasiError) {
        response.status(error.status).json({message: error.message});
        return;
      }

      logger.error("Gagal menyinkronkan waktu sesi sebelum dibuka.", {
        sesiId,
        uid,
        error,
      });
      response.status(500).json({
        message: "Gagal menyinkronkan waktu sesi. Coba lagi.",
      });
    }
  },
);
