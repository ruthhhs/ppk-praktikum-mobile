import { query, where } from '@react-native-firebase/firestore';

import type {
  KelasDoc,
  PraktikumDoc,
  TagihanDoc,
  PembayaranDoc,
} from '@/data/firestoreType';

import type { UserProfile } from '@/data/types';

import {
  firestoreRefs,
  readCollection,
  readDocument,
} from '@/services/firebase/firestore';

import type { WithId } from '@/services/firebase/firestore';

export type TagihanKeuanganAslab = WithId<TagihanDoc> & {
  namaPraktikan: string;
  nimPraktikan: string;
  namaPraktikum: string;
  namaKelas: string;
  pembayaran: WithId<PembayaranDoc>[];
};

export type RingkasanKeuanganAslab = {
  jumlahTagihan: number;
  jumlahBelumDibayar: number;
  jumlahLunas: number;
  totalTagihan: number;
  totalBelumDibayar: number;
  totalLunas: number;
};

export type DataKeuanganAslab = {
  ringkasan: RingkasanKeuanganAslab;
  daftarTagihan: TagihanKeuanganAslab[];
};

/**
 * Mengambil praktikum yang dikelola oleh Aslab.
 */
async function ambilPraktikumKeuangan(
  aslabUid: string,
): Promise<WithId<PraktikumDoc>[]> {
  return readCollection(
    query(
      firestoreRefs.praktikum(),
      where('aslabUids', 'array-contains', aslabUid),
    ),
  );
}

/**
 * Mengambil seluruh kelas berdasarkan praktikum.
 */
async function ambilKelasPraktikum(
  praktikumId: string,
): Promise<WithId<KelasDoc>[]> {
  return readCollection(
    query(
      firestoreRefs.kelas(),
      where('praktikumId', '==', praktikumId),
    ),
  );
}

/**
 * Mengambil pembayaran yang berhubungan dengan satu tagihan.
 */
async function ambilPembayaranTagihan(
  tagihanId: string,
): Promise<WithId<PembayaranDoc>[]> {
  return readCollection(
    query(
      firestoreRefs.pembayaran(),
      where('tagihanId', '==', tagihanId),
    ),
  );
}

/**
 * Mengambil data keuangan untuk Aslab yang sedang login.
 *
 * Data yang ditampilkan:
 * - Ringkasan tagihan.
 * - Tagihan praktikan.
 * - Status pembayaran.
 * - Riwayat pembayaran yang terkait dengan tagihan.
 *
 * Fungsi ini hanya membaca data, tidak mengubah status pembayaran.
 */
export async function ambilDataKeuanganAslab(
  aslabUid: string,
): Promise<DataKeuanganAslab> {
  const daftarPraktikum = await ambilPraktikumKeuangan(aslabUid);

  if (daftarPraktikum.length === 0) {
    return {
      ringkasan: {
        jumlahTagihan: 0,
        jumlahBelumDibayar: 0,
        jumlahLunas: 0,
        totalTagihan: 0,
        totalBelumDibayar: 0,
        totalLunas: 0,
      },
      daftarTagihan: [],
    };
  }

  const hasilPraktikum = await Promise.all(
    daftarPraktikum.map(async (praktikum) => {
      const [tagihan, kelas] = await Promise.all([
        readCollection(
          query(
            firestoreRefs.tagihan(),
            where('praktikumId', '==', praktikum.id),
          ),
        ),
        ambilKelasPraktikum(praktikum.id),
      ]);

      return {
        praktikum,
        tagihan,
        kelas,
      };
    }),
  );

  const semuaTagihan = hasilPraktikum.flatMap((hasil) =>
    hasil.tagihan.map((tagihan) => ({
      tagihan,
      praktikum: hasil.praktikum,
      kelas: hasil.kelas.find(
        (kelas) => kelas.id === tagihan.kelasId,
      ),
    })),
  );

  const daftarTagihan = await Promise.all(
    semuaTagihan.map(async ({ tagihan, praktikum, kelas }) => {
      const [praktikan, pembayaran] = await Promise.all([
        readDocument(firestoreRefs.user(tagihan.userId)),
        ambilPembayaranTagihan(tagihan.id),
      ]);

      return {
        ...tagihan,
        namaPraktikan: praktikan?.nama ?? 'Nama tidak tersedia',
        nimPraktikan: praktikan?.nim ?? '-',
        namaPraktikum: praktikum.nama,
        namaKelas: kelas?.nama ?? 'Kelas tidak tersedia',
        pembayaran,
      };
    }),
  );

  const tagihanBelumDibayar = daftarTagihan.filter(
    (tagihan) => tagihan.status === 'belum_dibayar',
  );

  const tagihanLunas = daftarTagihan.filter(
    (tagihan) => tagihan.status === 'lunas',
  );

  const totalTagihan = daftarTagihan.reduce(
    (total, tagihan) => total + tagihan.nominal,
    0,
  );

  const totalBelumDibayar = tagihanBelumDibayar.reduce(
    (total, tagihan) => total + tagihan.nominal,
    0,
  );

  const totalLunas = tagihanLunas.reduce(
    (total, tagihan) => total + tagihan.nominal,
    0,
  );

  return {
    ringkasan: {
      jumlahTagihan: daftarTagihan.length,
      jumlahBelumDibayar: tagihanBelumDibayar.length,
      jumlahLunas: tagihanLunas.length,
      totalTagihan,
      totalBelumDibayar,
      totalLunas,
    },
    daftarTagihan,
  };
}
