import {Timestamp, getFirestore} from "firebase-admin/firestore";
import {logger} from "firebase-functions";
import {onDocumentWritten} from "firebase-functions/v2/firestore";
import {samaWaktu, waktuJakarta} from "./jadwalWaktu.js";

type JadwalWaktu = {
  tanggal?: unknown;
  jamMulai?: unknown;
  jamSelesai?: unknown;
  mulaiAt?: unknown;
  selesaiAt?: unknown;
};

export const sinkronkanWaktuSesiJadwal = onDocumentWritten(
  "jadwal/{jadwalId}",
  async (event) => {
    const snapshot = event.data?.after;
    const jadwal = snapshot?.data() as JadwalWaktu | undefined;
    if (!snapshot?.exists || !jadwal) return;

    const mulai = waktuJakarta(jadwal.tanggal, jadwal.jamMulai);
    const selesai = waktuJakarta(jadwal.tanggal, jadwal.jamSelesai);
    if (!mulai || !selesai || selesai.getTime() <= mulai.getTime()) {
      logger.error("Jadwal memiliki tanggal atau waktu yang tidak valid.", {
        jadwalId: event.params.jadwalId,
      });
      throw new Error("Tanggal atau rentang jam jadwal tidak valid.");
    }

    const mulaiAt = Timestamp.fromDate(mulai);
    const selesaiAt = Timestamp.fromDate(selesai);
    if (
      !samaWaktu(jadwal.mulaiAt, mulaiAt) ||
      !samaWaktu(jadwal.selesaiAt, selesaiAt)
    ) {
      await snapshot.ref.update({mulaiAt, selesaiAt});
    }

    const db = getFirestore();
    const sesiSnapshot = await db
      .collection("sesi")
      .where("jadwalId", "==", event.params.jadwalId)
      .get();

    for (let offset = 0; offset < sesiSnapshot.docs.length; offset += 450) {
      const batch = db.batch();
      let jumlahPerubahan = 0;

      for (const sesi of sesiSnapshot.docs.slice(offset, offset + 450)) {
        if (
          samaWaktu(sesi.get("mulaiAt"), mulaiAt) &&
          samaWaktu(sesi.get("selesaiAt"), selesaiAt)
        ) {
          continue;
        }

        batch.update(sesi.ref, {mulaiAt, selesaiAt});
        jumlahPerubahan += 1;
      }

      if (jumlahPerubahan > 0) await batch.commit();
    }
  },
);
