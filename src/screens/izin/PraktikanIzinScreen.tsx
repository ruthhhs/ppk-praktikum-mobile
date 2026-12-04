import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import DetailIzinModal from '@/components/izin/DetailIzinModal';
import KartuIzin from '@/components/izin/KartuIzin';
import HeaderPages from '@/components/ui/HeaderPages';
import FilterChips, { type FilterChipOption } from '@/components/ui/FilterChips';
import { colors, palette } from '@/constants/theme';
import {
  ambilNamaPraktikum,
  formatWaktuLengkapWib,
  usePraktikanStore,
  WARNA,
  type PengajuanIzinRingkas,
  type StatusIzinPraktikan,
} from '../../components/praktikan/praktikanStore';

type FilterStatusIzin = StatusIzinPraktikan;

const OPSI_FILTER_IZIN: FilterChipOption<FilterStatusIzin>[] = [
  { id: 'menunggu', label: 'Menunggu' },
  { id: 'diterima', label: 'Diterima' },
  { id: 'ditolak', label: 'Ditolak' },
];

export default function PraktikanIzinScreen() {
  const {
    currentUser,
    isAuthenticated,
    error,
    praktikum,
    sesi,
    daftarPengajuanIzin,
    muatUlangData,
  } = usePraktikanStore();

  const [filterStatus, setFilterStatus] = useState<FilterStatusIzin>('menunggu');
  const [selectedDetail, setSelectedDetail] =
    useState<PengajuanIzinRingkas | null>(null);

  const kembaliKeBeranda = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/praktikan/beranda');
  };

  const daftarIzinTampil = useMemo(
    () => daftarPengajuanIzin.filter((item) => item.status === filterStatus),
    [daftarPengajuanIzin, filterStatus],
  );

  const judulSesi = (izin: PengajuanIzinRingkas) => {
    const dataSesi = sesi.find((item) => item.id === izin.sesiId);
    if (!dataSesi) return 'Sesi tidak ditemukan';

    const namaPraktikum = ambilNamaPraktikum(
      praktikum,
      dataSesi.praktikumId,
      dataSesi.namaPraktikum,
    );
    return `${namaPraktikum} ${dataSesi.kelas} - Pertemuan ${dataSesi.pertemuanKe}`;
  };

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <HeaderPages title="Riwayat Izin" onBackPress={kembaliKeBeranda} />
        <View style={styles.centerStateContainer}>
          <View style={styles.loginState}>
            <Text style={styles.loginTitle}>Akun Belum Masuk</Text>
            <Text style={styles.loginText}>
              Silakan masuk menggunakan akun Praktikan untuk melihat pengajuan izin.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/')}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.primaryButtonText}>Ke Halaman Masuk</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <HeaderPages title="Riwayat Izin" onBackPress={kembaliKeBeranda} />
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <FilterChips
          options={OPSI_FILTER_IZIN}
          selected={filterStatus}
          onSelect={setFilterStatus}
        />

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={muatUlangData}
              style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
            >
              <Text style={styles.primaryButtonText}>Muat Ulang</Text>
            </Pressable>
          </View>
        ) : null}

        {daftarIzinTampil.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>
              {filterStatus === 'menunggu'
                ? 'Tidak ada pengajuan menunggu'
                : 'Belum ada pengajuan'}
            </Text>
          </View>
        ) : (
          <View>
            {daftarIzinTampil.map((izin) => (
              <KartuIzin
                key={`${izin.sesiId}-${izin.id}`}
                nama={currentUser.nama}
                nim={currentUser.nim}
                judulSesi={judulSesi(izin)}
                status={izin.status}
                onPress={() => setSelectedDetail(izin)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <DetailIzinModal
        visible={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        nama={currentUser.nama}
        nim={currentUser.nim}
        judulSesi={selectedDetail ? judulSesi(selectedDetail) : ''}
        status={selectedDetail?.status ?? 'menunggu'}
        sentimen={
          selectedDetail?.statusKlasifikasi === 'berhasil'
            ? selectedDetail.kategoriAI
            : undefined
        }
        alasan={selectedDetail?.alasan ?? ''}
        diajukanPada={
          selectedDetail ? formatWaktuLengkapWib(selectedDetail.createdAt) : ''
        }
        diputuskanPada={
          selectedDetail?.reviewedAt
            ? formatWaktuLengkapWib(selectedDetail.reviewedAt)
            : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: WARNA.bg },
  scrollArea: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 14,
  },
  centerStateContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  loginState: {
    alignItems: 'center',
    padding: 24,
    borderRadius: 14,
    backgroundColor: WARNA.surface,
    gap: 7,
  },
  loginTitle: {
    color: WARNA.text,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  loginText: {
    color: WARNA.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  emptyState: {
    alignItems: 'center',
    padding: 30,
    borderRadius: 14,
    backgroundColor: palette.teal[100],
  },
  emptyTitle: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    fontStyle: 'italic',
    marginTop: 5,
  },
  errorBanner: {
    padding: 13,
    borderWidth: 1,
    borderColor: WARNA.primary,
    borderRadius: 12,
    backgroundColor: WARNA.surface,
    gap: 9,
  },
  errorText: { color: WARNA.text, fontSize: 12, lineHeight: 18 },
  retryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: WARNA.primary,
  },
  primaryButtonText: { color: WARNA.bg, fontSize: 12, fontWeight: '800' },
  primaryButton: {
    marginTop: 5,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: WARNA.primary,
  },
  pressed: { opacity: 0.8 },
});
