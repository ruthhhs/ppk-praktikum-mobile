import { getFirestore, writeBatch } from "@react-native-firebase/firestore";
import { firestoreRefs, readDocument, serverTimestamp } from "./firestore";
import { rnAuth } from "./index";

async function ambilKonteksSesi(sesiId: string) {
  const asprakUid = rnAuth.currentUser?.uid;
  if (!asprakUid) {
    throw new Error("Asprak harus login untuk mengubah sesi.");
  }

  const sesi = await readDocument(firestoreRefs.sesiDoc(sesiId));
  if (!sesi) {
    throw new Error("Data sesi tidak ditemukan.");
  }

  const kelas = await readDocument(firestoreRefs.kelasDoc(sesi.kelasId));
  const laboratoriumId = kelas?.labId?.trim();
  if (!laboratoriumId) {
    throw new Error("Kelas sesi ini belum memiliki laboratorium.");
  }

  return { asprakUid, laboratoriumId };
}

export async function bukaSesiDenganKode(params: {
  sesiId: string;
  kode: string;
  catatan: string;
}): Promise<void> {
  const { asprakUid, laboratoriumId } = await ambilKonteksSesi(params.sesiId);
  const batch = writeBatch(getFirestore());

  batch.update(firestoreRefs.sesiDoc(params.sesiId), {
    status: "dibuka",
    openedAt: serverTimestamp(),
    dibukaPada: serverTimestamp(),
    catatan: params.catatan,
  });

  batch.set(firestoreRefs.kodePresensi(params.sesiId), {
    kode: params.kode,
    updatedAt: serverTimestamp(),
  });

  batch.set(firestoreRefs.kunciSesiAsprak(asprakUid), {
    sesiId: params.sesiId,
    dibukaPada: serverTimestamp(),
  });

  batch.set(firestoreRefs.kunciSesiLaboratorium(laboratoriumId), {
    sesiId: params.sesiId,
    dibukaPada: serverTimestamp(),
  });

  await batch.commit();
}

export async function tutupSesi(params: { sesiId: string }): Promise<void> {
  const { asprakUid, laboratoriumId } = await ambilKonteksSesi(params.sesiId);
  const batch = writeBatch(getFirestore());

  batch.update(firestoreRefs.sesiDoc(params.sesiId), {
    status: "ditutup",
    closedAt: serverTimestamp(),
  });

  batch.delete(firestoreRefs.kunciSesiAsprak(asprakUid));
  batch.delete(firestoreRefs.kunciSesiLaboratorium(laboratoriumId));

  await batch.commit();
}