
import {
  query,
  where,
  type Unsubscribe,
} from '@react-native-firebase/firestore';

import type {
  PraktikumDoc,
  JadwalDoc,
  SesiDoc,
} from '@/data/firestoreType';

import type { Role } from '@/data/types';
import {
  firestoreRefs,
  listenCollection,
  listenDocument,
  listenKeanggotaanPraktikan,
  type FirestoreListenerError,
  type WithId,
} from '@/services/firebase/firestore';

import type {
  DataAktivitas,
  KelasUntukAktivitas,
} from './aktivitasLab';

import { bagiBatch } from './batch';

type SesiDenganAktif = WithId<SesiDoc> & {
  aktif?: boolean;
};

function filterKelasId(ids: string[]) {
  return ids.length === 1
    ? where('kelasId', '==', ids[0])
    : where('kelasId', 'in', ids);
}

function filterPraktikumId(ids: string[]) {
  return ids.length === 1
    ? where('praktikumId', '==', ids[0])
    : where('praktikumId', 'in', ids);
}

function buatPenampung(
  onValue: (data: DataAktivitas) => void,
  onError: FirestoreListenerError,
) {
  const kelasPer = new Map<string, KelasUntukAktivitas>();
  const jadwalPer = new Map<string, WithId<JadwalDoc>[]>();
  const sesiPer = new Map<string, SesiDenganAktif[]>();
  const listenerGrup = new Map<string, Unsubscribe[]>();
  let praktikum: WithId<PraktikumDoc>[] | null = null;
  let kelasSiap = false;
  let grupAktif: string[] = [];
  let dihentikan = false;

  function emit() {
    if (dihentikan || !kelasSiap || praktikum === null) return;
    if (
      !grupAktif.every(
        (k) => jadwalPer.has(k) && sesiPer.has(k),
      )
    ) return;
    onValue({
      kelas: Array.from(kelasPer.values()),
      jadwal: grupAktif.flatMap(
        (k) => jadwalPer.get(k) ?? [],
      ),
      sesi: grupAktif
        .flatMap((k) => sesiPer.get(k) ?? [])
        .filter((s) => s.aktif !== false),
      praktikum,
    });
  }

  function sinkronkanGrup(grupBaru: string[][]) {
    const kunciBaru = grupBaru.map((ids) => ids.join(','));

    for (const [kunci, unsubs] of listenerGrup.entries()) {
      if (!kunciBaru.includes(kunci)) {
        unsubs.forEach((u) => u());
        listenerGrup.delete(kunci);
        jadwalPer.delete(kunci);
        sesiPer.delete(kunci);
      }
    }

    grupBaru.forEach((ids, i) => {
      const kunci = kunciBaru[i];
      if (listenerGrup.has(kunci)) return;
      listenerGrup.set(kunci, [
        listenCollection(
          query(
            firestoreRefs.jadwal(),
            filterKelasId(ids),
          ),
          (items) => {
            jadwalPer.set(kunci, items);
            emit();
          },
          onError,
        ),

        listenCollection(
          query(
            firestoreRefs.sesi(),
            filterKelasId(ids),
          ),
          (items) => {
            sesiPer.set(
              kunci,
              items as SesiDenganAktif[],
            );
            emit();
          },
          onError,
        ),
      ]);
    });

    grupAktif = kunciBaru;
    emit();
  }

  return {
    kelasPer,
    setKelasSiap(siap: boolean) {
      kelasSiap = siap;
    },
    setPraktikum(items: WithId<PraktikumDoc>[]) {
      praktikum = items;
      emit();
    },
    sinkronkanGrup,
    emit,
    hentikan() {
      dihentikan = true;
      listenerGrup.forEach((unsubs) =>
        unsubs.forEach((u) => u()),
      );
      listenerGrup.clear();
    },
  };
}

/**
 * ASLAB:
 * Melihat seluruh laboratorium dan aktivitas praktikum
 * yang berada dalam tanggung jawabnya.
 */
function listenAslab(
  uid: string,
  onValue: (data: DataAktivitas) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  const p = buatPenampung(onValue, onError);

  const listenerKelasGrup = new Map<string, Unsubscribe>();
  const kelasPerGrup = new Map<string, WithId<import('@/data/firestoreType').KelasDoc>[]>();

  let grupKelasAktif: string[] = [];

  function sinkronkanKelas(praktikumIds: string[]) {
    const grupBaru = bagiBatch(praktikumIds);
    const kunciBaru = grupBaru.map((ids) => ids.join(','));

    for (const [kunci, unsub] of listenerKelasGrup.entries()) {
      if (!kunciBaru.includes(kunci)) {
        unsub();
        listenerKelasGrup.delete(kunci);
        kelasPerGrup.delete(kunci);
      }
    }

    grupKelasAktif = kunciBaru;
    p.setKelasSiap(false);

    if (grupBaru.length === 0) {
      p.kelasPer.clear();
      p.setKelasSiap(true);
      p.sinkronkanGrup([]);
      p.emit();
      return;
    }

    grupBaru.forEach((ids, i) => {
      const kunci = kunciBaru[i];

      if (listenerKelasGrup.has(kunci)) return;

      const unsub = listenCollection(
        query(
          firestoreRefs.kelas(),
          filterPraktikumId(ids),
        ),
        (items) => {
          kelasPerGrup.set(
            kunci,
            items.filter((kelas) => kelas.aktif !== false),
          );

          p.kelasPer.clear();

          for (const daftarKelas of kelasPerGrup.values()) {
            for (const kelas of daftarKelas) {
              p.kelasPer.set(
                kelas.id,
                kelas as KelasUntukAktivitas,
              );
            }
          }

          p.setKelasSiap(
            grupKelasAktif.every((k) => kelasPerGrup.has(k)),
          );

          const kelasIds = Array.from(p.kelasPer.keys()).sort();
          p.sinkronkanGrup(bagiBatch(kelasIds));
        },
        onError,
      );

      listenerKelasGrup.set(kunci, unsub);
    });

    if (grupKelasAktif.every((k) => kelasPerGrup.has(k))) {
      p.setKelasSiap(true);
      const kelasIds = Array.from(p.kelasPer.keys()).sort();
      p.sinkronkanGrup(bagiBatch(kelasIds));
    }
  }

  const unsubPraktikum = listenCollection(
    query(
      firestoreRefs.praktikum(),
      where('aslabUids', 'array-contains', uid),
    ),
    (items) => {
      p.setPraktikum(items);

      const praktikumIds = items
        .filter((praktikum) => praktikum.aktif !== false)
        .map((praktikum) => praktikum.id)
        .sort();

      sinkronkanKelas(praktikumIds);
    },
    onError,
  );

  return () => {
    unsubPraktikum();
    listenerKelasGrup.forEach((u) => u());
    listenerKelasGrup.clear();
    kelasPerGrup.clear();
    p.hentikan();
  };
}

/**
 * ASPRAK:
 * Hanya melihat kelas yang ditugaskan kepadanya.
 *
 * Tidak membaca seluruh koleksi praktikum karena Rules
 * belum memberikan akses baca praktikum kepada Asprak.
 */
function listenAsprak(
  uid: string,
  onValue: (data: DataAktivitas) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  const p = buatPenampung(onValue, onError);

  // Nama praktikum belum tersedia dari query kelas.
  // Aktivitas tetap dapat dimuat tanpa membaca koleksi praktikum.
  p.setPraktikum([]);

  const unsubKelas = listenCollection(
    query(
      firestoreRefs.kelas(),
      where('asistenUids', 'array-contains', uid),
    ),
    (items) => {
      p.kelasPer.clear();

      for (const kelas of items) {
        if (kelas.aktif !== false) {
          p.kelasPer.set(
            kelas.id,
            kelas as KelasUntukAktivitas,
          );
        }
      }

      p.setKelasSiap(true);

      const ids = Array.from(p.kelasPer.keys()).sort();
      p.sinkronkanGrup(bagiBatch(ids));
    },
    onError,
  );

  return () => {
    unsubKelas();
    p.hentikan();
  };
}

function listenPraktikan(
  uid: string,
  onValue: (data: DataAktivitas) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  const p = buatPenampung(onValue, onError);
  const unsubKelasDoc = new Map<string, Unsubscribe>();
  const kelasDimuat = new Set<string>();
  let idKeanggotaan: string[] = [];

  function perbarui() {
    p.setKelasSiap(
      idKeanggotaan.every((id) => kelasDimuat.has(id)),
    );

    const ids = Array.from(p.kelasPer.keys()).sort();
    p.sinkronkanGrup(ids.map((id) => [id]));
  }

  const unsubKeanggotaan = listenKeanggotaanPraktikan(
    uid,
    (memberships) => {
      idKeanggotaan = memberships
        .filter((m) => m.uid === uid && m.aktif === true)
        .map((m) => m.kelasId);
      const idSet = new Set(idKeanggotaan);

      for (const [id, unsub] of unsubKelasDoc.entries()) {
        if (!idSet.has(id)) {
          unsub();
          unsubKelasDoc.delete(id);
          kelasDimuat.delete(id);
          p.kelasPer.delete(id);
        }
      }

      for (const id of idKeanggotaan) {
        if (unsubKelasDoc.has(id)) continue;
        unsubKelasDoc.set(
          id,
          listenDocument(
            firestoreRefs.kelasDoc(id),
            (kelas) => {
              kelasDimuat.add(id);
              if (kelas && kelas.aktif !== false) {
                p.kelasPer.set(id, {
                  ...kelas,
                  id,
                } as KelasUntukAktivitas);
              } else {
                p.kelasPer.delete(id);
              }
              perbarui();
            },
            (error) => {
              kelasDimuat.add(id);
              onError(error);
              perbarui();
            },
          ),
        );
      }

      perbarui();
    },
    onError,
  );

  const unsubPraktikum = listenCollection(
    query(
      firestoreRefs.praktikum(),
      where('praktikanUids', 'array-contains', uid),
    ),
    (items) => p.setPraktikum(items),
    onError,
  );

  return () => {
    unsubKeanggotaan();
    unsubPraktikum();
    unsubKelasDoc.forEach((u) => u());
    unsubKelasDoc.clear();
    p.hentikan();
  };
}

/**
 * Listener aktivitas berdasarkan role.
 *
 * Role asisten dipertahankan sebagai alias kompatibilitas
 * untuk implementasi lama Asprak.
 */
export function listenDataAktivitas(
  uid: string,
  peran: Role,
  onValue: (data: DataAktivitas) => void,
  onError: FirestoreListenerError,
): Unsubscribe {
  switch (peran) {
    case 'aslab':
      return listenAslab(uid, onValue, onError);

    case 'asprak':
    case 'asisten':
      return listenAsprak(uid, onValue, onError);

    case 'praktikan':
      return listenPraktikan(uid, onValue, onError);

    default:
      onError({
        code: 'permission-denied',
        message: 'Role tidak memiliki akses peta.',
      } as never);

      return () => {};
  }
}
