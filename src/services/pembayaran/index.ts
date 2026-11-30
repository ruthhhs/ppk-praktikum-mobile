import {
  collection,
  onSnapshot,
  query,
  where,
} from "@react-native-firebase/firestore";
import type { Unsubscribe as FirebaseUnsubscribe } from "@react-native-firebase/firestore";
import type {
  Pembayaran,
  SubscribeTagihanAslab,
  Tagihan,
  Unsubscribe,
  UsePembayaranParams,
} from "@/data/pembayaran";
import { rnDb } from "@/services/firebase";

function gabungTagihan(
  snapshots: Map<number, Tagihan[]>,
  onData: (tagihan: Tagihan[]) => void,
): void {
  const unik = new Map<string, Tagihan>();
  for (const daftar of snapshots.values()) {
    for (const tagihan of daftar) unik.set(tagihan.id, tagihan);
  }
  onData([...unik.values()].sort((a, b) => {
    const waktuA = a.createdAt?.toMillis() ?? 0;
    const waktuB = b.createdAt?.toMillis() ?? 0;
    return waktuB - waktuA;
  }));
}

export const subscribeTagihanAslab: SubscribeTagihanAslab = (
  praktikumIds,
  { onData, onError },
) => {
  const ids = [...new Set(praktikumIds.filter(Boolean))];
  if (ids.length === 0) {
    queueMicrotask(() => onData([]));
    return () => {};
  }

  const snapshots = new Map<number, Tagihan[]>();
  const berhenti: FirebaseUnsubscribe[] = [];
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));

  chunks.forEach((chunk, index) => {
    const tagihanQuery = query(
      collection(rnDb, "tagihan"),
      where("praktikumId", "in", chunk),
    );
    berhenti.push(onSnapshot(
      tagihanQuery,
      (snapshot) => {
        snapshots.set(index, snapshot.docs.map((item) => ({
          ...item.data(),
          id: item.id,
        })) as Tagihan[]);
        gabungTagihan(snapshots, onData);
      },
      (error) => onError?.(new Error(error.message)),
    ));
  });

  return () => berhenti.forEach((stop) => stop());
};

export function subscribeTagihan(
  uid: string,
  callbacks: {
    onData: (tagihan: Tagihan[]) => void;
    onError?: (error: Error) => void;
  },
): Unsubscribe {
  const tagihanQuery = query(
    collection(rnDb, "tagihan"),
    where("userId", "==", uid),
  );
  return onSnapshot(
    tagihanQuery,
    (snapshot) => {
      const tagihan = snapshot.docs.map((item) => ({
        ...item.data(),
        id: item.id,
      })) as Tagihan[];
      callbacks.onData(tagihan.sort((a, b) =>
        (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)
      ));
    },
    (error) => callbacks.onError?.(new Error(error.message)),
  );
}

export function subscribePembayaran(
  params: UsePembayaranParams,
  callbacks: {
    onData: (pembayaran: Pembayaran[]) => void;
    onError?: (error: Error) => void;
  },
): Unsubscribe {
  const { uid, tagihanId } = params;
  if (!uid && !tagihanId) {
    queueMicrotask(() => callbacks.onData([]));
    return () => {};
  }

  const constraints = tagihanId
    ? [where("tagihanId", "==", tagihanId)]
    : [where("userId", "==", uid)];
  const pembayaranQuery = query(collection(rnDb, "pembayaran"), ...constraints);

  return onSnapshot(
    pembayaranQuery,
    (snapshot) => {
      const pembayaran = snapshot.docs.map((item) => ({
        ...item.data(),
        id: item.id,
      })) as Pembayaran[];
      callbacks.onData(pembayaran.sort((a, b) =>
        (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)
      ));
    },
    (error) => callbacks.onError?.(new Error(error.message)),
  );
}

export { buatTransaksi } from "@/services/backend";
