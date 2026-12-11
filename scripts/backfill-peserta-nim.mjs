import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const projectId =
  process.env.FIREBASE_PROJECT_ID ?? process.env.GOOGLE_CLOUD_PROJECT;
const apply = process.argv.includes("--apply");

if (projectId !== "sip-sprint-2-kelompok-6") {
  throw new Error("Project ID tidak cocok dengan proyek Firebase SIP.");
}

if (apply && process.env.CONFIRM_FIRESTORE_MIGRATION !== "YES") {
  throw new Error(
    "Untuk menulis perubahan, set CONFIRM_FIRESTORE_MIGRATION=YES.",
  );
}

const app = initializeApp({
  credential: applicationDefault(),
  projectId,
});

try {
  const db = getFirestore(app);
  const kelas = await db.collection("kelas").get();
  const pesertaTanpaNim = [];

  for (const kelasDoc of kelas.docs) {
    const peserta = await kelasDoc.ref.collection("peserta").get();
    for (const pesertaDoc of peserta.docs) {
      const data = pesertaDoc.data();
      if (typeof data.nim === "string" && data.nim.trim()) continue;

      pesertaTanpaNim.push({
        ref: pesertaDoc.ref,
        uid: typeof data.uid === "string" ? data.uid : pesertaDoc.id,
      });
    }
  }

  const perbaikan = [];
  let profilTidakDitemukan = 0;
  let nimTidakDitemukan = 0;

  for (let mulai = 0; mulai < pesertaTanpaNim.length; mulai += 300) {
    const kelompok = pesertaTanpaNim.slice(mulai, mulai + 300);
    const profil = await db.getAll(
      ...kelompok.map((item) => db.collection("users").doc(item.uid)),
    );

    kelompok.forEach((peserta, index) => {
      const akun = profil[index];
      if (!akun.exists || akun.get("role") !== "praktikan") {
        profilTidakDitemukan += 1;
        return;
      }

      const nim = akun.get("nim");
      if (typeof nim !== "string" || !nim.trim()) {
        nimTidakDitemukan += 1;
        return;
      }

      perbaikan.push({ ref: peserta.ref, nim: nim.trim() });
    });
  }

  console.log(`Kelas diperiksa: ${kelas.size}`);
  console.log(`Dokumen peserta tanpa NIM: ${pesertaTanpaNim.length}`);
  console.log(`Dokumen peserta dapat diperbaiki: ${perbaikan.length}`);
  console.log(`Profil praktikan tidak ditemukan: ${profilTidakDitemukan}`);
  console.log(`Profil tanpa NIM: ${nimTidakDitemukan}`);

  if (!apply) {
    console.log("Dry run: belum ada dokumen yang diubah.");
  } else {
    for (let mulai = 0; mulai < perbaikan.length; mulai += 400) {
      const batch = db.batch();
      for (const item of perbaikan.slice(mulai, mulai + 400)) {
        batch.update(item.ref, { nim: item.nim });
      }
      await batch.commit();
    }
    console.log(`Backfill selesai: ${perbaikan.length} dokumen diperbarui.`);
  }
} finally {
  await app.delete();
}
