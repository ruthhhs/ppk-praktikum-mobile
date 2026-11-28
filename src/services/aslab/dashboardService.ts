
import {
  collection,
  type CollectionReference,
} from '@react-native-firebase/firestore';

import type {
  PraktikumDoc,
  KelasDoc,
  JadwalDoc,
  SesiDoc,
  TagihanDoc,
} from '@/data/firestoreType';

import type { WithId } from '@/data/firestoreType';
import type { SesiStatus } from '@/data/types';

import {
  listenCollection,
  type FirestoreListenerError,
} from '@/services/firebase/firestore';

import { rnDb } from '@/services/firebase';

export type PeriodeDashboard = 'hari' | 'minggu' | 'bulan';

export interface JadwalDashboard {
  id: string;
  kelasId: string;
  kelasNama: string;
  praktikumNama: string;
  pertemuanKe: number;
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
  status: 'berlangsung' | 'akan_datang' | 'selesai';
}

export interface SesiDashboard {
  id: string;
  jadwalId: string;
  kelasId: string;
  kelasNama: string;
  lokasi: string;
  status: SesiStatus;
  pertemuanKe: number;
}

export interface PembayaranDashboard {
  id: string;
  praktikumNama: string;
  nominal: number;
  paidAt: Date | null;
  status: string;
}

export interface DashboardAslabData {
  jumlahPraktikum: number;
  jumlahKelas: number;
  jumlahAsprak: number;
  jumlahPraktikan: number;
  jadwalBerlangsung: JadwalDashboard[];
  jadwalMendatang: JadwalDashboard[];
  riwayatAktivitas: JadwalDashboard[];
  sesiAktif: SesiDashboard[];
  riwayatPembayaran: PembayaranDashboard[];
}

const kosong: DashboardAslabData = {
  jumlahPraktikum: 0,
  jumlahKelas: 0,
  jumlahAsprak: 0,
  jumlahPraktikan: 0,
  jadwalBerlangsung: [],
  jadwalMendatang: [],
  riwayatAktivitas: [],
  sesiAktif: [],
  riwayatPembayaran: [],
};

function tanggalJadwal(tanggal: string, jam: string): Date {
  return new Date(`${tanggal}T${jam}:00+07:00`);
}

function dalamPeriode(
  tanggal: string,
  periode: PeriodeDashboard,
): boolean {
  const target = new Date(`${tanggal}T00:00:00+07:00`);
  const sekarang = new Date();

  const awalHari = new Date(sekarang);
  awalHari.setHours(0, 0, 0, 0);

  if (periode === 'hari') {
    return target.toDateString() === awalHari.toDateString();
  }

  if (periode === 'minggu') {
    const hari = awalHari.getDay();
    const selisihSenin = hari === 0 ? 6 : hari - 1;

    const awalMinggu = new Date(awalHari);
    awalMinggu.setDate(awalMinggu.getDate() - selisihSenin);

    const akhirMinggu = new Date(awalMinggu);
    akhirMinggu.setDate(akhirMinggu.getDate() + 7);

    return target >= awalMinggu && target < akhirMinggu;
  }

  return (
    target.getMonth() === sekarang.getMonth() &&
    target.getFullYear() === sekarang.getFullYear()
  );
}

function buatDashboard(
  praktikum: WithId<PraktikumDoc>[],
  kelas: WithId<KelasDoc>[],
  jadwal: WithId<JadwalDoc>[],
  sesi: WithId<SesiDoc>[],
  tagihan: WithId<TagihanDoc>[],
  periode: PeriodeDashboard,
): DashboardAslabData {
  const praktikumAktif = praktikum.filter((item) => item.aktif);
  const kelasAktif = kelas.filter((item) => item.aktif);

  const asprakUids = new Set<string>();
  const praktikanUids = new Set<string>();

  kelasAktif.forEach((item) => {
    item.asistenUids?.forEach((uid) => asprakUids.add(uid));
    item.praktikanUids?.forEach((uid) => praktikanUids.add(uid));
  });

  const kelasMap = new Map(kelas.map((item) => [item.id, item]));
  const praktikumMap = new Map(praktikum.map((item) => [item.id, item]));

  const jadwalDashboard: JadwalDashboard[] = jadwal
    .filter((item) => item.aktif)
    .map((item) => {
      const kelasData = kelasMap.get(item.kelasId);
      const praktikumData = kelasData
        ? praktikumMap.get(kelasData.praktikumId)
        : undefined;

      const mulai = tanggalJadwal(item.tanggal, item.jamMulai);
      const selesai = tanggalJadwal(item.tanggal, item.jamSelesai);
      const sekarang = new Date();

      let status: JadwalDashboard['status'] = 'akan_datang';

      if (sekarang >= mulai && sekarang <= selesai) {
        status = 'berlangsung';
      } else if (sekarang > selesai) {
        status = 'selesai';
      }

      return {
        id: item.id,
        kelasId: item.kelasId,
        kelasNama: kelasData?.nama ?? 'Kelas tidak ditemukan',
        praktikumNama: praktikumData?.nama ?? 'Praktikum tidak ditemukan',
        pertemuanKe: item.pertemuanKe,
        tanggal: item.tanggal,
        jamMulai: item.jamMulai,
        jamSelesai: item.jamSelesai,
        lokasi: item.lokasi,
        status,
      };
    })
    .filter((item) => dalamPeriode(item.tanggal, periode))
    .sort((a, b) => {
      return tanggalJadwal(a.tanggal, a.jamMulai).getTime() -
        tanggalJadwal(b.tanggal, b.jamMulai).getTime();
    });

  const jadwalMap = new Map(jadwal.map((item) => [item.id, item]));

  const sesiAktif: SesiDashboard[] = sesi
    .filter((item) => item.status === 'dibuka')
    .map((item) => {
      const jadwalData = jadwalMap.get(item.jadwalId);
      const kelasData = kelasMap.get(item.kelasId);

      return {
        id: item.id,
        jadwalId: item.jadwalId,
        kelasId: item.kelasId,
        kelasNama: kelasData?.nama ?? 'Kelas tidak ditemukan',
        lokasi: jadwalData?.lokasi ?? 'Lokasi tidak tersedia',
        status: item.status,
        pertemuanKe: jadwalData?.pertemuanKe ?? 0,
      };
    });

  const riwayatPembayaran: PembayaranDashboard[] = tagihan
    .filter((item) => item.status === 'lunas')
    .map((item) => {
      const praktikumData = praktikumMap.get(item.praktikumId);

      return {
        id: item.id,
        praktikumNama: praktikumData?.nama ?? 'Praktikum tidak ditemukan',
        nominal: item.nominal,
        paidAt: item.paidAt?.toDate() ?? null,
        status: item.status,
      };
    })
    .sort((a, b) => {
      return (b.paidAt?.getTime() ?? 0) - (a.paidAt?.getTime() ?? 0);
    });

  return {
    jumlahPraktikum: praktikumAktif.length,
    jumlahKelas: kelasAktif.length,
    jumlahAsprak: asprakUids.size,
    jumlahPraktikan: praktikanUids.size,

    jadwalBerlangsung: jadwalDashboard.filter(
      (item) => item.status === 'berlangsung',
    ),

    jadwalMendatang: jadwalDashboard.filter(
      (item) => item.status === 'akan_datang',
    ),

    riwayatAktivitas: jadwalDashboard.filter(
      (item) => item.status === 'selesai',
    ),

    sesiAktif,
    riwayatPembayaran,
  };
}

export function pantauDashboardAslab(
  periode: PeriodeDashboard,
  onValue: (data: DashboardAslabData) => void,
  onError: FirestoreListenerError,
): () => void {
  let praktikum: WithId<PraktikumDoc>[] = [];
  let kelas: WithId<KelasDoc>[] = [];
  let jadwal: WithId<JadwalDoc>[] = [];
  let sesi: WithId<SesiDoc>[] = [];
  let tagihan: WithId<TagihanDoc>[] = [];

  const emit = () => {
    onValue(
      buatDashboard(
        praktikum,
        kelas,
        jadwal,
        sesi,
        tagihan,
        periode,
      ),
    );
  };

  const unsubscribe = [
    listenCollection<PraktikumDoc>(
      collection(rnDb, 'praktikum') as CollectionReference<PraktikumDoc, PraktikumDoc>,
      (data) => {
        praktikum = data;
        emit();
      },
      onError,
    ),

    listenCollection<KelasDoc>(
      collection(rnDb, 'kelas') as CollectionReference<KelasDoc, KelasDoc>,
      (data) => {
        kelas = data;
        emit();
      },
      onError,
    ),

    listenCollection<JadwalDoc>(
      collection(rnDb, 'jadwal') as CollectionReference<JadwalDoc, JadwalDoc>,
      (data) => {
        jadwal = data;
        emit();
      },
      onError,
    ),

    listenCollection<SesiDoc>(
      collection(rnDb, 'sesi') as CollectionReference<SesiDoc, SesiDoc>,
      (data) => {
        sesi = data;
        emit();
      },
      onError,
    ),

    listenCollection<TagihanDoc>(
      collection(rnDb, 'tagihan') as CollectionReference<TagihanDoc, TagihanDoc>,
      (data) => {
        tagihan = data;
        emit();
      },
      onError,
    ),
  ];

  return () => unsubscribe.forEach((stop) => stop());
}
