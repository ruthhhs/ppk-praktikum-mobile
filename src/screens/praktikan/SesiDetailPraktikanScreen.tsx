import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PengajuanIzinFormModal, {
  type HasilSubmitIzinModal,
} from '@/components/izin/PengajuanIzinFormModal';
import { BannerJaringanOffline } from '@/components/praktikan/BannerKondisiPresensi';
import {
  PresensiInfoModal,
  type AlasanPenolakanPresensi,
} from '@/components/praktikan/PresensiFeedbackModals';
import {
  ambilNamaPraktikum,
  formatJamPresensi,
  formatRentangJam,
  formatTanggalIndonesia,
  formatWaktuLengkapWib,
  LABEL_STATUS_IZIN,
  usePraktikanStore,
  type Praktikum,
  type Presensi,
  type Role,
  type Sesi,
  type SesiStatus,
  type User,
} from '@/components/praktikan/praktikanStore';
import { StatusBadgeSesi } from '@/components/sesi';
import InfoModal from '@/components/ui/InfoModal';
import { colors } from '@/constants/theme';

export type { Praktikum, Presensi, Role, Sesi, SesiStatus, User };

function bersihkanPesanJaringan(pesan: string | null): string | null {
  if (!pesan) return null;
  if (pesan.toLowerCase().includes('unavailable')) {
    return 'Perangkat sedang offline atau jaringan tidak stabil. Periksa koneksi internet lalu coba lagi.';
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

export default function SesiDetailPraktikanScreen() {
  const {
    currentUser,
    isAuthenticated,
    isLoading,
    isSubmittingIzin,
    error,
    praktikum,
    sesi,
    presensi,
    pengajuanIzinMap,
    ajukanIzinPraktikan,
    muatUlangData,
  } = usePraktikanStore();

  const params = useLocalSearchParams<{ sesiId?: string | string[] }>();
  const paramSesiId = Array.isArray(params.sesiId)
    ? params.sesiId[0]
    : params.sesiId;

  const [formIzinTerbuka, setFormIzinTerbuka] = useState(false);
  const [pesanSuksesIzin, setPesanSuksesIzin] = useState<string | null>(null);
  const [alasanInfoModal, setAlasanInfoModal] =
    useState<AlasanPenolakanPresensi | null>(null);

  const sesiAktif = useMemo(() => {
    if (!paramSesiId) return sesi[0] ?? null;
    return sesi.find((item) => item.id === paramSesiId) ?? null;
  }, [paramSesiId, sesi]);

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

  const pesanErrorBersih = useMemo(
    () => bersihkanPesanJaringan(error),
    [error],
  );

  const kembaliKeBeranda = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/praktikan/beranda' as Href);
    }
  };

  const handlePresensiSekarang = () => {
    if (!isAuthenticated) {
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
    router.push(
      `/praktikan/presensi/${encodeURIComponent(sesiAktif.id)}` as unknown as Href,
    );
  };

  const handleSubmitIzinModal = async (
    alasan: string,
  ): Promise<HasilSubmitIzinModal> => {
    if (!sesiAktif) {
      setFormIzinTerbuka(false);
      return { ok: false };
    }

    const hasil = await ajukanIzinPraktikan(sesiAktif.id, alasan);
    if (!hasil.ok) {
      return {
        ok: false,
        pesanErrorInput: hasil.pesan,
      };
    }

    setFormIzinTerbuka(false);
    setPesanSuksesIzin(
      hasil.pesanKlasifikasi ??
        'Pengajuan izin berhasil dikirim dan menunggu pemeriksaan asprak.',
    );
    return { ok: true };
  };

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali ke Beranda"
            onPress={kembaliKeBeranda}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backButtonText}>Kembali</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Detail Sesi</Text>
        </View>

        <View style={styles.emptyContainer}>
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Akun Belum Masuk</Text>
            <Text style={styles.emptyBody}>
              Silakan masuk menggunakan akun Praktikan terlebih dahulu untuk
              melihat detail sesi praktikum.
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

  if (isLoading && !sesiAktif) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali ke Beranda"
            onPress={kembaliKeBeranda}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backButtonText}>Kembali</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Detail Sesi</Text>
        </View>

        <View style={styles.emptyContainer}>
          <View style={styles.emptyCard}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.emptyTitle}>Memuat detail sesi...</Text>
            <Text style={styles.emptyBody}>
              Menyinkronkan status sesi dan kehadiranmu secara real-time.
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
            accessibilityLabel="Kembali ke Beranda"
            onPress={kembaliKeBeranda}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backButtonText}>Kembali</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Detail Sesi</Text>
        </View>

        <View style={styles.emptyContainer}>
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Sesi tidak ditemukan</Text>
            <Text style={styles.emptyBody}>
              {pesanErrorBersih ??
                'Data sesi praktikum yang kamu pilih tidak tersedia atau bukan bagian dari kelasmu.'}
            </Text>
            {pesanErrorBersih ? (
              <Pressable
                accessibilityRole="button"
                onPress={muatUlangData}
                style={({ pressed }) => [
                  styles.secondaryOutlineBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.secondaryOutlineBtnText}>Muat Ulang</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={kembaliKeBeranda}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryButtonText}>Kembali ke Beranda</Text>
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
  const bisaPresensi =
    sesiAktif.status === 'dibuka' && !sudahPresensi && !izinDiterima;
  const bisaAjukanIzin =
    sesiAktif.status === 'dibuka' && !sudahPresensi && !izinSaya;

  const judulStatusKehadiran = sudahPresensi
    ? 'Kehadiran Tercatat'
    : izinSaya
      ? `Pengajuan Izin (${LABEL_STATUS_IZIN[izinSaya.status]})`
      : sesiAktif.status === 'dibuka'
        ? 'Sesi Sedang Berlangsung'
        : sesiAktif.status === 'belum_dibuka'
          ? 'Sesi Belum Dibuka'
          : 'Sesi Telah Ditutup';

  const deskripsiStatusKehadiran = sudahPresensi
    ? `Tercatat hadir pada pukul ${jamHadir} WIB.`
    : izinSaya
      ? izinSaya.status === 'diterima'
        ? 'Izin telah disetujui asprak sehingga kamu tidak perlu melakukan presensi pada pertemuan ini.'
        : izinSaya.status === 'menunggu'
          ? 'Alasan izin sedang menunggu pemeriksaan asprak. Kamu tetap dapat presensi bila hadir di ruang lab.'
          : 'Pengajuan izin ditolak oleh asprak.'
      : sesiAktif.status === 'dibuka'
        ? 'Pastikan kamu berada di dalam radius ruang laboratorium dan masukkan 4 digit kode presensi dari asprak.'
        : sesiAktif.status === 'belum_dibuka'
          ? 'Presensi dan pengajuan izin akan tersedia saat asprak membuka sesi praktikum.'
          : 'Tidak ada catatan kehadiran atau izin disetujui pada sesi ini.';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.headerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kembali ke Beranda"
          onPress={kembaliKeBeranda}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.backButtonText}>Kembali</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Detail Sesi</Text>
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {pesanErrorBersih ? (
          <BannerJaringanOffline
            pesan={pesanErrorBersih}
            sedangMemuat={isLoading}
            onCobaLagi={muatUlangData}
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
            <InfoRow label="Laboratorium" value={sesiAktif.lab} />
            <InfoRow
              label="Tanggal"
              value={formatTanggalIndonesia(sesiAktif.tanggal)}
            />
            <InfoRow
              label="Waktu"
              value={formatRentangJam(
                sesiAktif.jamMulai,
                sesiAktif.jamSelesai,
              )}
            />
            {sesiAktif.catatan ? (
              <InfoRow label="Catatan Sesi" value={sesiAktif.catatan} />
            ) : null}
          </View>
        </View>

        <View
          style={[
            styles.card,
            (sudahPresensi || izinDiterima) && styles.cardHighlighted,
          ]}
        >
          <Text style={styles.statusTitle}>{judulStatusKehadiran}</Text>
          <Text style={styles.statusBody}>{deskripsiStatusKehadiran}</Text>

          {izinSaya ? (
            <View style={styles.izinDetailBox}>
              <Text style={styles.izinDetailLabel}>Alasan yang diajukan</Text>
              <Text style={styles.izinDetailReason}>{izinSaya.alasan}</Text>
              <Text style={styles.izinMetaText}>
                Diajukan: {formatWaktuLengkapWib(izinSaya.createdAt)}
                {izinSaya.statusKlasifikasi === 'berhasil' &&
                izinSaya.kategoriAI
                  ? ` · Saran AI: ${izinSaya.kategoriAI}`
                  : ''}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Lihat seluruh riwayat izin"
                onPress={() => router.push('/praktikan/izin' as Href)}
                style={({ pressed }) => [
                  styles.secondaryOutlineBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.secondaryOutlineBtnText}>
                  Lihat Riwayat Izin
                </Text>
              </Pressable>
            </View>
          ) : bisaAjukanIzin ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ajukan izin ketidakhadiran"
              onPress={() => setFormIzinTerbuka(true)}
              style={({ pressed }) => [
                styles.secondaryOutlineBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.secondaryOutlineBtnText}>
                Berhalangan Hadir? Ajukan Izin
              </Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      {sesiAktif.status !== 'ditutup' ? (
        <View style={styles.bottomActionBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              bisaPresensi
                ? 'Buka halaman presensi sekarang'
                : sudahPresensi
                  ? 'Sudah presensi'
                  : izinDiterima
                    ? 'Izin disetujui'
                    : 'Menunggu sesi dibuka'
            }
            accessibilityState={{ disabled: !bisaPresensi }}
            disabled={!bisaPresensi}
            onPress={handlePresensiSekarang}
            style={({ pressed }) => [
              styles.primaryButton,
              !bisaPresensi && styles.disabledButton,
              pressed && bisaPresensi && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.primaryButtonText,
                !bisaPresensi && styles.disabledButtonText,
              ]}
            >
              {sudahPresensi
                ? 'Sudah Presensi'
                : izinDiterima
                  ? 'Izin Disetujui'
                  : sesiAktif.status === 'belum_dibuka'
                    ? 'Menunggu Sesi Dibuka'
                    : 'Presensi Sekarang'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <PresensiInfoModal
        visible={Boolean(alasanInfoModal)}
        alasan={alasanInfoModal}
        namaPraktikum={namaPraktikum}
        pertemuanKe={sesiAktif.pertemuanKe}
        waktuTercatatIso={presensiSaya?.waktu}
        onClose={() => setAlasanInfoModal(null)}
      />

      <PengajuanIzinFormModal
        visible={formIzinTerbuka}
        namaPraktikum={namaPraktikum}
        pertemuanKe={sesiAktif.pertemuanKe}
        kelas={sesiAktif.kelas}
        lab={sesiAktif.lab}
        tanggalFormatted={`${formatTanggalIndonesia(sesiAktif.tanggal)} · ${formatRentangJam(sesiAktif.jamMulai, sesiAktif.jamSelesai)}`}
        isSubmitting={isSubmittingIzin}
        onClose={() => setFormIzinTerbuka(false)}
        onSubmitIzin={handleSubmitIzinModal}
      />

      <InfoModal
        visible={Boolean(pesanSuksesIzin)}
        title="Pengajuan Izin Terkirim"
        message={pesanSuksesIzin ?? ''}
        buttonText="Mengerti"
        onClose={() => setPesanSuksesIzin(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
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
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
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
    fontSize: 20,
    fontWeight: '800',
    flex: 1,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 14,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  cardHighlighted: {
    backgroundColor: colors.highlight,
    borderColor: colors.text,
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
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
  },
  courseSubTitle: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  infoList: {
    gap: 10,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 16,
  },
  infoLabel: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  infoValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  statusTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  statusBody: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  izinDetailBox: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 8,
    marginTop: 2,
  },
  izinDetailLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  izinDetailReason: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  izinMetaText: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  secondaryOutlineBtn: {
    alignSelf: 'flex-start',
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: colors.bg,
    borderColor: colors.text,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginTop: 2,
  },
  secondaryOutlineBtnText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  bottomActionBar: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  primaryButton: {
    alignSelf: 'stretch',
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 15,
    fontWeight: '800',
  },
  disabledButton: {
    backgroundColor: colors.border,
  },
  disabledButtonText: {
    color: colors.textMuted,
  },
  emptyContainer: {
    flex: 1,
    padding: 18,
    justifyContent: 'center',
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyBody: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
