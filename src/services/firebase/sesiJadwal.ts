import { getFirestore, writeBatch } from "@react-native-firebase/firestore";
import { firestoreRefs, serverTimestamp } from "./firestore";

// Asprak hanya berwenang mengubah status sesi. Rules membatasi perubahan
// jadwal Asprak pada tanggal, jam, dan lokasi.

export async function bukaSesiDanNonaktifkanJadwal(params: {
  sesiId: string;
  jadwalId?: string;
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

export async function tutupSesiDanNonaktifkanJadwal(params: {
  sesiId: string;
  jadwalId?: string;
}): Promise<void> {
  const batch = writeBatch(getFirestore());

  batch.update(firestoreRefs.sesiDoc(params.sesiId), {
    status: "ditutup",
    closedAt: serverTimestamp(),
  });
  await batch.commit();
}
