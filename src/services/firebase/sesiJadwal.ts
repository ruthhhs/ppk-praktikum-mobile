import { getFirestore, writeBatch } from "@react-native-firebase/firestore";
import { firestoreRefs, serverTimestamp } from "./firestore";

// Asprak hanya berwenang mengubah status sesi. Rules membatasi perubahan
// jadwal Asprak pada tanggal, jam, dan lokasi.
// Simpan perubahan status sesi dan kode presensi secara atomik.

export async function bukaSesiDenganKode(params: {
  sesiId: string;
  kode: string;
  catatan: string;
}): Promise<void> {
  const batch = writeBatch(getFirestore());

  batch.update(firestoreRefs.sesiDoc(params.sesiId), {
    status: "dibuka",
    openedAt: serverTimestamp(),
    catatan: params.catatan,
  });
  batch.set(firestoreRefs.kodePresensi(params.sesiId), {
    kode: params.kode,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function tutupSesi(params: { sesiId: string }): Promise<void> {
  const batch = writeBatch(getFirestore());

  batch.update(firestoreRefs.sesiDoc(params.sesiId), {
    status: "ditutup",
    closedAt: serverTimestamp(),
  });
  await batch.commit();
}
