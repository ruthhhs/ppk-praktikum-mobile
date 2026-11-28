
import {
  addDocument,
  updateDocument,
  listenCollection,
  firestoreRefs,
  serverTimestamp,
} from "@/services/firebase/firestore";

import {
  query,
  where,
  type QueryConstraint,
  
} from "@react-native-firebase/firestore";
import {
  type FirestoreListenerError,
} from "@/services/firebase/firestore";

import type { PraktikumDoc } from "@/data/firestoreType";

/**
 * Mengambil daftar praktikum yang dikelola oleh Aslab.
 * Data difilter berdasarkan UID Aslab yang sedang login.
 */
export function pantauPraktikumAslab(
  uid: string,
  onValue: (data: PraktikumDoc[]) => void,
  onError: FirestoreListenerError
) {
  const constraints: QueryConstraint[] = [
    where("aslabUids", "array-contains", uid),
  ];

  const q = query(firestoreRefs.praktikum(), ...constraints);

  return listenCollection<PraktikumDoc>(
    q,
    onValue,
    onError
  );
}

/**
 * Menambahkan data praktikum baru.
 */
export async function tambahPraktikum(
  uid: string,
  data: {
    nama: string;
    deskripsi: string;
    graceMenit: number;
    dendaNominal: number;
  }
) {
  if (!uid) {
    throw new Error("UID Aslab tidak ditemukan.");
  }

  if (!data.nama.trim()) {
    throw new Error("Nama praktikum wajib diisi.");
  }

  return addDocument(firestoreRefs.praktikum(), {
    nama: data.nama.trim(),
    deskripsi: data.deskripsi.trim(),
    graceMenit: data.graceMenit,
    dendaNominal: data.dendaNominal,
    aktif: true,
    praktikanUids: [],
    aslabUids: [uid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Mengubah informasi praktikum.
 */
export async function ubahPraktikum(
  praktikumId: string,
  data: {
    nama: string;
    deskripsi: string;
    graceMenit: number;
    dendaNominal: number;
  }
) {
  if (!praktikumId) {
    throw new Error("ID praktikum tidak ditemukan.");
  }

  if (!data.nama.trim()) {
    throw new Error("Nama praktikum wajib diisi.");
  }

  return updateDocument(
    firestoreRefs.praktikumDoc(praktikumId),
    {
      nama: data.nama.trim(),
      deskripsi: data.deskripsi.trim(),
      graceMenit: data.graceMenit,
      dendaNominal: data.dendaNominal,
      updatedAt: serverTimestamp(),
    }
  );
}

/**
 * Mengaktifkan atau menonaktifkan praktikum.
 * Data tidak dihapus dari Firestore.
 */
export async function ubahStatusPraktikum(
  praktikumId: string,
  aktif: boolean
) {
  if (!praktikumId) {
    throw new Error("ID praktikum tidak ditemukan.");
  }

  return updateDocument(
    firestoreRefs.praktikumDoc(praktikumId),
    {
      aktif,
      updatedAt: serverTimestamp(),
    }
  );
}
