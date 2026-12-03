import { router, useLocalSearchParams, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BannerJaringanOffline } from '@/components/praktikan/BannerKondisiPresensi';
import {
  ambilNamaPraktikum,
  formatJamPresensi,
  formatRentangJam,
  formatTanggalIndonesia,
  formatWaktuLengkapWib,
  usePraktikanStore,
  type Praktikum,
  type Presensi,
  type Role,
  type Sesi,
  type SesiStatus,
  type User,
} from '@/components/praktikan/praktikanStore';
import InfoModal from '@/components/ui/InfoModal';
import HeaderPages from '@/components/ui/HeaderPages';
import { colors } from '@/constants/theme';
import type { KategoriFinalIzin } from '@/data/firestoreType';
import type {
  Pembayaran,
  StatusPembayaran,
  Tagihan,
} from '@/data/pembayaran';
import { usePembayaran } from '@/hooks/usePembayaran';
import { useTagihan } from '@/hooks/useTagihan';
import { hitungDenda } from '@/services/backend';
import { buatTransaksi } from '@/services/pembayaran';

export type { Praktikum, Presensi, Role, Sesi, SesiStatus, User };

type StatusKehadiranRiwayat = 'hadir' | 'izin_diterima' | 'tidak_hadir';
type SegmenRiwayat = 'semua' | 'hadir' | 'tidak_hadir' | 'pembayaran';

type ItemRiwayatSesi = {
  sesi: Sesi;
  namaPraktikum: string;
  statusKehadiran: StatusKehadiranRiwayat;
  waktuPresensi?: string;
  terlambat?: boolean;
  menitTerlambat?: number;
  kategoriFinalIzin?: KategoriFinalIzin;
  statusIzinMentah?: 'menunggu' | 'diterima' | 'ditolak';
  catatanIzin?: string;
};

const OPSI_SEGMEN: { key: SegmenRiwayat; label: string }[] = [
  { key: 'semua', label: 'Semua' },
  { key: 'hadir', label: 'Hadir' },
  { key: 'tidak_hadir', label: 'Tidak hadir' },
  { key: 'pembayaran', label: 'Pembayaran' },
];

const LABEL_SEGMEN: Record<SegmenRiwayat, string> = {
  semua: 'Semua',
  hadir: 'Hadir',
  tidak_hadir: 'Tidak hadir',
  pembayaran: 'Pembayaran',
};

const LABEL_STATUS_PEMBAYARAN: Record<StatusPembayaran, string> = {
  pending: 'Menunggu Pembayaran',
  success: 'Berhasil (Lunas)',
  failed: 'Gagal / Kedaluwarsa',
};

function formatRupiah(nominal: number): string {
  try {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(nominal);
  } catch {
    return `Rp ${Math.round(nominal).toLocaleString('id-ID')}`;
  }
}

function konversiTsKeMillis(nilai: unknown): number {
  if (!nilai) return 0;
  if (nilai instanceof Date) return nilai.getTime();
  if (
    typeof nilai === 'object' &&
    nilai !== null &&
    'toMillis' in nilai &&
    typeof (nilai as { toMillis?: () => number }).toMillis === 'function'
  ) {
    return (nilai as { toMillis: () => number }).toMillis();
  }
  if (
    typeof nilai === 'object' &&
    nilai !== null &&
    'seconds' in nilai &&
    typeof (nilai as { seconds?: number }).seconds === 'number'
  ) {
    return (nilai as { seconds: number }).seconds * 1000;
  }
  if (typeof nilai === 'string' || typeof nilai === 'number') {
    const parsed = Date.parse(String(nilai));
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function formatTsWib(nilai: unknown): string {
  const ms = konversiTsKeMillis(nilai);
  if (ms <= 0) return '-';
  return formatWaktuLengkapWib(new Date(ms).toISOString());
}

function terjemahkanErrorPembayaran(err: unknown): string {
  const pesan = ((err as { message?: string })?.message ?? '').toLowerCase();
  if (pesan.includes('409')) {
    return 'Tagihan denda ini sudah tercatat lunas.';
  }
  if (pesan.includes('404')) {
    return 'Data tagihan tidak ditemukan di server.';
  }
  if (pesan.includes('401') || pesan.includes('403')) {
    return 'Sesi akun tidak memiliki akses ke tagihan ini. Silakan masuk ulang.';
  }
  if (
    pesan.includes('network') ||
    pesan.includes('failed to fetch') ||
    pesan.includes('offline')
  ) {
    return 'Tidak dapat menghubungi server pembayaran. Periksa koneksi internet lalu coba lagi.';
  }
  return 'Gagal menyiapkan halaman pembayaran Midtrans. Silakan coba beberapa saat lagi.';
}

function bersihkanPesanJaringan(pesan: string | null): string | null {
  if (!pesan) return null;
  if (pesan.toLowerCase().includes('unavailable')) {
    return 'Perangkat sedang offline atau jaringan tidak stabil. Periksa koneksi internet lalu tekan Coba Lagi.';
  }
  return pesan.replace(/\s*\([^)]*\)\.?$/, '.');
}

function cariJudulTagihan(
  tagihan: Tagihan | undefined,
  sesiList: Sesi[],
  praktikumList: Praktikum[],
): { judul: string; subJudul: string } {
  if (!tagihan) {
    return { judul: 'Pembayaran Denda Praktikum', subJudul: 'Transaksi denda' };
  }
  const sesiCocok = sesiList.find((item) => item.id === tagihan.sesiId);
  if (sesiCocok) {
    const namaPrak = ambilNamaPraktikum(
      praktikumList,
      sesiCocok.praktikumId,
      sesiCocok.namaPraktikum,
    );
    return {
      judul: `${namaPrak} · Pert. ${sesiCocok.pertemuanKe}`,
      subJudul: `Kelas ${sesiCocok.kelas} · ${formatTanggalIndonesia(sesiCocok.tanggal)}`,
    };
  }
  const prakCocok = praktikumList.find(
    (item) => item.id === tagihan.praktikumId,
  );
  return {
    judul: prakCocok?.nama ?? 'Praktikum',
    subJudul: `Sesi ${tagihan.sesiId}`,
  };
}

function SegmenChip({
  label,
  badgeCount,
  selected,
  onPress,
}: {
  label: string;
  badgeCount?: number;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.segmenChip,
        selected && styles.segmenChipSelected,
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.segmenChipText,
          selected && styles.segmenChipTextSelected,
        ]}
      >
        {label}
      </Text>
      {typeof badgeCount === 'number' && badgeCount > 0 ? (
        <View
          style={[
            styles.segmenCountPill,
            selected && styles.segmenCountPillSelected,
          ]}
        >
          <Text
            style={[
              styles.segmenCountText,
              selected && styles.segmenCountTextSelected,
            ]}
          >
            {badgeCount}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function AttendanceBadges({ item }: { item: ItemRiwayatSesi }) {
  const {
    statusKehadiran,
    waktuPresensi,
    terlambat,
    menitTerlambat,
    kategoriFinalIzin,
    statusIzinMentah,
    catatanIzin,
  } = item;

  if (statusKehadiran === 'hadir') {
    const jam = waktuPresensi ? formatJamPresensi(waktuPresensi) : '';
    const labelTerlambat =
      typeof menitTerlambat === 'number' && menitTerlambat > 0
        ? `Terlambat ${menitTerlambat} m`
        : 'Terlambat';

    return (
      <View style={styles.badgesWrapRow}>
        <View style={styles.badgeHadir}>
          <Text style={styles.badgeHadirText}>Hadir</Text>
        </View>
        {catatanIzin ? (
          <Text style={styles.subStatusNote}>
            {kategoriFinalIzin === 'sakit' ? 'Izin sakit disetujui' : 'Izin disetujui'}
          </Text>
        ) : null}
        {terlambat === true ? (
          <View style={styles.badgeTerlambat}>
            <Text style={styles.badgeTerlambatText}>{labelTerlambat}</Text>
          </View>
        ) : terlambat === false ? (
          <Text style={styles.tepatWaktuText}>Tepat waktu</Text>
        ) : null}
        {jam && jam !== '-' ? (
          <Text style={styles.waktuHadirText}>{jam} WIB</Text>
        ) : null}
      </View>
    );
  }

  if (statusKehadiran === 'izin_diterima') {
    const labelIzin =
      kategoriFinalIzin === 'sakit' ? 'Sakit Disetujui' : 'Izin Disetujui';
    return (
      <View style={styles.badgesWrapRow}>
        <View style={styles.badgeIzin}>
          <Text style={styles.badgeIzinText}>{labelIzin}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.badgesWrapRow}>
      <View style={styles.badgeTidakHadir}>
        <Text style={styles.badgeTidakHadirText}>Tidak hadir</Text>
      </View>
      {statusIzinMentah === 'ditolak' ? (
        <Text style={styles.subStatusNote}>Izin ditolak</Text>
      ) : statusIzinMentah === 'menunggu' ? (
        <Text style={styles.subStatusNote}>Izin belum diputuskan</Text>
      ) : null}
    </View>
  );
}

function RiwayatKehadiranCard({
  item,
  onPress,
}: {
  item: ItemRiwayatSesi;
  onPress: () => void;
}) {
  const { sesi, namaPraktikum } = item;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Buka detail ${namaPraktikum} pertemuan ${sesi.pertemuanKe}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTopRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.courseTitle}>
            {namaPraktikum} · Pert. {sesi.pertemuanKe}
          </Text>
          <Text style={styles.sessionSubMeta}>
            Kelas {sesi.kelas} · {sesi.lab}
          </Text>
        </View>
        <Text style={styles.dateLabel}>
          {formatTanggalIndonesia(sesi.tanggal)}
        </Text>
      </View>

      <View style={styles.divider} />

      <View style={styles.cardBottomRow}>
        <AttendanceBadges item={item} />
        <Text style={styles.scheduleClockText}>
          {formatRentangJam(sesi.jamMulai, sesi.jamSelesai)}
        </Text>
      </View>
      {item.catatanIzin ? (
        <Text style={styles.subStatusNote}>Catatan izin: {item.catatanIzin}</Text>
      ) : null}
    </Pressable>
  );
}

function StatusPembayaranBadge({ status }: { status: StatusPembayaran }) {
  return (
    <View
      style={[
        styles.payStatusBadge,
        status === 'success' && styles.payStatusSuccess,
        status === 'pending' && styles.payStatusPending,
        status === 'failed' && styles.payStatusFailed,
      ]}
    >
      <Text
        style={[
          styles.payStatusText,
          status === 'success' && styles.payStatusTextSuccess,
          status === 'pending' && styles.payStatusTextPending,
          status === 'failed' && styles.payStatusTextFailed,
        ]}
      >
        {LABEL_STATUS_PEMBAYARAN[status]}
      </Text>
    </View>
  );
}

function EmptyKehadiranState({
  segmen,
  onResetSegmen,
}: {
  segmen: Exclude<SegmenRiwayat, 'pembayaran'>;
  onResetSegmen: () => void;
}) {
  return (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>Belum ada riwayat kehadiran</Text>
      <Text style={styles.emptyBody}>
        {segmen === 'semua'
          ? 'Riwayat kehadiran, keterlambatan, dan izin akan tampil setelah sesi praktikum diikuti atau ditutup.'
          : `Tidak ditemukan catatan sesi pada kategori "${LABEL_SEGMEN[segmen]}".`}
      </Text>
      {segmen !== 'semua' ? (
        <Pressable
          accessibilityRole="button"
          onPress={onResetSegmen}
          style={({ pressed }) => [
            styles.secondaryButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.secondaryButtonText}>Lihat Semua Riwayat</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function RiwayatKehadiranScreen() {
  const {
    currentUser,
    isAuthenticated,
    isLoading: loadingStore,
    error: errorStore,
    praktikum,
    sesi,
    presensi,
    pengajuanIzinMap,
    muatUlangData,
  } = usePraktikanStore();

  const params = useLocalSearchParams<{ tab?: string | string[] }>();
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const paramTab = rawTab?.trim().toLowerCase() ?? '';

  const [navState, setNavState] = useState<{
    lastTabParam: string;
    segmen: SegmenRiwayat;
  }>(() => ({
    lastTabParam: paramTab,
    segmen: paramTab === 'pembayaran' ? 'pembayaran' : 'semua',
  }));

  const segmenAktif: SegmenRiwayat =
    paramTab !== navState.lastTabParam && paramTab === 'pembayaran'
      ? 'pembayaran'
      : navState.segmen;

  const pilihSegmen = (segmenBaru: SegmenRiwayat) => {
    setNavState({ lastTabParam: paramTab, segmen: segmenBaru });
  };

  const uidAktif = currentUser.id;
  const {
    data: daftarTagihan,
    loading: loadingTagihan,
    error: errorTagihan,
  } = useTagihan(uidAktif || null);
  const {
    data: daftarPembayaran,
    loading: loadingPembayaran,
    error: errorPembayaran,
  } = usePembayaran({ uid: uidAktif || null });

  const [sedangMembuatTransaksiId, setSedangMembuatTransaksiId] = useState<
    string | null
  >(null);
  const [modalPesanBayar, setModalPesanBayar] = useState<{
    judul: string;
    isi: string;
  } | null>(null);

  const presensiDipicuDendaRef = useRef<Set<string>>(new Set());

  // Mitigasi R1 (PRD4.md): panggil ulang idempoten `hitungDenda` untuk presensi
  // yang belum diproses server (`terlambat === undefined`) saat Riwayat dibuka.
  useEffect(() => {
    if (!uidAktif) return;
    for (const item of presensi) {
      if (item.userId !== uidAktif || typeof item.terlambat === 'boolean') {
        continue;
      }
      const kunci = `${item.sesiId}_${uidAktif}`;
      if (presensiDipicuDendaRef.current.has(kunci)) {
        continue;
      }
      presensiDipicuDendaRef.current.add(kunci);
      void hitungDenda(kunci);
    }
  }, [presensi, uidAktif]);

  const petaPresensiSaya = useMemo(() => {
    const map = new Map<string, Presensi>();
    for (const item of presensi) {
      if (item.userId === uidAktif) {
        map.set(item.sesiId, item);
      }
    }
    return map;
  }, [presensi, uidAktif]);

  const semuaRiwayat = useMemo<ItemRiwayatSesi[]>(() => {
    const hasil: ItemRiwayatSesi[] = [];

    for (const itemSesi of sesi) {
      if (itemSesi.status === 'belum_dibuka') {
        continue;
      }

      const catatanPresensi = petaPresensiSaya.get(itemSesi.id);
      const catatanIzin = pengajuanIzinMap[itemSesi.id];
      const namaPrak = ambilNamaPraktikum(
        praktikum,
        itemSesi.praktikumId,
        itemSesi.namaPraktikum,
      );

      if (catatanPresensi) {
        hasil.push({
          sesi: itemSesi,
          namaPraktikum: namaPrak,
          statusKehadiran: 'hadir',
          waktuPresensi: catatanPresensi.waktu,
          terlambat: catatanPresensi.terlambat,
          menitTerlambat: catatanPresensi.menitTerlambat,
        });
      } else if (catatanIzin?.status === 'diterima') {
        hasil.push({
          sesi: itemSesi,
          namaPraktikum: namaPrak,
          statusKehadiran: 'hadir',
          kategoriFinalIzin: catatanIzin.kategoriFinal,
          statusIzinMentah: catatanIzin.status,
          catatanIzin: catatanIzin.alasan,
        });
      } else if (itemSesi.status === 'ditutup') {
        hasil.push({
          sesi: itemSesi,
          namaPraktikum: namaPrak,
          statusKehadiran: 'tidak_hadir',
          statusIzinMentah: catatanIzin?.status,
        });
      }
    }

    return hasil.sort((a, b) =>
      `${b.sesi.tanggal}T${b.sesi.jamMulai}`.localeCompare(
        `${a.sesi.tanggal}T${a.sesi.jamMulai}`,
      ),
    );
  }, [pengajuanIzinMap, petaPresensiSaya, praktikum, sesi]);

  const daftarKehadiranTampil = useMemo(() => {
    if (segmenAktif === 'pembayaran' || segmenAktif === 'semua') {
      return semuaRiwayat;
    }
    if (segmenAktif === 'hadir') {
      return semuaRiwayat.filter((item) => item.statusKehadiran === 'hadir');
    }
    return semuaRiwayat.filter(
      (item) => item.statusKehadiran === 'tidak_hadir',
    );
  }, [segmenAktif, semuaRiwayat]);

  const statistikKehadiran = useMemo(() => {
    let hadir = 0;
    let terlambat = 0;
    let izinSakit = 0;
    let tidakHadir = 0;
    for (const item of semuaRiwayat) {
      if (item.statusKehadiran === 'hadir') {
        hadir += 1;
        if (item.terlambat === true) terlambat += 1;
        if (item.catatanIzin) izinSakit += 1;
      } else if (item.statusKehadiran === 'izin_diterima') {
        izinSakit += 1;
      } else {
        tidakHadir += 1;
      }
    }
    const total = semuaRiwayat.length;
    const persentase = total > 0 ? Math.round((hadir / total) * 100) : 0;
    return { hadir, terlambat, izinSakit, tidakHadir, total, persentase };
  }, [semuaRiwayat]);

  const tagihanById = useMemo(() => {
    const map = new Map<string, Tagihan>();
    for (const t of daftarTagihan) {
      map.set(t.id, t);
    }
    return map;
  }, [daftarTagihan]);

  const daftarPembayaranTerurut = useMemo(() => {
    return [...daftarPembayaran].sort((a, b) => {
      const waktuA = Math.max(
        konversiTsKeMillis(a.updatedAt),
        konversiTsKeMillis(a.createdAt),
      );
      const waktuB = Math.max(
        konversiTsKeMillis(b.updatedAt),
        konversiTsKeMillis(b.createdAt),
      );
      return waktuB - waktuA;
    });
  }, [daftarPembayaran]);

  const pembayaranTerbaruPerTagihan = useMemo(() => {
    const map = new Map<string, Pembayaran>();
    for (const bayar of daftarPembayaranTerurut) {
      if (!map.has(bayar.tagihanId)) {
        map.set(bayar.tagihanId, bayar);
      }
    }
    return map;
  }, [daftarPembayaranTerurut]);

  const tagihanMenunggu = useMemo(() => {
    return [...daftarTagihan]
      .filter((item) => item.status === 'belum_dibayar')
      .sort(
        (a, b) =>
          konversiTsKeMillis(b.createdAt) - konversiTsKeMillis(a.createdAt),
      );
  }, [daftarTagihan]);

  const tagihanLunas = useMemo(() => {
    return [...daftarTagihan]
      .filter((item) => item.status === 'lunas')
      .sort(
        (a, b) =>
          konversiTsKeMillis(b.paidAt ?? b.createdAt) -
          konversiTsKeMillis(a.paidAt ?? a.createdAt),
      );
  }, [daftarTagihan]);

  const tagihanLunasTanpaTransaksi = useMemo(() => {
    const idBertransaksi = new Set(
      daftarPembayaran.map((item) => item.tagihanId),
    );
    return tagihanLunas.filter((item) => !idBertransaksi.has(item.id));
  }, [daftarPembayaran, tagihanLunas]);

  const totalNominalMenunggu = useMemo(
    () => tagihanMenunggu.reduce((sum, item) => sum + item.nominal, 0),
    [tagihanMenunggu],
  );

  const bukaDetailSesi = (sesiId: string) => {
    router.push({
      pathname: '/praktikan/detail-sesi',
      params: { sesiId },
    });
  };

  const kembaliKeBeranda = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/praktikan/beranda' as Href);
  };

  const handleBayarTagihan = async (tagihan: Tagihan) => {
    if (sedangMembuatTransaksiId) return;

    setSedangMembuatTransaksiId(tagihan.id);
    try {
      const hasil = await buatTransaksi(tagihan.id);
      const transaksiTerakhir = pembayaranTerbaruPerTagihan.get(tagihan.id);
      const urlTujuan =
        hasil?.redirectUrl?.trim() ||
        (transaksiTerakhir?.status === 'pending'
          ? transaksiTerakhir.redirectUrl?.trim()
          : '');

      if (!urlTujuan) {
        setModalPesanBayar({
          judul: 'Layanan Pembayaran Belum Siap',
          isi: 'Endpoint pembayaran belum terkonfigurasi (EXPO_PUBLIC_BACKEND_URL belum diatur). Status tagihan tetap tersimpan aman di Firestore.',
        });
        return;
      }

      await WebBrowser.openBrowserAsync(urlTujuan, {
        toolbarColor: colors.bg,
        controlsColor: colors.primary,
        showTitle: true,
      });
    } catch (err) {
      setModalPesanBayar({
        judul: 'Tidak Dapat Membuka Pembayaran',
        isi: terjemahkanErrorPembayaran(err),
      });
    } finally {
      setSedangMembuatTransaksiId(null);
    }
  };

  const pesanErrorGabungan = useMemo(() => {
    if (errorStore) return bersihkanPesanJaringan(errorStore);
    if (segmenAktif === 'pembayaran' && (errorTagihan || errorPembayaran)) {
      return bersihkanPesanJaringan(
        errorTagihan?.message ??
          errorPembayaran?.message ??
          'Gagal memuat data pembayaran dari Cloud Firestore.',
      );
    }
    return null;
  }, [errorPembayaran, errorStore, errorTagihan, segmenAktif]);

  const sedangMemuatSegmenBayar = loadingTagihan || loadingPembayaran;

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <HeaderPages title="Riwayat Kehadiran" onBackPress={kembaliKeBeranda} />
        <View style={styles.stateWrapper}>
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Akun Belum Masuk</Text>
            <Text style={styles.emptyBody}>
              Silakan masuk menggunakan akun Praktikan terlebih dahulu untuk
              melihat riwayat kehadiran dan pembayaran denda.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/login' as Href)}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryButtonText}>Ke Halaman Masuk</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const headerKonten = (
    <View style={styles.headerContainer}>
      <View style={styles.titleSection}>
        <Text style={styles.studentIdentity}>
          {currentUser.nama || 'Praktikan'}
          {currentUser.nim ? ` · NIM ${currentUser.nim}` : ''}
        </Text>
      </View>

      {pesanErrorGabungan ? (
        <BannerJaringanOffline
          pesan={pesanErrorGabungan}
          sedangMemuat={loadingStore || sedangMemuatSegmenBayar}
          onCobaLagi={muatUlangData}
        />
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.segmenRow}
      >
        {OPSI_SEGMEN.map((opsi) => (
          <SegmenChip
            key={opsi.key}
            label={opsi.label}
            badgeCount={
              opsi.key === 'pembayaran' ? tagihanMenunggu.length : undefined
            }
            selected={segmenAktif === opsi.key}
            onPress={() => pilihSegmen(opsi.key)}
          />
        ))}
      </ScrollView>

      {segmenAktif !== 'pembayaran' ? (
        <View style={styles.summaryCard}>
          <View style={styles.summaryHeaderRow}>
            <Text style={styles.summaryTitle}>
              Hadir {statistikKehadiran.hadir} dari {statistikKehadiran.total}{' '}
              sesi
            </Text>
            <Text style={styles.summaryPercentage}>
              {statistikKehadiran.persentase}%
            </Text>
          </View>

          <View
            accessibilityRole="progressbar"
            accessibilityValue={{
              min: 0,
              max: 100,
              now: statistikKehadiran.persentase,
            }}
            style={styles.progressTrack}
          >
            <View
              style={[
                styles.progressFill,
                { width: `${statistikKehadiran.persentase}%` },
              ]}
            />
          </View>

          <View style={styles.summaryStatsRow}>
            <Text style={styles.statText}>
              {statistikKehadiran.hadir} Hadir
            </Text>
            <Text style={styles.statSeparator}>·</Text>
            <Text style={styles.statTextAlert}>
              {statistikKehadiran.terlambat} Terlambat
            </Text>
            <Text style={styles.statSeparator}>·</Text>
            <Text style={styles.statText}>
              {statistikKehadiran.izinSakit} Hadir berizin
            </Text>
            <Text style={styles.statSeparator}>·</Text>
            <Text style={styles.statText}>
              {statistikKehadiran.tidakHadir} Tidak hadir
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );

  if (segmenAktif === 'pembayaran') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <HeaderPages title="Riwayat Kehadiran" onBackPress={kembaliKeBeranda} />
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
        >
          {headerKonten}

          <View style={styles.summaryCard}>
            <View style={styles.summaryHeaderRow}>
              <Text style={styles.summaryTitle}>Tagihan Denda Menunggu</Text>
              <Text style={styles.summaryPercentage}>
                {formatRupiah(totalNominalMenunggu)}
              </Text>
            </View>
            <Text style={styles.paySummarySub}>
              {tagihanMenunggu.length} menunggu pembayaran ·{' '}
              {tagihanLunas.length} tagihan lunas. Pembayaran diproses via
              Midtrans Sandbox dan tidak mengubah status kehadiran.
            </Text>
          </View>

          {sedangMemuatSegmenBayar ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.emptyTitle}>Memuat data pembayaran...</Text>
              <Text style={styles.emptyBody}>
                Menyinkronkan tagihan denda dan status transaksi secara
                real-time.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Tagihan Menunggu</Text>
                  <Text style={styles.sectionCount}>
                    {tagihanMenunggu.length} tagihan
                  </Text>
                </View>

                {tagihanMenunggu.length === 0 ? (
                  <View style={styles.cleanNoticeCard}>
                    <Text style={styles.cleanNoticeTitle}>
                      Tidak ada tagihan menunggu
                    </Text>
                    <Text style={styles.cleanNoticeBody}>
                      Seluruh kewajiban denda keterlambatan kamu saat ini sudah
                      bersih.
                    </Text>
                  </View>
                ) : (
                  tagihanMenunggu.map((tagihan) => {
                    const infoSesi = cariJudulTagihan(
                      tagihan,
                      sesi,
                      praktikum,
                    );
                    const percobaanTerakhir = pembayaranTerbaruPerTagihan.get(
                      tagihan.id,
                    );
                    const sedangProsesIni =
                      sedangMembuatTransaksiId === tagihan.id;
                    const nonaktifTombol = Boolean(sedangMembuatTransaksiId);

                    const labelTombolBayar =
                      percobaanTerakhir?.status === 'pending'
                        ? 'Lanjutkan Pembayaran'
                        : percobaanTerakhir?.status === 'failed'
                          ? 'Ulangi Pembayaran'
                          : 'Bayar Sekarang';

                    return (
                      <View key={tagihan.id} style={styles.tagihanCard}>
                        <View style={styles.cardTopRow}>
                          <View style={styles.titleBlock}>
                            <Text style={styles.courseTitle}>
                              {infoSesi.judul}
                            </Text>
                            <Text style={styles.sessionSubMeta}>
                              {infoSesi.subJudul}
                            </Text>
                          </View>
                          <Text style={styles.nominalTagihanText}>
                            {formatRupiah(tagihan.nominal)}
                          </Text>
                        </View>

                        <View style={styles.divider} />

                        <View style={styles.tagihanMetaGroup}>
                          <Text style={styles.tagihanMetaText}>
                            Keterlambatan: {tagihan.menitTerlambat} menit
                          </Text>
                          <Text style={styles.tagihanMetaSub}>
                            Dibuat: {formatTsWib(tagihan.createdAt)}
                          </Text>
                        </View>

                        {percobaanTerakhir ? (
                          <View style={styles.lastAttemptBox}>
                            <StatusPembayaranBadge
                              status={percobaanTerakhir.status}
                            />
                            <Text style={styles.lastAttemptHint}>
                              {percobaanTerakhir.status === 'pending'
                                ? 'Selesaikan pembayaran di Midtrans; status akan berubah otomatis setelah diverifikasi server.'
                                : percobaanTerakhir.status === 'failed'
                                  ? 'Transaksi sebelumnya gagal atau kedaluwarsa. Tekan Ulangi Pembayaran untuk membuat transaksi baru.'
                                  : 'Pembayaran telah diterima.'}
                            </Text>
                          </View>
                        ) : null}

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${labelTombolBayar} sebesar ${formatRupiah(tagihan.nominal)} untuk ${infoSesi.judul}`}
                          accessibilityState={{ disabled: nonaktifTombol }}
                          disabled={nonaktifTombol}
                          onPress={() => void handleBayarTagihan(tagihan)}
                          style={({ pressed }) => [
                            styles.primaryButton,
                            styles.fullWidthButton,
                            nonaktifTombol && styles.disabledButton,
                            pressed && !nonaktifTombol && styles.pressed,
                          ]}
                        >
                          {sedangProsesIni ? (
                            <ActivityIndicator
                              size="small"
                              color={colors.surface}
                            />
                          ) : (
                            <Text
                              style={[
                                styles.primaryButtonText,
                                nonaktifTombol && styles.disabledButtonText,
                              ]}
                            >
                              {labelTombolBayar}
                            </Text>
                          )}
                        </Pressable>
                      </View>
                    );
                  })
                )}
              </View>

              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Riwayat Transaksi</Text>
                  <Text style={styles.sectionCount}>
                    {daftarPembayaranTerurut.length +
                      tagihanLunasTanpaTransaksi.length}{' '}
                    data
                  </Text>
                </View>

                {daftarPembayaranTerurut.length === 0 &&
                tagihanLunasTanpaTransaksi.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyTitle}>
                      Belum ada riwayat transaksi
                    </Text>
                    <Text style={styles.emptyBody}>
                      Catatan pembayaran denda beserta status verifikasi
                      Midtrans (pending, berhasil, atau gagal) akan tersimpan di
                      sini.
                    </Text>
                  </View>
                ) : (
                  <>
                    {daftarPembayaranTerurut.map((bayar) => {
                      const tagihanTerkait = tagihanById.get(bayar.tagihanId);
                      const infoSesi = cariJudulTagihan(
                        tagihanTerkait,
                        sesi,
                        praktikum,
                      );
                      const waktuTampil = formatTsWib(
                        bayar.paidAt ?? bayar.updatedAt ?? bayar.createdAt,
                      );

                      return (
                        <View key={bayar.id} style={styles.card}>
                          <View style={styles.cardTopRow}>
                            <View style={styles.titleBlock}>
                              <Text style={styles.courseTitle}>
                                {infoSesi.judul}
                              </Text>
                              <Text style={styles.sessionSubMeta}>
                                ID Pesanan: {bayar.id}
                              </Text>
                            </View>
                            <Text style={styles.nominalHistoryText}>
                              {formatRupiah(bayar.nominal)}
                            </Text>
                          </View>

                          <View style={styles.divider} />

                          <View style={styles.txBottomRow}>
                            <StatusPembayaranBadge status={bayar.status} />
                            <Text style={styles.txTimeText}>
                              {bayar.metode ? `${bayar.metode} · ` : ''}
                              {waktuTampil}
                            </Text>
                          </View>
                        </View>
                      );
                    })}

                    {tagihanLunasTanpaTransaksi.map((tagihan) => {
                      const infoSesi = cariJudulTagihan(
                        tagihan,
                        sesi,
                        praktikum,
                      );
                      return (
                        <View key={tagihan.id} style={styles.card}>
                          <View style={styles.cardTopRow}>
                            <View style={styles.titleBlock}>
                              <Text style={styles.courseTitle}>
                                {infoSesi.judul}
                              </Text>
                              <Text style={styles.sessionSubMeta}>
                                {infoSesi.subJudul}
                              </Text>
                            </View>
                            <Text style={styles.nominalHistoryText}>
                              {formatRupiah(tagihan.nominal)}
                            </Text>
                          </View>

                          <View style={styles.divider} />

                          <View style={styles.txBottomRow}>
                            <StatusPembayaranBadge status="success" />
                            <Text style={styles.txTimeText}>
                              {formatTsWib(tagihan.paidAt ?? tagihan.createdAt)}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </>
                )}
              </View>
            </>
          )}
        </ScrollView>

        <InfoModal
          visible={Boolean(modalPesanBayar)}
          title={modalPesanBayar?.judul ?? ''}
          message={modalPesanBayar?.isi ?? ''}
          buttonText="Mengerti"
          onClose={() => setModalPesanBayar(null)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <HeaderPages title="Riwayat Kehadiran" onBackPress={kembaliKeBeranda} />
      <FlatList
        data={loadingStore ? [] : daftarKehadiranTampil}
        keyExtractor={(item) => item.sesi.id}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={headerKonten}
        renderItem={({ item }) => (
          <RiwayatKehadiranCard
            item={item}
            onPress={() => bukaDetailSesi(item.sesi.id)}
          />
        )}
        ListEmptyComponent={
          loadingStore ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.emptyTitle}>Memuat riwayat kehadiran...</Text>
              <Text style={styles.emptyBody}>
                Mengambil data presensi dan izin milik akunmu dari Cloud
                Firestore.
              </Text>
            </View>
          ) : (
            <EmptyKehadiranState
              segmen={segmenAktif}
              onResetSegmen={() => pilihSegmen('semua')}
            />
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  flex: {
    flex: 1,
  },
  stateWrapper: {
    flex: 1,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  listContainer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 14,
  },
  headerContainer: {
    gap: 14,
    marginBottom: 2,
  },
  titleSection: {
    gap: 4,
  },
  screenTitle: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 32,
  },
  studentIdentity: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  segmenRow: {
    gap: 8,
  },
  segmenChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmenChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  segmenChipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  segmenChipTextSelected: {
    color: colors.surface,
  },
  segmenCountPill: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmenCountPillSelected: {
    backgroundColor: colors.highlight,
  },
  segmenCountText: {
    color: colors.surface,
    fontSize: 11,
    fontWeight: '800',
  },
  segmenCountTextSelected: {
    color: colors.text,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    gap: 10,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    flex: 1,
  },
  summaryPercentage: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: '800',
  },
  paySummarySub: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  summaryStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  statText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  statTextAlert: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  statSeparator: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  sectionBlock: {
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  sectionCount: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  tagihanCard: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderWidth: 1.5,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleBlock: {
    flex: 1,
    gap: 4,
  },
  courseTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 22,
  },
  sessionSubMeta: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  dateLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  nominalTagihanText: {
    color: colors.primary,
    fontSize: 17,
    fontWeight: '800',
  },
  nominalHistoryText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  cardBottomRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  badgesWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  badgeHadir: {
    backgroundColor: colors.highlight,
    borderColor: colors.text,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeHadirText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  badgeTerlambat: {
    backgroundColor: colors.bg,
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  badgeTerlambatText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  badgeIzin: {
    backgroundColor: colors.highlight,
    borderColor: colors.text,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeIzinText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  badgeTidakHadir: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeTidakHadirText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '800',
  },
  tepatWaktuText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  waktuHadirText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
  },
  subStatusNote: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  scheduleClockText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  tagihanMetaGroup: {
    gap: 3,
  },
  tagihanMetaText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  tagihanMetaSub: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  lastAttemptBox: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  lastAttemptHint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  payStatusBadge: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
  },
  payStatusSuccess: {
    backgroundColor: colors.highlight,
    borderColor: colors.text,
  },
  payStatusPending: {
    backgroundColor: colors.bg,
    borderColor: colors.text,
  },
  payStatusFailed: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  payStatusText: {
    fontSize: 12,
    fontWeight: '800',
  },
  payStatusTextSuccess: {
    color: colors.text,
  },
  payStatusTextPending: {
    color: colors.text,
  },
  payStatusTextFailed: {
    color: colors.surface,
  },
  txBottomRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  txTimeText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  cleanNoticeCard: {
    backgroundColor: colors.highlight,
    borderColor: colors.text,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 4,
  },
  cleanNoticeTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  cleanNoticeBody: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyBody: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  primaryButton: {
    minHeight: 46,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryButton: {
    marginTop: 2,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.bg,
    borderColor: colors.text,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  fullWidthButton: {
    alignSelf: 'stretch',
  },
  disabledButton: {
    backgroundColor: colors.border,
    borderColor: colors.border,
  },
  disabledButtonText: {
    color: colors.textMuted,
  },
  pressed: {
    opacity: 0.85,
  },
});
