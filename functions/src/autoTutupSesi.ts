import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { onSchedule } from "firebase-functions/v2/scheduler";

/** Menutup sesi lewat jadwal dan menandai sesi yang belum sempat dibuka. */
export const autoTutupSesi = onSchedule(
  {
    schedule: "every 1 minutes",
    timeZone: "Asia/Jakarta",
  },
  async () => {
    const db = getFirestore();
    const sekarang = Timestamp.now();

    const [sesiTerbuka, sesiBelumDibuka] = await Promise.all([
      db
        .collection("sesi")
        .where("status", "==", "dibuka")
        .where("selesaiAt", "<=", sekarang)
        .get(),
      db
        .collection("sesi")
        .where("status", "==", "belum_dibuka")
        .where("selesaiAt", "<=", sekarang)
        .get(),
    ]);

    const tutupSesiTerbuka = sesiTerbuka.docs.map(async (sesi) => {
      const sesiRef = sesi.ref;

      await db.runTransaction(async (transaction) => {
        const terbaru = await transaction.get(sesiRef);
        if (!terbaru.exists) return;

        const data = terbaru.data();
        if (!data) return;
        const selesaiAt = data.selesaiAt;
        if (
          data.status !== "dibuka" ||
          !(selesaiAt instanceof Timestamp) ||
          selesaiAt.toMillis() > sekarang.toMillis()
        ) {
          return;
        }

        const kunciAsprakQuery = db
          .collection("kunciSesiAsprak")
          .where("sesiId", "==", sesi.id);
        const kunciAsprakSnapshot = await transaction.get(kunciAsprakQuery);

        const kunciLabQuery = db
          .collection("kunciSesiLaboratorium")
          .where("sesiId", "==", sesi.id);
        const kunciLabSnapshot = await transaction.get(kunciLabQuery);

        transaction.update(sesiRef, {
          status: "ditutup",
          closedAt: FieldValue.serverTimestamp(),
        });

        kunciAsprakSnapshot.docs.forEach((kunci) =>
          transaction.delete(kunci.ref),
        );
        kunciLabSnapshot.docs.forEach((kunci) => transaction.delete(kunci.ref));
      });
    });

    const tandaiSesiTerlewat = sesiBelumDibuka.docs.map(async (sesi) => {
      await db.runTransaction(async (transaction) => {
        const terbaru = await transaction.get(sesi.ref);
        if (!terbaru.exists) return;

        const data = terbaru.data();
        if (!data) return;
        const selesaiAt = data.selesaiAt;
        if (
          data.status !== "belum_dibuka" ||
          data.terlewat === true ||
          !(selesaiAt instanceof Timestamp) ||
          selesaiAt.toMillis() > sekarang.toMillis()
        ) {
          return;
        }

        transaction.update(sesi.ref, {
          status: "ditutup",
          terlewat: true,
          closedAt: FieldValue.serverTimestamp(),
        });
      });
    });

    const hasil = await Promise.allSettled([
      ...tutupSesiTerbuka,
      ...tandaiSesiTerlewat,
    ]);
    const gagal = hasil.filter((item) => item.status === "rejected");

    if (gagal.length > 0) {
      logger.error("Sebagian sesi gagal diproses scheduler", {
        jumlahGagal: gagal.length,
        jumlahDibuka: sesiTerbuka.size,
        jumlahBelumDibuka: sesiBelumDibuka.size,
      });
      throw new Error(`${gagal.length} sesi gagal diproses.`);
    }

    logger.info("Scheduler sesi selesai", {
      ditutup: sesiTerbuka.size,
      terlewat: sesiBelumDibuka.size,
    });
  },
);
