import {
    collection,
    query,
    where,
    type CollectionReference,
} from "@react-native-firebase/firestore";

import type {
    JadwalDoc,
    KelasDoc,
    PraktikumDoc,
    SesiDoc,
    TagihanDoc,
    WithId,
} from "@/data/firestoreType";

import type { SesiStatus, UserProfile } from "@/data/types";

import {
    listenCollection,
    type FirestoreListenerError,
} from "@/services/firebase/firestore";

import { rnAuth, rnDb } from "@/services/firebase";

export type PeriodeDashboard = "hari" | "minggu" | "bulan";

export interface JadwalDashboard {
  id: string;
  kelasId: string;
  kelasNama: string;
  praktikumNama: string;
  asistenNama: string[];
  pertemuanKe: number;
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
  status: "berlangsung" | "akan_datang" | "selesai";
}

export interface SesiDashboard {
  id: string;
  jadwalId: string;
  kelasId: string;
  kelasNama: string;
  praktikumNama: string;
  lokasi: string;
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  asistenNama: string[];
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

function tanggalJadwal(tanggal: string, jam: string): Date {
  return new Date(`${tanggal}T${jam}:00+07:00`);
}

function dalamPeriode(tanggal: string, periode: PeriodeDashboard): boolean {
  const target = new Date(`${tanggal}T00:00:00+07:00`);
  const sekarang = new Date();

  const awalHari = new Date(sekarang);
  awalHari.setHours(0, 0, 0, 0);

  if (periode === "hari") {
    return target.toDateString() === awalHari.toDateString();
  }

  if (periode === "minggu") {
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
  asprak: WithId<UserProfile>[],
  jadwal: WithId<JadwalDoc>[],
  sesi: WithId<SesiDoc>[],
  tagihan: WithId<TagihanDoc>[],
  periode: PeriodeDashboard,
): DashboardAslabData {
  const praktikumAktif = praktikum.filter((item) => item.aktif);
  const kelasAktif = kelas.filter((item) => item.aktif);

  const praktikanUids = new Set<string>();

  kelasAktif.forEach((item) => {
    item.praktikanUids?.forEach((uid) => praktikanUids.add(uid));
  });

  const kelasMap = new Map(kelas.map((item) => [item.id, item]));
  const praktikumMap = new Map(praktikum.map((item) => [item.id, item]));
  const asprakMap = new Map(asprak.map((item) => [item.uid, item.nama]));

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

      let status: JadwalDashboard["status"] = "akan_datang";

      if (sekarang >= mulai && sekarang <= selesai) {
        status = "berlangsung";
      } else if (sekarang > selesai) {
        status = "selesai";
      }

      return {
        id: item.id,
        kelasId: item.kelasId,
        kelasNama: kelasData?.nama ?? "Kelas tidak ditemukan",
        praktikumNama: praktikumData?.nama ?? "Praktikum tidak ditemukan",
        asistenNama: (kelasData?.asistenUids ?? [])
          .map((uid) => asprakMap.get(uid))
          .filter((nama): nama is string => Boolean(nama?.trim())),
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
      return (
        tanggalJadwal(a.tanggal, a.jamMulai).getTime() -
        tanggalJadwal(b.tanggal, b.jamMulai).getTime()
      );
    });

  const jadwalMap = new Map(jadwal.map((item) => [item.id, item]));

  const sesiAktif: SesiDashboard[] = sesi
    .filter((item) => item.status === "dibuka")
    .map((item) => {
      const jadwalData = jadwalMap.get(item.jadwalId);
      const kelasData = kelasMap.get(item.kelasId);
      const praktikumData = kelasData
        ? praktikumMap.get(kelasData.praktikumId)
        : undefined;

      return {
        id: item.id,
        jadwalId: item.jadwalId,
        kelasId: item.kelasId,
        kelasNama: kelasData?.nama ?? "Kelas tidak ditemukan",
        praktikumNama: praktikumData?.nama ?? "Praktikum tidak ditemukan",
        lokasi: jadwalData?.lokasi ?? "Lokasi tidak tersedia",
        tanggal: jadwalData?.tanggal ?? "",
        jamMulai: jadwalData?.jamMulai ?? "",
        jamSelesai: jadwalData?.jamSelesai ?? "",
        asistenNama: (kelasData?.asistenUids ?? [])
          .map((uid) => asprakMap.get(uid))
          .filter((nama): nama is string => Boolean(nama?.trim())),
        status: item.status,
        pertemuanKe: jadwalData?.pertemuanKe ?? 0,
      };
    });

  const riwayatPembayaran: PembayaranDashboard[] = tagihan
    .filter((item) => item.status === "lunas")
    .map((item) => {
      const praktikumData = praktikumMap.get(item.praktikumId);

      return {
        id: item.id,
        praktikumNama: praktikumData?.nama ?? "Praktikum tidak ditemukan",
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
    jumlahAsprak: asprak.length,
    jumlahPraktikan: praktikanUids.size,

    jadwalBerlangsung: jadwalDashboard.filter(
      (item) => item.status === "berlangsung",
    ),

    jadwalMendatang: jadwalDashboard.filter(
      (item) => item.status === "akan_datang",
    ),

    riwayatAktivitas: jadwalDashboard.filter(
      (item) => item.status === "selesai",
    ),

    sesiAktif,
    riwayatPembayaran,
  };
}

function pantauDokumenDenganId<T extends object>(
  namaKoleksi: string,
  field: string,
  ids: string[],
  onData: (data: WithId<T>[]) => void,
  onError: FirestoreListenerError,
): () => void {
  const unikIds = Array.from(new Set(ids)).filter(Boolean);
  if (unikIds.length === 0) {
    onData([]);
    return () => {};
  }

  const laporkanError = (error: Parameters<FirestoreListenerError>[0]) => {
    console.error(`[ERROR DASHBOARD: ${namaKoleksi}.${field}]`, error);
    onError(error);
  };

  // Gunakan equality `==` per ID karena Firestore Security Rules tidak mendukung
  // `get()` berbasis `resource.data` pada query operator `in`.
  const dataPerId = new Map<string, WithId<T>[]>();
  const berhenti = unikIds.map((id) =>
    listenCollection<T>(
      query(
        collection(rnDb, namaKoleksi) as CollectionReference<T, T>,
        where(field, "==", id),
      ),
      (data) => {
        dataPerId.set(id, data);
        onData([...dataPerId.values()].flat());
      },
      laporkanError,
    ),
  );

  return () => berhenti.forEach((stop) => stop());
}

export function pantauDashboardAslab(
  uid: string,
  periode: PeriodeDashboard,
  onValue: (data: DashboardAslabData) => void,
  onError: FirestoreListenerError,
): () => void {
  let praktikum: WithId<PraktikumDoc>[] = [];
  let kelas: WithId<KelasDoc>[] = [];
  let asprak: WithId<UserProfile>[] = [];
  let asprakLoaded = false;
  let jadwal: WithId<JadwalDoc>[] = [];
  let sesi: WithId<SesiDoc>[] = [];
  let tagihan: WithId<TagihanDoc>[] = [];
  let kelasIdsAktif = "";
  let praktikumIdsAktif = "";
  let berhentiKelasTagihan: (() => void)[] = [];
  let berhentiJadwalSesi: (() => void)[] = [];

  const emit = () => {
    if (!asprakLoaded) return;

    onValue(
      buatDashboard(praktikum, kelas, asprak, jadwal, sesi, tagihan, periode),
    );
  };

  const unsubscribeAsprak = listenCollection<UserProfile>(
    query(
      collection(rnDb, "users") as CollectionReference<
        UserProfile,
        UserProfile
      >,
      where("role", "in", ["asprak", "asisten"]),
    ),
    (data) => {
      asprak = data;
      asprakLoaded = true;
      emit();
    },
    onError,
  );

  const stopJadwalSesi = () => {
    berhentiJadwalSesi.forEach((stop) => stop());
    berhentiJadwalSesi = [];
    kelasIdsAktif = "";
    jadwal = [];
    sesi = [];
  };

  const stopKelasTagihan = () => {
    berhentiKelasTagihan.forEach((stop) => stop());
    berhentiKelasTagihan = [];
    stopJadwalSesi();
    kelas = [];
    tagihan = [];
  };

  const unsubscribePraktikum = listenCollection<PraktikumDoc>(
    query(
      collection(rnDb, "praktikum") as CollectionReference<
        PraktikumDoc,
        PraktikumDoc
      >,
      where("aslabUids", "array-contains", uid),
    ),
    (data) => {
      praktikum = data;
      const ids = data.map((item) => item.id).sort();
      const scope = ids.join("|");
      if (scope !== praktikumIdsAktif) {
        stopKelasTagihan();
        praktikumIdsAktif = scope;
        const praktikumIds = ids;
        berhentiKelasTagihan = [
          pantauDokumenDenganId<KelasDoc>(
            "kelas",
            "praktikumId",
            praktikumIds,
            (kelasBaru) => {
              kelas = kelasBaru;
              const kelasIds = kelasBaru.map((item) => item.id).sort();
              const kelasScope = kelasIds.join("|");
              if (kelasScope !== kelasIdsAktif) {
                stopJadwalSesi();
                kelasIdsAktif = kelasScope;
                berhentiJadwalSesi = [
                  pantauDokumenDenganId<JadwalDoc>(
                    "jadwal",
                    "kelasId",
                    kelasIds,
                    (dataJadwal) => {
                      jadwal = dataJadwal;
                      emit();
                    },
                    onError,
                  ),
                  pantauDokumenDenganId<SesiDoc>(
                    "sesi",
                    "kelasId",
                    kelasIds,
                    (dataSesi) => {
                      sesi = dataSesi;
                      emit();
                    },
                    onError,
                  ),
                ];
              }
              emit();
            },
            onError,
          ),
          pantauDokumenDenganId<TagihanDoc>(
            "tagihan",
            "praktikumId",
            praktikumIds,
            (dataTagihan) => {
              tagihan = dataTagihan;
              emit();
            },
            onError,
          ),
        ];
      }
      emit();
    },
    (error) => {
      console.error("[ERROR DASHBOARD: praktikum.aslabUids]", {
        error,
        firebaseProjectId: rnDb.app.options.projectId,
        authUserPresent: Boolean(rnAuth.currentUser),
        listenerUidMatchesAuth: rnAuth.currentUser?.uid === uid,
      });
      onError(error);
    },
  );

  return () => {
    unsubscribePraktikum();
    unsubscribeAsprak();
    stopKelasTagihan();
    praktikumIdsAktif = "";
  };
}
