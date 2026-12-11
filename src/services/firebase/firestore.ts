import type {
  JadwalDoc,
  KelasDoc,
  KodePresensiDoc,
  KunciSesiAsprakDoc,
  KunciSesiLaboratoriumDoc,
  PembayaranDoc,
  PengajuanIzinDoc,
  PesertaDoc,
  PraktikumDoc,
  PresensiDoc,
  SesiDoc,
  TagihanDoc,
} from "@/data/firestoreType";
import type { LaboratoriumDoc } from "@/data/lokasi";
import { LABORATORIUM_TETAP } from "@/data/lokasi";
import type {
  NotifikasiDoc,
  PerangkatDoc,
  PlatformPerangkat,
} from "@/data/notifikasi";
import type { UserProfile } from "@/data/types";
import type {
  CollectionReference,
  DocumentData,
  DocumentReference,
  FirestoreError,
  Query,
  Unsubscribe,
  UpdateData,
  WithFieldValue,
} from "@react-native-firebase/firestore";
import {
  addDoc,
  arrayUnion,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "@react-native-firebase/firestore";
import { rnDb } from "./index";

export { serverTimestamp } from "@react-native-firebase/firestore";

export type WithId<T> = T & { id: string };
export type WithKelasId<T> = WithId<T> & { kelasId: string };
export type FirestoreListenerError = (error: FirestoreError) => void;

type PerubahanLaboratorium = Partial<
  Pick<
    LaboratoriumDoc,
    "nama" | "deskripsi" | "lat" | "lng" | "radiusMeter" | "aktif"
  >
>;

function documentReference<T extends DocumentData>(
  ...path: string[]
): DocumentReference<T, T> {
  return doc(rnDb, path[0], ...path.slice(1)) as DocumentReference<T, T>;
}

function collectionReference<T extends DocumentData>(
  ...path: string[]
): CollectionReference<T, T> {
  return collection(rnDb, path[0], ...path.slice(1)) as CollectionReference<
    T,
    T
  >;
}

export const firestoreRefs = {
  user: (uid: string) => documentReference<UserProfile>("users", uid),
  users: () => collectionReference<UserProfile>("users"),

  praktikum: () => collectionReference<PraktikumDoc>("praktikum"),
  praktikumDoc: (praktikumId: string) =>
    documentReference<PraktikumDoc>("praktikum", praktikumId),

  kelas: () => collectionReference<KelasDoc>("kelas"),
  kelasDoc: (kelasId: string) => documentReference<KelasDoc>("kelas", kelasId),

  peserta: (kelasId: string) =>
    collectionReference<PesertaDoc>("kelas", kelasId, "peserta"),
  pesertaDoc: (kelasId: string, uid: string) =>
    documentReference<PesertaDoc>("kelas", kelasId, "peserta", uid),

  jadwal: () => collectionReference<JadwalDoc>("jadwal"),
  jadwalDoc: (jadwalId: string) =>
    documentReference<JadwalDoc>("jadwal", jadwalId),

  sesi: () => collectionReference<SesiDoc>("sesi"),
  sesiDoc: (sesiId: string) => documentReference<SesiDoc>("sesi", sesiId),

  kodePresensi: (sesiId: string) =>
    documentReference<KodePresensiDoc>("kodePresensi", sesiId),

  kunciSesiAsprak: (asprakUid: string) =>
    documentReference<KunciSesiAsprakDoc>("kunciSesiAsprak", asprakUid),

  kunciSesiLaboratorium: (laboratoriumId: string) =>
    documentReference<KunciSesiLaboratoriumDoc>(
      "kunciSesiLaboratorium",
      laboratoriumId,
    ),

  presensi: (sesiId: string) =>
    collectionReference<PresensiDoc>("sesi", sesiId, "presensi"),
  presensiDoc: (sesiId: string, uid: string) =>
    documentReference<PresensiDoc>("sesi", sesiId, "presensi", uid),

  pengajuanIzin: (sesiId: string) =>
    collectionReference<PengajuanIzinDoc>("sesi", sesiId, "pengajuanIzin"),
  pengajuanIzinDoc: (sesiId: string, uid: string) =>
    documentReference<PengajuanIzinDoc>("sesi", sesiId, "pengajuanIzin", uid),

  laboratorium: () => collectionReference<LaboratoriumDoc>("laboratorium"),
  laboratoriumDoc: (laboratoriumId: string) =>
    documentReference<LaboratoriumDoc>("laboratorium", laboratoriumId),

  perangkat: (uid: string) =>
    collectionReference<PerangkatDoc>("users", uid, "perangkat"),
  perangkatDoc: (uid: string, tokenFcm: string) =>
    documentReference<PerangkatDoc>("users", uid, "perangkat", tokenFcm),

  notifikasi: (uid: string) =>
    collectionReference<NotifikasiDoc>("users", uid, "notifikasi"),
  notifikasiDoc: (uid: string, notifikasiId: string) =>
    documentReference<NotifikasiDoc>("users", uid, "notifikasi", notifikasiId),

  tagihan: () => collectionReference<TagihanDoc>("tagihan"),
  tagihanDoc: (tagihanId: string) =>
    documentReference<TagihanDoc>("tagihan", tagihanId),

  pembayaran: () => collectionReference<PembayaranDoc>("pembayaran"),
  pembayaranDoc: (orderId: string) =>
    documentReference<PembayaranDoc>("pembayaran", orderId),
};

export function listenDocument<T extends DocumentData>(
  reference: DocumentReference<T, T>,
  onValue: (value: T | null) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  return onSnapshot(
    reference,
    (snapshot) => onValue(snapshot.exists() ? snapshot.data() : null),
    onError,
  );
}

export function listenCollection<T extends DocumentData>(
  reference: Query<T, T>,
  onValue: (value: WithId<T>[]) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  return onSnapshot(
    reference,
    (snapshot) => {
      onValue(
        snapshot.docs.map((documentSnapshot) => ({
          ...documentSnapshot.data(),
          id: documentSnapshot.id,
        })) as WithId<T>[],
      );
    },
    onError,
  );
}

export function listenKeanggotaanPraktikan(
  uid: string,
  onValue: (value: WithKelasId<PesertaDoc>[]) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  const membershipQuery = query(
    collectionGroup(rnDb, "peserta"),
    where("uid", "==", uid),
  );

  return onSnapshot(
    membershipQuery,
    (snapshot) => {
      const memberships: WithKelasId<PesertaDoc>[] = [];

      for (const documentSnapshot of snapshot.docs) {
        const kelasId = documentSnapshot.ref.parent.parent?.id;
        if (!kelasId) continue;

        memberships.push({
          ...documentSnapshot.data(),
          id: documentSnapshot.id,
          kelasId,
        } as WithKelasId<PesertaDoc>);
      }

      onValue(memberships);
    },
    onError,
  );
}

export async function readDocument<T extends DocumentData>(
  reference: DocumentReference<T, T>,
): Promise<T | null> {
  console.log("READ DOCUMENT PATH:", reference.path);

  const snapshot = await getDoc(reference);
  return snapshot.exists() ? snapshot.data() : null;
}

export async function readCollection<T extends DocumentData>(
  reference: Query<T, T>,
): Promise<WithId<T>[]> {
  const snapshot = await getDocs(reference);

  return snapshot.docs.map((documentSnapshot) => ({
    ...documentSnapshot.data(),
    id: documentSnapshot.id,
  })) as WithId<T>[];
}

export async function addDocument<T extends DocumentData>(
  reference: CollectionReference<T, T>,
  value: WithFieldValue<T>,
): Promise<string> {
  const newDocument = await addDoc(reference, value);
  return newDocument.id;
}

export function setDocument<T extends DocumentData>(
  reference: DocumentReference<T, T>,
  value: WithFieldValue<T>,
): Promise<void> {
  return setDoc(reference, value);
}

export function updateDocument<T extends DocumentData>(
  reference: DocumentReference<T, T>,
  value: UpdateData<T>,
): Promise<void> {
  return updateDoc(reference, value);
}

export function removeDocument<T extends DocumentData>(
  reference: DocumentReference<T, T>,
): Promise<void> {
  return deleteDoc(reference);
}

export async function ambilDaftarPraktikan(): Promise<WithId<UserProfile>[]> {
  return readCollection(
    query(firestoreRefs.users(), where("role", "==", "praktikan")),
  );
}

export async function tambahPeserta(
  kelasId: string,
  uid: string,
  nama = "",
  nim?: string,
): Promise<void> {
  const pesertaRef = firestoreRefs.pesertaDoc(kelasId, uid);
  const [pesertaSaatIni, kelasSaatIni] = await Promise.all([
    getDoc(pesertaRef),
    getDoc(firestoreRefs.kelasDoc(kelasId)),
  ]);
  const praktikumId = kelasSaatIni.data()?.praktikumId;
  if (!praktikumId) {
    throw new Error("Praktikum kelas tidak ditemukan.");
  }

  const batch = writeBatch(rnDb);

  if (pesertaSaatIni.exists()) {
    batch.update(pesertaRef, {
      aktif: true,
      ...(nama ? { nama } : {}),
      ...(nim ? { nim } : {}),
    });
  } else {
    batch.set(pesertaRef, {
      uid,
      nama,
      ...(nim ? { nim } : {}),
      aktif: true,
      joinedAt: serverTimestamp(),
    });
  }

  batch.update(firestoreRefs.kelasDoc(kelasId), {
    praktikanUids: arrayUnion(uid),
    updatedAt: serverTimestamp(),
  });
  batch.update(firestoreRefs.praktikumDoc(praktikumId), {
    praktikanUids: arrayUnion(uid),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function pindahkanPeserta(
  kelasAsalId: string,
  kelasTujuanId: string,
  uid: string,
  nama: string,
  nim?: string,
): Promise<void> {
  const pesertaTujuanRef = firestoreRefs.pesertaDoc(kelasTujuanId, uid);
  const pesertaTujuan = await getDoc(pesertaTujuanRef);
  const batch = writeBatch(rnDb);

  batch.update(firestoreRefs.pesertaDoc(kelasAsalId, uid), {
    aktif: false,
  });
  if (pesertaTujuan.exists()) {
    batch.update(pesertaTujuanRef, {
      aktif: true,
      ...(nama ? { nama } : {}),
      ...(nim ? { nim } : {}),
    });
  } else {
    batch.set(pesertaTujuanRef, {
      uid,
      nama,
      ...(nim ? { nim } : {}),
      aktif: true,
      joinedAt: serverTimestamp(),
    });
  }
  batch.update(firestoreRefs.kelasDoc(kelasTujuanId), {
    praktikanUids: arrayUnion(uid),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
}

export function pantauPesertaKelas(
  kelasId: string,
  onValue: (value: WithId<PesertaDoc>[]) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  return listenCollection(firestoreRefs.peserta(kelasId), onValue, onError);
}

export function nonaktifkanPeserta(
  kelasId: string,
  uid: string,
): Promise<void> {
  return updateDocument(firestoreRefs.pesertaDoc(kelasId, uid), {
    aktif: false,
  });
}

export function pantauLaboratorium(
  onValue: (value: WithId<LaboratoriumDoc>[]) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  return listenCollection(firestoreRefs.laboratorium(), onValue, onError);
}

export function pantauLaboratoriumAktif(
  onValue: (value: WithId<LaboratoriumDoc>[]) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  const laboratoriumAktifQuery = query(
    firestoreRefs.laboratorium(),
    where("aktif", "==", true),
  );

  return listenCollection(laboratoriumAktifQuery, onValue, onError);
}

export async function tambahLaboratorium(
  input: Omit<LaboratoriumDoc, "createdAt" | "updatedAt" | "cosLat">,
): Promise<string> {
  return addDocument(firestoreRefs.laboratorium(), {
    ...input,
    cosLat: Math.cos((input.lat * Math.PI) / 180),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function pastikanLaboratoriumTetap(): Promise<void> {
  for (const lab of LABORATORIUM_TETAP) {
    const reference = firestoreRefs.laboratoriumDoc(lab.id);
    const existing = await readDocument(reference);

    if (existing) continue;

    await setDocument(reference, {
      nama: lab.nama,
      deskripsi: lab.deskripsi,
      lat: lab.lat,
      lng: lab.lng,
      cosLat: Math.cos((lab.lat * Math.PI) / 180),
      radiusMeter: lab.radiusMeter,
      aktif: lab.aktif,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export function perbaruiLaboratorium(
  laboratoriumId: string,
  input: PerubahanLaboratorium,
): Promise<void> {
  const perubahan: UpdateData<LaboratoriumDoc> = {
    ...input,
    updatedAt: serverTimestamp(),
  };

  if (input.lat !== undefined) {
    perubahan.cosLat = Math.cos((input.lat * Math.PI) / 180);
  }

  return updateDocument(
    firestoreRefs.laboratoriumDoc(laboratoriumId),
    perubahan,
  );
}

export async function simpanPerangkat(
  uid: string,
  tokenFcm: string,
  platform: PlatformPerangkat,
): Promise<void> {
  const perangkat = {
    tokenFcm,
    platform,
    updatedAt: serverTimestamp(),
  };

  await setDocument(firestoreRefs.perangkatDoc(uid, tokenFcm), perangkat);
}

export function hapusPerangkat(uid: string, tokenFcm: string): Promise<void> {
  return removeDocument(firestoreRefs.perangkatDoc(uid, tokenFcm));
}

export function pantauNotifikasi(
  uid: string,
  onValue: (value: WithId<NotifikasiDoc>[]) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  return listenCollection(firestoreRefs.notifikasi(uid), onValue, onError);
}

export function tandaiNotifikasiDibaca(
  uid: string,
  notifikasiId: string,
): Promise<void> {
  return updateDocument(firestoreRefs.notifikasiDoc(uid, notifikasiId), {
    dibaca: true,
  });
}

/**
 * Membuat pasangan dokumen jadwal dan sesi secara atomik per batch.
 * Setiap item menghasilkan 2 operasi tulis (maksimal 200 item per batch).
 */
export async function buatJadwalDanSesiMassalAtomik(
  items: {
    jadwal: JadwalDoc;
    sesi: Omit<SesiDoc, "jadwalId">;
  }[],
): Promise<void> {
  const UKURAN_BATCH = 200;

  for (let i = 0; i < items.length; i += UKURAN_BATCH) {
    const batch = writeBatch(rnDb);
    const slice = items.slice(i, i + UKURAN_BATCH);

    for (const item of slice) {
      const jadwalRef = doc(firestoreRefs.jadwal());
      const sesiRef = doc(firestoreRefs.sesi());

      batch.set(jadwalRef, item.jadwal);
      batch.set(sesiRef, {
        ...item.sesi,
        jadwalId: jadwalRef.id,
      });
    }

    await batch.commit();
  }
}
