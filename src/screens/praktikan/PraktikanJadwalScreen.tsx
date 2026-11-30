import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PengajuanIzinFormModal, {
  type HasilSubmitIzinModal,
} from '@/components/izin/PengajuanIzinFormModal';
import { HeaderNotifikasi } from '@/components/notifikasi/HeaderNotifikasi';
import {
  ambilNamaDepan,
  ambilNamaPraktikum,
  formatJamPresensi,
  formatRentangJam,
  formatTanggalIndonesia,
  LABEL_STATUS_IZIN,
  usePraktikanStore,
  type PengajuanIzinRingkas,
  type Praktikum,
  type Presensi,
  type Role,
  type Sesi,
  type SesiStatus,
  type User,
} from '@/components/praktikan/praktikanStore';
import {
  SesiAktifCard,
  SesiCard,
  SesiFilterChips,
  type FilterSesi,
} from '@/components/sesi';
import InfoModal from '@/components/ui/InfoModal';
import { colors } from '@/constants/theme';
import { useTagihan } from '@/hooks/useTagihan';
import {
  isFirebaseConfigured,
  isNativeFirebaseConfigured,
} from '@/services/firebase';
import { pantauNotifikasi } from '@/services/firebase/firestore';

export type { Praktikum, Presensi, Role, Sesi, SesiStatus, User };

const isFirestoreAktif = isFirebaseConfigured || isNativeFirebaseConfigured;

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

function FooterKartuSesi({
  statusSesi,
  sudahPresensi,
  waktuPresensi,
  izin,
}: {
  statusSesi: SesiStatus;
  sudahPresensi: boolean;
  waktuPresensi?: string;
  izin?: PengajuanIzinRingkas;
}) {
  if (sudahPresensi) {
    const jam = waktuPresensi ? formatJamPresensi(waktuPresensi) : '';
    return (
      <View style={styles.footerBadgeSuccess}>
        <Text style={styles.footerBadgeSuccessText}>
          Sudah presensi{jam && jam !== '-' ? ` · ${jam} WIB` : ''}
        </Text>
      </View>
    );
  }

  if (izin?.status === 'diterima') {
    return (
      <View style={styles.footerBadgeSuccess}>
        <Text style={styles.footerBadgeSuccessText}>Izin disetujui asprak</Text>
      </View>
    );
  }

  if (izin?.status === 'menunggu') {
    return (
      <View style={styles.footerBadgeNeutral}>
        <Text style={styles.footerBadgeNeutralText}>
          Pengajuan izin menunggu pemeriksaan
        </Text>
      </View>
    );
  }

  if (izin?.status === 'ditolak') {
    return (
      <Text style={styles.footerRejectedText}>
        Pengajuan izin ditolak ·{' '}
        {statusSesi === 'ditutup' ? 'Tidak hadir' : 'Silakan hadir di kelas'}
      </Text>
    );
  }

  return (
    <Text style={styles.footerMutedText}>
      {statusSesi === 'belum_dibuka'
        ? 'Menunggu sesi dibuka oleh asprak'
        : 'Tidak tercatat presensi pada sesi ini'}
    </Text>
  );
}

function EmptySesiState({
  filter,
  adaSesiDiFilterLain,
  belumAdaKelas,
  onGantiFilter,
}: {
  filter: FilterSesi;
  adaSesiDiFilterLain: boolean;
  belumAdaKelas: boolean;
  onGantiFilter: () => void;
}) {
  const judul = belumAdaKelas
    ? 'Belum terdaftar di kelas praktikum'
    : filter === 'belum_dibuka'
      ? 'Tidak ada jadwal yang belum dibuka'
      : 'Belum ada sesi yang ditutup';

  const deskripsi = belumAdaKelas
    ? 'Jadwal dan sesi praktikum akan tampil otomatis setelah Aslab menambahkan akunmu ke kelas.'
    : filter === 'belum_dibuka'
      ? 'Semua pertemuan yang dijadwalkan saat ini sedang berlangsung atau sudah selesai.'
      : 'Sesi yang telah diselesaikan akan tercatat di daftar ini.';

  const labelAksi =
    filter === 'belum_dibuka'
      ? 'Lihat Sesi Ditutup'
      : 'Lihat Sesi Belum Dibuka';

  return (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{judul}</Text>
      <Text style={styles.emptyBody}>{deskripsi}</Text>
      {adaSesiDiFilterLain ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={labelAksi}
          onPress={onGantiFilter}
          style={({ pressed }) => [
            styles.secondaryActionBtn,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.secondaryActionBtnText}>{labelAksi}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function PraktikanJadwalScreen() {
  const {
    currentUser,
    isAuthenticated,
    isLoading,
    isSubmittingIzin,
    error,
    daftarKelasPraktikan,
    praktikum,
    sesi,
    presensi,
    pengajuanIzinMap,
    ajukanIzinPraktikan,
    muatUlangData,
  } = usePraktikanStore();

  const [filterAktif, setFilterAktif] = useState<FilterSesi>('belum_dibuka');
  const [sesiTargetIzin, setSesiTargetIzin] = useState<Sesi | null>(null);
  const [pesanSuksesIzin, setPesanSuksesIzin] = useState<string | null>(null);
  const [stateNotifBelumDibaca, setStateNotifBelumDibaca] = useState<{
    uid: string;
    jumlah: number;
  }>({ uid: '', jumlah: 0 });

  const uidAktif = currentUser.id;
  const { data: daftarTagihan } = useTagihan(uidAktif || null);

  useEffect(() => {
    if (!uidAktif || !isFirestoreAktif) {
      return;
    }

    const unsubscribe = pantauNotifikasi(
      uidAktif,
      (items) => {
        const belumDibaca = items.reduce(
          (acc, item) => (item.dibaca ? acc : acc + 1),
          0,
        );
        setStateNotifBelumDibaca({ uid: uidAktif, jumlah: belumDibaca });
      },
      () => {
        setStateNotifBelumDibaca({ uid: uidAktif, jumlah: 0 });
      },
    );

    return () => {
      unsubscribe();
    };
  }, [uidAktif]);

  const jumlahNotifBelumDibaca =
    stateNotifBelumDibaca.uid === uidAktif ? stateNotifBelumDibaca.jumlah : 0;

  const tagihanMenunggu = useMemo(
    () => daftarTagihan.filter((item) => item.status === 'belum_dibayar'),
    [daftarTagihan],
  );

  const totalNominalTagihanMenunggu = useMemo(
    () => tagihanMenunggu.reduce((sum, item) => sum + item.nominal, 0),
    [tagihanMenunggu],
  );

  const petaPresensiSaya = useMemo(() => {
    const map = new Map<string, Presensi>();
    for (const item of presensi) {
      if (item.userId === uidAktif) {
        map.set(item.sesiId, item);
      }
    }
    return map;
  }, [presensi, uidAktif]);

  const daftarSesiAktif = useMemo(() => {
    return sesi
      .filter((item) => item.status === 'dibuka')
      .sort((a, b) =>
        `${a.tanggal}T${a.jamMulai}`.localeCompare(`${b.tanggal}T${b.jamMulai}`),
      );
  }, [sesi]);

  const daftarSesiTerfilter = useMemo(() => {
    const hasil = sesi.filter((item) => item.status === filterAktif);
    return [...hasil].sort((a, b) => {
      const kunciA = `${a.tanggal}T${a.jamMulai}`;
      const kunciB = `${b.tanggal}T${b.jamMulai}`;
      return filterAktif === 'belum_dibuka'
        ? kunciA.localeCompare(kunciB)
        : kunciB.localeCompare(kunciA);
    });
  }, [filterAktif, sesi]);

  const adaSesiDiFilterLain = useMemo(() => {
    const filterLain: FilterSesi =
      filterAktif === 'belum_dibuka' ? 'ditutup' : 'belum_dibuka';
    return sesi.some((item) => item.status === filterLain);
  }, [filterAktif, sesi]);

  const labelKelasAktif = useMemo(() => {
    const unikSesi = Array.from(new Set(sesi.map((item) => item.kelas))).sort();
    if (unikSesi.length > 0) {
      return `Kelas ${unikSesi.join(', ')}`;
    }
    const namaKelasPendek = daftarKelasPraktikan.filter(
      (k) => !k.startsWith('kelas-') && k.length <= 16,
    );
    if (namaKelasPendek.length > 0) {
      return `Kelas ${Array.from(new Set(namaKelasPendek)).join(', ')}`;
    }
    return daftarKelasPraktikan.length > 0
      ? 'Kelas Praktikan'
      : 'Belum terdaftar di kelas';
  }, [daftarKelasPraktikan, sesi]);

  const bukaDetailSesi = (sesiId: string) => {
    router.push({
      pathname: '/praktikan/detail-sesi',
      params: { sesiId },
    });
  };

  const bukaHalamanPresensi = (sesiId: string) => {
    router.push(
      `/praktikan/presensi/${encodeURIComponent(sesiId)}` as unknown as Href,
    );
  };

  const bukaNotifikasi = () => {
    router.push('/praktikan/notifikasi' as Href);
  };

  const bukaTagihanRiwayat = () => {
    router.push('/praktikan/riwayat?tab=pembayaran' as Href);
  };

  const handleSubmitIzinModal = async (
    alasan: string,
  ): Promise<HasilSubmitIzinModal> => {
    if (!sesiTargetIzin) {
      return { ok: false };
    }

    const hasil = await ajukanIzinPraktikan(sesiTargetIzin.id, alasan);
    if (!hasil.ok) {
      return {
        ok: false,
        pesanErrorInput: hasil.pesan,
      };
    }

    setSesiTargetIzin(null);
    setPesanSuksesIzin(
      hasil.pesanKlasifikasi ??
        'Pengajuan izin berhasil dikirim dan menunggu pemeriksaan asprak.',
    );
    return { ok: true };
  };

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.stateWrapper}>
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Akun Belum Masuk</Text>
            <Text style={styles.emptyBody}>
              Silakan masuk menggunakan akun Praktikan terlebih dahulu untuk
              melihat jadwal, presensi, dan pengajuan izin kelasmu.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ke Halaman Masuk"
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        data={isLoading ? [] : daftarSesiTerfilter}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.headerContainer}>
            <View style={styles.topHeaderRow}>
              <View style={styles.titleBlock}>
                <Text style={styles.screenTitle}>Beranda</Text>
                <Text style={styles.greetingText} numberOfLines={2}>
                  Halo, {ambilNamaDepan(currentUser.nama || 'Praktikan')} ·{' '}
                  {labelKelasAktif}
                </Text>
              </View>
              <HeaderNotifikasi
                jumlahBelumDibaca={jumlahNotifBelumDibaca}
                onPress={bukaNotifikasi}
              />
            </View>

            {error ? (
              <View style={styles.errorBanner} accessibilityRole="alert">
                <Text style={styles.errorBannerTitle}>
                  Gagal Memuat Data Jadwal
                </Text>
                <Text style={styles.errorBannerBody}>{error}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Muat ulang jadwal praktikum"
                  onPress={muatUlangData}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    styles.selfStartButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.primaryButtonText}>Muat Ulang</Text>
                </Pressable>
              </View>
            ) : null}

            {tagihanMenunggu.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ada ${tagihanMenunggu.length} tagihan denda menunggu pembayaran sebesar ${formatRupiah(totalNominalTagihanMenunggu)}. Ketuk untuk melihat dan membayar.`}
                onPress={bukaTagihanRiwayat}
                style={({ pressed }) => [
                  styles.tagihanBanner,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.tagihanHeaderRow}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={20}
                    color={colors.primary}
                  />
                  <Text style={styles.tagihanTitle}>
                    {tagihanMenunggu.length} Tagihan Denda Menunggu Pembayaran
                  </Text>
                </View>
                <Text style={styles.tagihanBody}>
                  Total tagihan belum dibayar:{' '}
                  <Text style={styles.tagihanAmount}>
                    {formatRupiah(totalNominalTagihanMenunggu)}
                  </Text>
                </Text>
                <View style={styles.tagihanCtaPill}>
                  <Text style={styles.tagihanCtaText}>
                    Lihat & Bayar di Riwayat
                  </Text>
                </View>
              </Pressable>
            ) : null}

            {!isLoading &&
              daftarSesiAktif.map((sesiAktif) => {
                const namaPraktikum = ambilNamaPraktikum(
                  praktikum,
                  sesiAktif.praktikumId,
                  sesiAktif.namaPraktikum,
                );
                const dataPresensi = petaPresensiSaya.get(sesiAktif.id);
                const sudahPresensi = Boolean(dataPresensi);
                const izin = pengajuanIzinMap[sesiAktif.id];
                const izinDiterima = izin?.status === 'diterima';

                const bisaPresensi = !sudahPresensi && !izinDiterima;
                const bisaAjukanIzin = !sudahPresensi && !izin;

                const nilaiStatStatus = sudahPresensi
                  ? 'Sudah hadir'
                  : izinDiterima
                    ? 'Izin diterima'
                    : izin?.status === 'menunggu'
                      ? 'Izin menunggu'
                      : 'Belum hadir';

                const labelTombolPresensi = sudahPresensi
                  ? 'Sudah Presensi'
                  : izinDiterima
                    ? 'Izin Diterima'
                    : 'Presensi';

                const labelTombolIzin = sudahPresensi
                  ? 'Hadir Tercatat'
                  : izin
                    ? `Izin: ${LABEL_STATUS_IZIN[izin.status]}`
                    : 'Ajukan Izin';

                return (
                  <SesiAktifCard
                    key={sesiAktif.id}
                    sesi={sesiAktif}
                    namaPraktikum={namaPraktikum}
                    onPress={() => bukaDetailSesi(sesiAktif.id)}
                    statTambahan={{ label: 'Status', nilai: nilaiStatStatus }}
                    aksi={
                      <View style={styles.activeActionRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${labelTombolPresensi} untuk ${namaPraktikum} pertemuan ${sesiAktif.pertemuanKe}`}
                          accessibilityState={{ disabled: !bisaPresensi }}
                          disabled={!bisaPresensi}
                          onPress={() => bukaHalamanPresensi(sesiAktif.id)}
                          style={({ pressed }) => [
                            styles.activePrimaryBtn,
                            !bisaPresensi && styles.activeBtnDisabled,
                            pressed && bisaPresensi && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.activePrimaryBtnText,
                              !bisaPresensi && styles.activeBtnDisabledText,
                            ]}
                            numberOfLines={1}
                          >
                            {labelTombolPresensi}
                          </Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${labelTombolIzin} untuk ${namaPraktikum} pertemuan ${sesiAktif.pertemuanKe}`}
                          accessibilityState={{ disabled: !bisaAjukanIzin }}
                          disabled={!bisaAjukanIzin}
                          onPress={() => setSesiTargetIzin(sesiAktif)}
                          style={({ pressed }) => [
                            styles.activeSecondaryBtn,
                            !bisaAjukanIzin && styles.activeBtnDisabled,
                            pressed && bisaAjukanIzin && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.activeSecondaryBtnText,
                              !bisaAjukanIzin && styles.activeBtnDisabledText,
                            ]}
                            numberOfLines={1}
                          >
                            {labelTombolIzin}
                          </Text>
                        </Pressable>
                      </View>
                    }
                  />
                );
              })}

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Daftar Sesi</Text>
              <Text style={styles.sectionCount}>
                {isLoading ? 'Memuat...' : `${daftarSesiTerfilter.length} sesi`}
              </Text>
            </View>

            <SesiFilterChips nilai={filterAktif} onChange={setFilterAktif} />
          </View>
        }
        renderItem={({ item }) => {
          const dataPresensi = petaPresensiSaya.get(item.id);
          return (
            <SesiCard
              sesi={item}
              namaPraktikum={ambilNamaPraktikum(
                praktikum,
                item.praktikumId,
                item.namaPraktikum,
              )}
              onPress={() => bukaDetailSesi(item.id)}
              footer={
                <FooterKartuSesi
                  statusSesi={item.status}
                  sudahPresensi={Boolean(dataPresensi)}
                  waktuPresensi={dataPresensi?.waktu}
                  izin={pengajuanIzinMap[item.id]}
                />
              }
            />
          );
        }}
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.loadingTitle}>Memuat jadwal praktikum...</Text>
              <Text style={styles.loadingBody}>
                Menyinkronkan sesi dan keanggotaan kelasmu secara real-time.
              </Text>
            </View>
          ) : (
            <EmptySesiState
              filter={filterAktif}
              adaSesiDiFilterLain={adaSesiDiFilterLain}
              belumAdaKelas={
                daftarKelasPraktikan.length === 0 && sesi.length === 0
              }
              onGantiFilter={() =>
                setFilterAktif((prev) =>
                  prev === 'belum_dibuka' ? 'ditutup' : 'belum_dibuka',
                )
              }
            />
          )
        }
      />

      <PengajuanIzinFormModal
        visible={Boolean(sesiTargetIzin)}
        namaPraktikum={
          sesiTargetIzin
            ? ambilNamaPraktikum(
                praktikum,
                sesiTargetIzin.praktikumId,
                sesiTargetIzin.namaPraktikum,
              )
            : ''
        }
        pertemuanKe={sesiTargetIzin?.pertemuanKe ?? 1}
        kelas={sesiTargetIzin?.kelas ?? ''}
        lab={sesiTargetIzin?.lab ?? ''}
        tanggalFormatted={
          sesiTargetIzin
            ? `${formatTanggalIndonesia(sesiTargetIzin.tanggal)} · ${formatRentangJam(sesiTargetIzin.jamMulai, sesiTargetIzin.jamSelesai)}`
            : ''
        }
        isSubmitting={isSubmittingIzin}
        onClose={() => setSesiTargetIzin(null)}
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
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleBlock: {
    flex: 1,
    gap: 4,
  },
  screenTitle: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 32,
  },
  greetingText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  errorBanner: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderWidth: 1.5,
    borderRadius: 18,
    padding: 16,
    gap: 8,
  },
  errorBannerTitle: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '800',
  },
  errorBannerBody: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  tagihanBanner: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderWidth: 1.5,
    borderRadius: 18,
    padding: 16,
    gap: 8,
  },
  tagihanHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tagihanTitle: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '800',
    flex: 1,
  },
  tagihanBody: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  tagihanAmount: {
    color: colors.primary,
    fontWeight: '800',
  },
  tagihanCtaPill: {
    alignSelf: 'flex-start',
    marginTop: 2,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagihanCtaText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '800',
  },
  activeActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  activePrimaryBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: colors.highlight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  activePrimaryBtnText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  activeSecondaryBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  activeSecondaryBtnText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  activeBtnDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderColor: 'rgba(255, 255, 255, 0.32)',
    borderWidth: 1,
  },
  activeBtnDisabledText: {
    color: 'rgba(255, 255, 255, 0.85)',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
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
  footerBadgeSuccess: {
    alignSelf: 'flex-start',
    backgroundColor: colors.highlight,
    borderColor: colors.text,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  footerBadgeSuccessText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  footerBadgeNeutral: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  footerBadgeNeutralText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  footerRejectedText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  footerMutedText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  loadingCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  loadingTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  loadingBody: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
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
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  primaryButton: {
    marginTop: 4,
    minHeight: 46,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selfStartButton: {
    alignSelf: 'flex-start',
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryActionBtn: {
    marginTop: 4,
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
  secondaryActionBtnText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
