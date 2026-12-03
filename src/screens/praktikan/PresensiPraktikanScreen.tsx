import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BannerKondisiPresensi, {
  BannerJaringanOffline,
  type JenisKondisiLokasiPresensi,
} from '@/components/praktikan/BannerKondisiPresensi';
import PetaPratinjauPresensi from '@/components/peta/PetaPratinjauPresensi';
import {
  PresensiInfoModal,
  PresensiSuccessModal,
  type AlasanPenolakanPresensi,
  type DataSuksesPresensi,
} from '@/components/praktikan/PresensiFeedbackModals';
import {
  ambilNamaPraktikum,
  formatJamPresensi,
  formatRentangJam,
  formatTanggalIndonesia,
  simpanPresensiLokalTercatat,
  usePraktikanStore,
} from '@/components/praktikan/praktikanStore';
import { QrPresensiScannerModal } from '@/components/qr';
import { StatusBadgeSesi } from '@/components/sesi';
import { colors } from '@/constants/theme';
import {
  LABORATORIUM_TETAP,
  type LaboratoriumDenganId,
  type LaboratoriumDoc,
} from '@/data/lokasi';
import { useLokasi } from '@/hooks/useLokasi';
import {
  isFirebaseConfigured,
  isNativeFirebaseConfigured,
} from '@/services/firebase';
import {
  firestoreRefs,
  listenDocument,
} from '@/services/firebase/firestore';
import {
  apakahDalamRadiusLab,
  BATAS_AKURASI_PRESENSI_METER,
  kirimPresensi,
} from '@/services/presensi';

const isFirestoreAktif = isFirebaseConfigured || isNativeFirebaseConfigured;
const AKURASI_TIDAK_TERSEDIA_METER = 100_000;
const BATAS_TUNGGU_MEMUAT_GPS_MS = 8_000;

function formatMeter(nilai: number): string {
  if (!Number.isFinite(nilai)) return '-';
  if (nilai >= 1000) {
    return `${(nilai / 1000).toFixed(2)} km`;
  }
  return `${Math.round(nilai)} m`;
}

function cocokkanLabIdDariNama(namaLab?: string): string | undefined {
  if (!namaLab) return undefined;
  const bersih = namaLab.trim().toLowerCase();
  if (!bersih) return undefined;

  const cocokLangsung = LABORATORIUM_TETAP.find(
    (item) =>
      item.id.toLowerCase() === bersih || item.nama.toLowerCase() === bersih,
  );
  if (cocokLangsung) return cocokLangsung.id;

  const kodeSingkat = bersih
    .replace(/^laboratorium\s+/i, '')
    .replace(/^lab\.?\s+/i, '')
    .trim();
  const cocokKode = LABORATORIUM_TETAP.find(
    (item) => item.id.toLowerCase() === `lab-${kodeSingkat}`,
  );
  return cocokKode?.id;
}

function bersihkanPesanJaringan(pesan: string | null): string | null {
  if (!pesan) return null;
  if (pesan.toLowerCase().includes('unavailable')) {
    return 'Perangkat sedang offline atau jaringan tidak stabil. Nyalakan internet lalu tekan Coba Lagi.';
  }
  return pesan.replace(/\s*\([^)]*\)\.?$/, '.');
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

export default function PresensiPraktikanScreen() {
  const {
    currentUser,
    isAuthenticated,
    isLoading,
    error,
    praktikum,
    sesi,
    presensi,
    pengajuanIzinMap,
    muatUlangData,
  } = usePraktikanStore();

  const [sedangMengirim, setSedangMengirim] = useState(false);
  const [memuatLamaAktif, setMemuatLamaAktif] = useState(false);

  const params = useLocalSearchParams<{ sesiId?: string | string[] }>();
  const paramSesiId = Array.isArray(params.sesiId)
    ? params.sesiId[0]
    : params.sesiId;

  const { status: statusLokasi, koordinat, mintaIzin, segarkan } = useLokasi();

  const [labRetryKey, setLabRetryKey] = useState(0);
  const [labRemoteState, setLabRemoteState] = useState<{
    labId: string;
    retryKey: number;
    data: LaboratoriumDenganId | null;
    error: string | null;
  } | null>(null);

  const [formState, setFormState] = useState<{
    sesiKey: string;
    kode: string;
    pesanErrorInput: string | null;
  }>({
    sesiKey: paramSesiId ?? '',
    kode: '',
    pesanErrorInput: null,
  });
  const sesiKeyAktif = paramSesiId ?? '';
  const kode = formState.sesiKey === sesiKeyAktif ? formState.kode : '';
  const pesanErrorInput =
    formState.sesiKey === sesiKeyAktif ? formState.pesanErrorInput : null;

  const [pesanJaringan, setPesanJaringan] = useState<string | null>(null);
  const [scannerQrTerbuka, setScannerQrTerbuka] = useState(false);
  const [dataSuksesModal, setDataSuksesModal] =
    useState<DataSuksesPresensi | null>(null);
  const [alasanInfoModal, setAlasanInfoModal] =
    useState<AlasanPenolakanPresensi | null>(null);

  const appStateRef = useRef(AppState.currentState);
  const memuatGpsLama = statusLokasi === 'memuat' && memuatLamaAktif;

  // Minta izin & baca koordinat saat halaman dibuka
  useEffect(() => {
    void mintaIzin();
  }, [mintaIzin]);

  // Deteksi bila pembacaan GPS tertahan lama (mis. baru menyalakan GPS di dalam ruangan)
  useEffect(() => {
    if (statusLokasi !== 'memuat') {
      const resetTimer = setTimeout(() => {
        setMemuatLamaAktif(false);
      }, 0);
      return () => {
        clearTimeout(resetTimer);
      };
    }
    const timer = setTimeout(() => {
      setMemuatLamaAktif(true);
    }, BATAS_TUNGGU_MEMUAT_GPS_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [statusLokasi]);

  // Periksa ulang izin/GPS otomatis saat pengguna kembali dari Pengaturan perangkat
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const sebelumnyaTidakAktif =
        appStateRef.current === 'background' ||
        appStateRef.current === 'inactive';
      appStateRef.current = nextState;

      if (sebelumnyaTidakAktif && nextState === 'active') {
        if (
          statusLokasi === 'izin_ditolak' ||
          statusLokasi === 'menunggu_koordinat' ||
          statusLokasi === 'layanan_mati'
        ) {
          void mintaIzin();
        } else {
          void segarkan();
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [mintaIzin, segarkan, statusLokasi]);

  const sesiAktif = useMemo(() => {
    if (!paramSesiId) return null;
    return sesi.find((item) => item.id === paramSesiId) ?? null;
  }, [paramSesiId, sesi]);

  const labIdAktif = useMemo(
    () => sesiAktif?.labId || cocokkanLabIdDariNama(sesiAktif?.lab),
    [sesiAktif?.lab, sesiAktif?.labId],
  );

  // Pantau dokumen laboratorium secara real-time agar perubahan koordinat/radius langsung berlaku
  useEffect(() => {
    if (!labIdAktif || !isFirestoreAktif) {
      return;
    }

    const unsubscribe = listenDocument<LaboratoriumDoc>(
      firestoreRefs.laboratoriumDoc(labIdAktif),
      (docData) => {
        setLabRemoteState({
          labId: labIdAktif,
          retryKey: labRetryKey,
          data: docData ? { ...docData, id: labIdAktif } : null,
          error: null,
        });
      },
      () => {
        setLabRemoteState({
          labId: labIdAktif,
          retryKey: labRetryKey,
          data: null,
          error:
            'Gagal memuat koordinat laboratorium dari server. Periksa koneksi internet lalu tekan Coba Lagi.',
        });
      },
    );

    return () => {
      unsubscribe();
    };
  }, [labIdAktif, labRetryKey]);

  const { labData, labLoading, labError } = useMemo(() => {
    if (!labIdAktif) {
      return { labData: null, labLoading: false, labError: null };
    }

    const fallbackTetap = LABORATORIUM_TETAP.find(
      (item) => item.id === labIdAktif,
    );

    if (!isFirestoreAktif) {
      return {
        labData: fallbackTetap
          ? {
              ...fallbackTetap,
              cosLat: Math.cos((fallbackTetap.lat * Math.PI) / 180),
              createdAt: null,
              updatedAt: null,
            }
          : null,
        labLoading: false,
        labError: null,
      };
    }

    if (
      !labRemoteState ||
      labRemoteState.labId !== labIdAktif ||
      labRemoteState.retryKey !== labRetryKey
    ) {
      return { labData: null, labLoading: true, labError: null };
    }

    return {
      labData: labRemoteState.data,
      labLoading: false,
      labError: labRemoteState.error,
    };
  }, [labIdAktif, labRemoteState, labRetryKey]);

  const presensiSaya = useMemo(() => {
    if (!sesiAktif) return undefined;
    return presensi.find(
      (item) =>
        item.sesiId === sesiAktif.id && item.userId === currentUser.id,
    );
  }, [currentUser.id, presensi, sesiAktif]);

  const izinSaya = useMemo(() => {
    if (!sesiAktif) return undefined;
    return pengajuanIzinMap[sesiAktif.id];
  }, [pengajuanIzinMap, sesiAktif]);

  const akurasiTersedia = Boolean(
    koordinat &&
      Number.isFinite(koordinat.akurasi) &&
      koordinat.akurasi >= 0 &&
      koordinat.akurasi < AKURASI_TIDAK_TERSEDIA_METER,
  );

  const hasilRadius = useMemo(() => {
    if (!koordinat || !labData) return null;
    return apakahDalamRadiusLab(koordinat, labData);
  }, [koordinat, labData]);

  const jarakMeter = hasilRadius?.jarakMeter ?? null;

  const evaluasiLokasi = useMemo((): {
    valid: boolean;
    jenis: JenisKondisiLokasiPresensi;
    judul: string;
    pesan: string;
  } => {
    if (!labIdAktif || (!labLoading && !labData && !labError)) {
      return {
        valid: false,
        jenis: 'lab_tidak_aktif',
        judul: 'Laboratorium belum ditentukan',
        pesan:
          'Kelas ini belum memiliki data laboratorium aktif di Firestore. Hubungi asprak atau aslab.',
      };
    }

    if (labLoading) {
      return {
        valid: false,
        jenis: 'lab_memuat',
        judul: 'Memuat data laboratorium',
        pesan: 'Mengambil titik koordinat dan radius laboratorium...',
      };
    }

    if (labError) {
      return {
        valid: false,
        jenis: 'lab_galat',
        judul: 'Gagal memuat data laboratorium',
        pesan: labError,
      };
    }

    if (labData && !labData.aktif) {
      return {
        valid: false,
        jenis: 'lab_tidak_aktif',
        judul: 'Laboratorium tidak aktif',
        pesan:
          'Laboratorium untuk kelas ini sedang dinonaktifkan sehingga presensi tidak dapat dilakukan.',
      };
    }

    if (statusLokasi === 'izin_ditolak') {
      return {
        valid: false,
        jenis: 'izin_ditolak',
        judul: 'Izin lokasi ditolak',
        pesan:
          'Presensi mewajibkan akses lokasi perangkat. Tekan Beri Izin Lokasi atau ubah izin lewat Buka Pengaturan.',
      };
    }

    if (statusLokasi === 'layanan_mati') {
      return {
        valid: false,
        jenis: 'layanan_mati',
        judul: 'Layanan lokasi (GPS) mati',
        pesan:
          'Nyalakan GPS perangkat terlebih dahulu. Setelah dinyalakan dan kembali ke aplikasi, lokasi akan diperiksa ulang otomatis.',
      };
    }

    if (statusLokasi === 'memuat') {
      return {
        valid: false,
        jenis: 'memuat',
        judul: memuatGpsLama
          ? 'Pencarian sinyal GPS membutuhkan waktu lebih lama'
          : 'Memeriksa lokasi perangkat',
        pesan: memuatGpsLama
          ? 'Koordinat belum terkunci. Pastikan kamu dekat jendela/area terbuka lalu tekan Muat Ulang GPS.'
          : 'Sedang membaca titik koordinat dan akurasi GPS perangkat...',
      };
    }

    if (statusLokasi === 'menunggu_koordinat') {
      return {
        valid: false,
        jenis: 'menunggu_koordinat',
        judul: 'Koordinat lokasi belum tersedia',
        pesan:
          'Titik GPS belum terbaca oleh perangkat. Tekan Aktifkan Lokasi atau Segarkan Lokasi di area dengan sinyal baik.',
      };
    }

    if (statusLokasi === 'galat' || !koordinat) {
      return {
        valid: false,
        jenis: 'galat_lokasi',
        judul: 'Gagal membaca koordinat GPS',
        pesan:
          'Perangkat belum berhasil mendapatkan posisi saat ini. Pastikan GPS menyala lalu tekan Coba Lagi.',
      };
    }

    if (koordinat.mocked) {
      return {
        valid: false,
        jenis: 'lokasi_mock',
        judul: 'Lokasi palsu terdeteksi',
        pesan:
          'Matikan aplikasi lokasi palsu (mock location) terlebih dahulu agar presensi dapat diproses.',
      };
    }

    if (!akurasiTersedia) {
      return {
        valid: false,
        jenis: 'menunggu_koordinat',
        judul: 'Menunggu akurasi GPS stabil',
        pesan:
          'Koordinat awal sudah masuk tetapi nilai akurasi GPS belum tersedia. Tunggu sesaat lalu tekan Segarkan Lokasi.',
      };
    }

    if (koordinat.akurasi > BATAS_AKURASI_PRESENSI_METER) {
      return {
        valid: false,
        jenis: 'akurasi_buruk',
        judul: 'Akurasi GPS belum memadai',
        pesan: `Akurasi saat ini ±${Math.round(koordinat.akurasi)} m (maksimal ${BATAS_AKURASI_PRESENSI_METER} m). Geser ke area yang lebih terbuka lalu segarkan lokasi.`,
      };
    }

    if (!hasilRadius || !labData) {
      return {
        valid: false,
        jenis: 'menunggu_koordinat',
        judul: 'Menghitung jarak ke laboratorium',
        pesan: 'Sedang mencocokkan posisi perangkat terhadap titik laboratorium.',
      };
    }

    if (!hasilRadius.dalamRadius) {
      const selisih = Math.max(
        1,
        Math.round(hasilRadius.jarakMeter - labData.radiusMeter),
      );
      return {
        valid: false,
        jenis: 'di_luar_radius',
        judul: 'Posisi di luar radius laboratorium',
        pesan: `Jarakmu ${formatMeter(hasilRadius.jarakMeter)} dari ${labData.nama} (melebihi batas ${labData.radiusMeter} m sejauh ${formatMeter(selisih)}, akurasi ±${Math.round(koordinat.akurasi)} m).`,
      };
    }

    return {
      valid: true,
      jenis: 'siap_valid',
      judul: 'Lokasi di dalam radius laboratorium',
      pesan: `Jarakmu ${formatMeter(hasilRadius.jarakMeter)} dari ${labData.nama} (batas radius ${labData.radiusMeter} m, akurasi ±${Math.round(koordinat.akurasi)} m).`,
    };
  }, [
    akurasiTersedia,
    hasilRadius,
    koordinat,
    labData,
    labError,
    labIdAktif,
    labLoading,
    memuatGpsLama,
    statusLokasi,
  ]);

  const kembaliKeDetail = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else if (sesiAktif) {
      router.replace(
        `/praktikan/detail-sesi?sesiId=${encodeURIComponent(sesiAktif.id)}` as Href,
      );
    } else {
      router.replace('/praktikan/beranda' as Href);
    }
  }, [sesiAktif]);

  const handleUbahKode = (teks: string) => {
    const hanyaAngka = teks.replace(/\D/g, '').slice(0, 4);
    setFormState({
      sesiKey: sesiKeyAktif,
      kode: hanyaAngka,
      pesanErrorInput: null,
    });
  };

  const handleKirimPresensi = async (kodeOverride?: string) => {
    if (!isAuthenticated || !currentUser.id) {
      setAlasanInfoModal('belum_login');
      return;
    }
    if (!sesiAktif) return;

    if (sesiAktif.status === 'belum_dibuka') {
      setAlasanInfoModal('belum_dibuka');
      return;
    }
    if (sesiAktif.status === 'ditutup') {
      setAlasanInfoModal('sudah_ditutup');
      return;
    }
    if (presensiSaya) {
      setAlasanInfoModal('sudah_presensi');
      return;
    }
    if (izinSaya?.status === 'diterima') {
      setAlasanInfoModal('izin_diterima');
      return;
    }

    if (!labData || !labData.aktif) {
      setAlasanInfoModal('lab_tidak_aktif');
      return;
    }
    if (!koordinat || statusLokasi !== 'siap' || !akurasiTersedia) {
      setFormState((prev) => ({
        sesiKey: sesiKeyAktif,
        kode: prev.sesiKey === sesiKeyAktif ? prev.kode : '',
        pesanErrorInput:
          'Koordinat lokasi perangkat belum siap. Pastikan GPS aktif lalu segarkan lokasi.',
      }));
      return;
    }

    const kodeDipakai = kodeOverride ?? kode;

    setSedangMengirim(true);
    setPesanJaringan(null);
    try {
      const hasil = await kirimPresensi(
        sesiAktif.id,
        kodeDipakai,
        {
          lat: koordinat.lat,
          lng: koordinat.lng,
          akurasi: koordinat.akurasi,
          mocked: koordinat.mocked,
          labId: labData.id,
        },
        {
          uid: currentUser.id,
          lab: labData,
          statusSesi: sesiAktif.status,
        },
      );

      if (!hasil.ok) {
        if (hasil.reason === 'gagal_jaringan') {
          setPesanJaringan(hasil.pesan);
          return;
        }
        if (
          hasil.reason === 'kode_kosong' ||
          hasil.reason === 'kode_format' ||
          hasil.reason === 'kode_salah' ||
          hasil.reason === 'lokasi_tidak_tersedia' ||
          hasil.reason === 'sesi_tidak_ditemukan'
        ) {
          setFormState((prev) => ({
            sesiKey: sesiKeyAktif,
            kode: prev.sesiKey === sesiKeyAktif ? prev.kode : '',
            pesanErrorInput: hasil.pesan,
          }));
          return;
        }

        setAlasanInfoModal(hasil.reason);
        return;
      }

      simpanPresensiLokalTercatat({
        id: hasil.userId,
        sesiId: hasil.sesiId,
        userId: hasil.userId,
        waktu: hasil.waktuIso,
      });

      setFormState({
        sesiKey: sesiKeyAktif,
        kode: '',
        pesanErrorInput: null,
      });
      setDataSuksesModal({
        namaPraktikan: currentUser.nama,
        nim: currentUser.nim,
        namaPraktikum: ambilNamaPraktikum(
          praktikum,
          sesiAktif.praktikumId,
          sesiAktif.namaPraktikum,
        ),
        pertemuanKe: sesiAktif.pertemuanKe,
        kelas: sesiAktif.kelas,
        waktuIso: hasil.waktuIso,
        jarakMeter: hasil.jarakMeter,
        akurasi: hasil.akurasi,
      });
    } finally {
      setSedangMengirim(false);
    }
  };

  const pesanErrorStoreBersih = useMemo(
    () => bersihkanPesanJaringan(error),
    [error],
  );

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali"
            onPress={kembaliKeDetail}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backButtonText}>Kembali</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Presensi Praktikum</Text>
        </View>

        <View style={styles.emptyContainer}>
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Akun Belum Masuk</Text>
            <Text style={styles.emptyBody}>
              Silakan masuk menggunakan akun Praktikan terlebih dahulu sebelum
              mencatat kehadiran.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/login' as Href)}
              style={({ pressed }) => [
                styles.primaryButton,
                styles.fullWidthButton,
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

  if (isLoading && !sesiAktif) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali"
            onPress={kembaliKeDetail}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backButtonText}>Kembali</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Presensi Praktikum</Text>
        </View>

        <View style={styles.emptyContainer}>
          <View style={styles.emptyCard}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.emptyTitle}>Memuat halaman presensi...</Text>
            <Text style={styles.emptyBody}>
              Menyinkronkan data sesi dan titik laboratorium dari Cloud
              Firestore.
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (!sesiAktif) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali"
            onPress={kembaliKeDetail}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backButtonText}>Kembali</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Presensi Praktikum</Text>
        </View>

        <View style={styles.emptyContainer}>
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Sesi tidak ditemukan</Text>
            <Text style={styles.emptyBody}>
              {pesanErrorStoreBersih ??
                'Data sesi praktikum yang kamu pilih tidak tersedia atau bukan bagian dari kelasmu.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={muatUlangData}
              style={({ pressed }) => [
                styles.secondaryButton,
                styles.fullWidthButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.secondaryButtonText}>Muat Ulang Data</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={kembaliKeDetail}
              style={({ pressed }) => [
                styles.primaryButton,
                styles.fullWidthButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryButtonText}>Kembali</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const namaPraktikum = ambilNamaPraktikum(
    praktikum,
    sesiAktif.praktikumId,
    sesiAktif.namaPraktikum,
  );
  const sudahPresensi = Boolean(presensiSaya);
  const izinDiterima = izinSaya?.status === 'diterima';
  const jamHadir = presensiSaya ? formatJamPresensi(presensiSaya.waktu) : '';

  const sesiBisaPresensi =
    sesiAktif.status === 'dibuka' && !sudahPresensi && !izinDiterima;
  const tombolKirimNonaktif =
    !sesiBisaPresensi || !evaluasiLokasi.valid || sedangMengirim;

  const pesanOfflineAktif = pesanJaringan ?? pesanErrorStoreBersih ?? labError;

  const handleCobaLagiJaringan = () => {
    setPesanJaringan(null);
    setLabRetryKey((prev) => prev + 1);
    muatUlangData();
    void segarkan();
  };

  const subJarak =
    jarakMeter === null || !labData
      ? 'Menunggu titik GPS'
      : hasilRadius?.dalamRadius
        ? 'Dalam batas radius'
        : `+${formatMeter(Math.max(1, jarakMeter - labData.radiusMeter))} di luar`;

  const subRadius = labData ? labData.nama : sesiAktif.lab;

  const nilaiAkurasiTeks = akurasiTersedia && koordinat
    ? `±${Math.round(koordinat.akurasi)} m`
    : koordinat
      ? 'Menunggu'
      : '-';

  const akurasiMelebihiBatas = Boolean(
    akurasiTersedia &&
      koordinat &&
      koordinat.akurasi > BATAS_AKURASI_PRESENSI_METER,
  );

  const subAkurasi = !koordinat
    ? 'Belum terbaca'
    : !akurasiTersedia
      ? 'Menunggu sinyal'
      : akurasiMelebihiBatas
        ? `Melebihi ${BATAS_AKURASI_PRESENSI_METER} m`
        : `Maks. ${BATAS_AKURASI_PRESENSI_METER} m`;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali ke detail sesi"
            onPress={kembaliKeDetail}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backButtonText}>Kembali</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Presensi Praktikum</Text>
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {pesanOfflineAktif ? (
            <BannerJaringanOffline
              pesan={pesanOfflineAktif}
              sedangMemuat={isLoading || sedangMengirim}
              onCobaLagi={handleCobaLagiJaringan}
            />
          ) : null}

          <View style={styles.card}>
            <View style={styles.cardTopRow}>
              <View style={styles.titleColumn}>
                <Text style={styles.courseTitle}>{namaPraktikum}</Text>
                <Text style={styles.courseSubTitle}>
                  Pertemuan {sesiAktif.pertemuanKe} · Kelas {sesiAktif.kelas}
                </Text>
              </View>
              <StatusBadgeSesi status={sesiAktif.status} />
            </View>

            <View style={styles.divider} />

            <View style={styles.infoList}>
              <InfoRow
                label="Laboratorium"
                value={labData?.nama ?? sesiAktif.lab}
              />
              <InfoRow
                label="Jadwal"
                value={`${formatTanggalIndonesia(sesiAktif.tanggal)} · ${formatRentangJam(sesiAktif.jamMulai, sesiAktif.jamSelesai)}`}
              />
            </View>

            {sudahPresensi ? (
              <View style={styles.attendedBox}>
                <Text style={styles.attendedTitle}>Sudah Presensi</Text>
                <Text style={styles.attendedSub}>
                  Kehadiranmu telah tercatat pukul {jamHadir} WIB.
                </Text>
              </View>
            ) : null}

            {izinDiterima && !sudahPresensi ? (
              <View style={styles.attendedBox}>
                <Text style={styles.attendedTitle}>Izin Disetujui</Text>
                <Text style={styles.attendedSub}>
                  Pengajuan izin pada sesi ini telah disetujui asprak.
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.card}>
            <View style={styles.locationHeaderRow}>
              <Text style={styles.sectionTitle}>Pemeriksaan Lokasi</Text>
              <View
                style={[
                  styles.locationStatusPill,
                  evaluasiLokasi.valid
                    ? styles.locationStatusPillOk
                    : styles.locationStatusPillWarn,
                ]}
              >
                <Text style={styles.locationStatusPillText}>
                  {evaluasiLokasi.valid ? 'Dalam Radius' : 'Belum Memenuhi'}
                </Text>
              </View>
            </View>

            <View style={styles.metricsRow}>
              <View
                style={[
                  styles.metricBox,
                  hasilRadius && !hasilRadius.dalamRadius && styles.metricBoxAlert,
                  hasilRadius?.dalamRadius && styles.metricBoxValid,
                ]}
              >
                <Text style={styles.metricLabel}>Jarak Anda</Text>
                <Text
                  style={[
                    styles.metricValue,
                    hasilRadius &&
                      !hasilRadius.dalamRadius &&
                      styles.metricValueAlert,
                  ]}
                >
                  {jarakMeter !== null ? formatMeter(jarakMeter) : '-'}
                </Text>
                <Text style={styles.metricSub} numberOfLines={1}>
                  {subJarak}
                </Text>
              </View>

              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>Radius Lab</Text>
                <Text style={styles.metricValue}>
                  {labData ? `${labData.radiusMeter} m` : '-'}
                </Text>
                <Text style={styles.metricSub} numberOfLines={1}>
                  {subRadius}
                </Text>
              </View>

              <View
                style={[
                  styles.metricBox,
                  akurasiMelebihiBatas && styles.metricBoxAlert,
                ]}
              >
                <Text style={styles.metricLabel}>Akurasi GPS</Text>
                <Text
                  style={[
                    styles.metricValue,
                    akurasiMelebihiBatas && styles.metricValueAlert,
                  ]}
                >
                  {nilaiAkurasiTeks}
                </Text>
                <Text style={styles.metricSub} numberOfLines={1}>
                  {subAkurasi}
                </Text>
              </View>
            </View>

            <Text style={styles.sectionSub}>Pratinjau posisi perangkat</Text>
            <PetaPratinjauPresensi koordinat={koordinat} />

            <BannerKondisiPresensi
              jenis={evaluasiLokasi.jenis}
              judul={evaluasiLokasi.judul}
              pesan={evaluasiLokasi.pesan}
              statusLokasi={statusLokasi}
              izinkanSegarkanSaatMemuat={memuatGpsLama}
              onMintaIzin={() => {
                setPesanJaringan(null);
                void mintaIzin();
              }}
              onSegarkan={() => {
                setPesanJaringan(null);
                if (statusLokasi === 'memuat') {
                  void mintaIzin();
                } else {
                  void segarkan();
                }
              }}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Kode Presensi 4 Digit</Text>
            <Text style={styles.sectionSub}>
              Masukkan 4 digit kode dari asprak atau pindai QR sesi di ruang
              laboratorium.
            </Text>

            <TextInput
              value={kode}
              onChangeText={handleUbahKode}
              placeholder="0000"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={4}
              editable={sesiBisaPresensi && !sedangMengirim}
              accessibilityLabel="Input kode presensi 4 digit"
              style={[
                styles.codeInput,
                pesanErrorInput && styles.codeInputError,
                !sesiBisaPresensi && styles.codeInputDisabled,
              ]}
            />

            {pesanErrorInput ? (
              <Text style={styles.errorText} accessibilityRole="alert">
                {pesanErrorInput}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kirim Presensi"
              accessibilityState={{ disabled: tombolKirimNonaktif }}
              disabled={tombolKirimNonaktif}
              onPress={() => void handleKirimPresensi()}
              style={({ pressed }) => [
                styles.primaryButton,
                tombolKirimNonaktif && styles.disabledButton,
                pressed && !tombolKirimNonaktif && styles.pressed,
              ]}
            >
              {sedangMengirim ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text
                  style={[
                    styles.primaryButtonText,
                    tombolKirimNonaktif && styles.disabledButtonText,
                  ]}
                >
                  {sudahPresensi
                    ? 'Sudah Presensi'
                    : izinDiterima
                      ? 'Izin Disetujui'
                      : sesiAktif.status === 'belum_dibuka'
                        ? 'Sesi Belum Dibuka'
                        : sesiAktif.status === 'ditutup'
                          ? 'Sesi Telah Ditutup'
                          : 'Presensi Sekarang'}
                </Text>
              )}
            </Pressable>

            <View style={styles.qrDividerRow}>
              <View style={styles.qrDividerLine} />
              <Text style={styles.qrDividerText}>atau</Text>
              <View style={styles.qrDividerLine} />
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Pindai QR Presensi"
              accessibilityState={{ disabled: tombolKirimNonaktif }}
              disabled={tombolKirimNonaktif}
              onPress={() => setScannerQrTerbuka(true)}
              style={({ pressed }) => [
                styles.qrButton,
                tombolKirimNonaktif && styles.disabledButton,
                pressed && !tombolKirimNonaktif && styles.pressed,
              ]}
            >
              <Ionicons
                name="qr-code-outline"
                size={18}
                color={tombolKirimNonaktif ? colors.textMuted : colors.text}
              />
              <Text
                style={[
                  styles.secondaryButtonText,
                  tombolKirimNonaktif && styles.disabledButtonText,
                ]}
              >
                Pindai QR Presensi
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <QrPresensiScannerModal
        visible={scannerQrTerbuka}
        expectedSesiId={sesiAktif.id}
        onClose={() => setScannerQrTerbuka(false)}
        onBerhasilPindai={({ kode: kodeQr }) => {
          setScannerQrTerbuka(false);
          setFormState({
            sesiKey: sesiKeyAktif,
            kode: kodeQr,
            pesanErrorInput: null,
          });
          void handleKirimPresensi(kodeQr);
        }}
      />

      <PresensiSuccessModal
        visible={Boolean(dataSuksesModal)}
        data={dataSuksesModal}
        onClose={() => {
          setDataSuksesModal(null);
          kembaliKeDetail();
        }}
      />

      <PresensiInfoModal
        visible={Boolean(alasanInfoModal)}
        alasan={alasanInfoModal}
        namaPraktikum={namaPraktikum}
        pertemuanKe={sesiAktif.pertemuanKe}
        waktuTercatatIso={presensiSaya?.waktu}
        onClose={() => setAlasanInfoModal(null)}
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bg,
  },
  backButton: {
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  headerTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '800',
    flex: 1,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    gap: 14,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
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
  titleColumn: {
    flex: 1,
    gap: 4,
  },
  courseTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  courseSubTitle: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  infoList: {
    gap: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  infoLabel: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  infoValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  attendedBox: {
    backgroundColor: colors.highlight,
    borderColor: colors.text,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 2,
  },
  attendedTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  attendedSub: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '500',
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  sectionSub: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  locationHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  locationStatusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.text,
  },
  locationStatusPillOk: {
    backgroundColor: colors.highlight,
  },
  locationStatusPillWarn: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
  },
  locationStatusPillText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  metricBox: {
    flex: 1,
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 3,
  },
  metricBoxValid: {
    borderColor: colors.text,
  },
  metricBoxAlert: {
    borderColor: colors.primary,
  },
  metricLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  metricValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  metricValueAlert: {
    color: colors.primary,
  },
  metricSub: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  codeInput: {
    backgroundColor: colors.bg,
    borderColor: colors.text,
    borderWidth: 1.5,
    borderRadius: 14,
    minHeight: 54,
    paddingHorizontal: 16,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 8,
    textAlign: 'center',
    color: colors.text,
  },
  codeInputError: {
    borderColor: colors.primary,
  },
  codeInputDisabled: {
    opacity: 0.5,
  },
  errorText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryButton: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: colors.bg,
    borderColor: colors.text,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  fullWidthButton: {
    alignSelf: 'stretch',
  },
  qrDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  qrDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  qrDividerText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  qrButton: {
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: colors.bg,
    borderColor: colors.text,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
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
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 18,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyBody: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
});
