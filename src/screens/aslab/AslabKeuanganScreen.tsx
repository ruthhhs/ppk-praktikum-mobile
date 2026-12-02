
import { useCallback, useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import AslabScreenHeader from '@/components/aslab/AslabScreenHeader';
import { AuthContext } from '@/context/Auth.Context';
import {
  ambilDataKeuanganAslab,
  type DataKeuanganAslab,
  type TagihanKeuanganAslab,
} from '@/services/aslab/keuanganService';
import { pantauNotifikasi } from '@/services/firebase/firestore';
import { globalStyles, WARNA as BASE_WARNA } from '@/styles/global';

const WARNA = {
  ...BASE_WARNA,
  soft: '#F5F8F6',
};

const DATA_AWAL: DataKeuanganAslab = {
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

function formatRupiah(nominal: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(nominal);
}

function formatTanggal(value?: { toDate: () => Date } | null) {
  if (!value) return '-';

  try {
    return value.toDate().toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    });
  } catch {
    return '-';
  }
}

function KartuRingkasan({
  judul,
  jumlah,
  keterangan,
}: {
  judul: string;
  jumlah: number;
  keterangan: string;
}) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel}>{judul}</Text>
      <Text style={styles.summaryNumber}>{jumlah}</Text>
      <Text style={styles.summaryDescription}>{keterangan}</Text>
    </View>
  );
}

function KartuTagihan({ item }: { item: TagihanKeuanganAslab }) {
  const lunas = item.status === 'lunas';

  return (
    <View style={styles.billCard}>
      <View style={styles.billTop}>
        <View style={styles.billInfo}>
          <Text style={styles.billName}>{item.namaPraktikan}</Text>
          <Text style={styles.billNim}>NIM: {item.nimPraktikan}</Text>
        </View>

        <View style={[styles.statusBadge, lunas ? styles.statusLunas : styles.statusBelum]}>
          <Text style={styles.statusText}>
            {lunas ? 'Lunas' : 'Belum dibayar'}
          </Text>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.infoRow}>
        <Text style={styles.infoLabel}>PRAKTIKUM</Text>
        <Text style={styles.infoValue}>{item.namaPraktikum}</Text>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.infoLabel}>KELAS</Text>
        <Text style={styles.infoValue}>{item.namaKelas}</Text>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.infoLabel}>KETERLAMBATAN</Text>
        <Text style={styles.infoValue}>
          {item.menitTerlambat} menit
        </Text>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.infoLabel}>NOMINAL</Text>
        <Text style={styles.billAmount}>{formatRupiah(item.nominal)}</Text>
      </View>

      {item.pembayaran.length > 0 && (
        <View style={styles.paymentHistory}>
          <Text style={styles.paymentTitle}>Informasi Pembayaran</Text>

          {item.pembayaran.map((pembayaran) => (
            <View key={pembayaran.id} style={styles.paymentItem}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>STATUS PEMBAYARAN</Text>
                <Text style={styles.infoValue}>
                  {pembayaran.status === 'success'
                    ? 'Berhasil'
                    : pembayaran.status === 'pending'
                      ? 'Menunggu'
                      : 'Gagal'}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>METODE</Text>
                <Text style={styles.infoValue}>
                  {pembayaran.metode || '-'}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>WAKTU BAYAR</Text>
                <Text style={styles.infoValue}>
                  {formatTanggal(pembayaran.paidAt)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {item.pembayaran.length === 0 && (
        <Text style={styles.noPayment}>
          Belum terdapat catatan transaksi pembayaran.
        </Text>
      )}
    </View>
  );
}

export default function AslabKeuanganScreen() {
  const auth = useContext(AuthContext);
  const uid = auth?.user?.uid;

  const [data, setData] = useState<DataKeuanganAslab>(DATA_AWAL);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [jumlahBelumDibaca, setJumlahBelumDibaca] = useState(0);

  const [filter, setFilter] = useState<'semua' | 'belum_dibayar' | 'lunas'>(
    'semua',
  );

  const muatData = useCallback(async () => {
    if (!uid) {
      setError('Akun Aslab tidak ditemukan.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const hasil = await ambilDataKeuanganAslab(uid);
      setData(hasil);
    } catch (err) {
      console.error('[ERROR KEUANGAN ASLAB]', err);
      setError('Gagal mengambil data keuangan.');
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  useEffect(() => {
    if (!uid) return undefined;

    return pantauNotifikasi(
      uid,
      (notifikasi) => {
        setJumlahBelumDibaca(
          notifikasi.filter((item) => !item.dibaca).length,
        );
      },
      (listenerError) => {
        console.error('[ERROR BADGE NOTIFIKASI ASLAB]', listenerError);
      },
    );
  }, [uid]);

  const daftarTagihan = data.daftarTagihan.filter((item) => {
    if (filter === 'semua') return true;
    return item.status === filter;
  });

  if (loading) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.page}
          showsVerticalScrollIndicator={false}
        >
          <AslabScreenHeader
            title="Keuangan"
            subtitle="Ringkasan tagihan dan informasi pembayaran denda praktikum."
            jumlahBelumDibaca={jumlahBelumDibaca}
            onPressNotifikasi={() => router.push('/aslab/notifikasi')}
          />
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={WARNA.primary} />
            <Text style={styles.loadingText}>Memuat data keuangan...</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <AslabScreenHeader
          title="Keuangan"
          subtitle="Ringkasan tagihan dan informasi pembayaran denda praktikum."
          jumlahBelumDibaca={jumlahBelumDibaca}
          onPressNotifikasi={() => router.push('/aslab/notifikasi')}
        />

        {!!error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={muatData}>
              <Text style={styles.retryText}>Coba lagi</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ringkasan Keuangan</Text>

          <View style={styles.summaryGrid}>
            <KartuRingkasan
              judul="Total Tagihan"
              jumlah={data.ringkasan.jumlahTagihan}
              keterangan={formatRupiah(data.ringkasan.totalTagihan)}
            />

            <KartuRingkasan
              judul="Belum Dibayar"
              jumlah={data.ringkasan.jumlahBelumDibayar}
              keterangan={formatRupiah(data.ringkasan.totalBelumDibayar)}
            />

            <KartuRingkasan
              judul="Sudah Lunas"
              jumlah={data.ringkasan.jumlahLunas}
              keterangan={formatRupiah(data.ringkasan.totalLunas)}
            />
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Daftar Tagihan</Text>
            <Text style={styles.sectionCount}>
              {daftarTagihan.length} data
            </Text>
          </View>

          <View style={styles.filterContainer}>
            {[
              { label: 'Semua', value: 'semua' },
              { label: 'Belum Dibayar', value: 'belum_dibayar' },
              { label: 'Lunas', value: 'lunas' },
            ].map((item) => {
              const aktif = filter === item.value;

              return (
                <Pressable
                  key={item.value}
                  onPress={() =>
                    setFilter(
                      item.value as 'semua' | 'belum_dibayar' | 'lunas',
                    )
                  }
                  style={({ pressed }) => [
                    styles.filterButton,
                    aktif && styles.filterButtonActive,
                    pressed && globalStyles.buttonPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      aktif && styles.filterTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {daftarTagihan.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>◇</Text>
              <Text style={styles.emptyText}>
                {data.daftarTagihan.length === 0
                  ? 'Belum ada data tagihan untuk praktikum yang kamu kelola.'
                  : 'Tidak ada tagihan pada kategori ini.'}
              </Text>
            </View>
          ) : (
            daftarTagihan.map((item) => (
              <KartuTagihan key={item.id} item={item} />
            ))
          )}
        </View>

        <View style={styles.noteCard}>
          <Text style={styles.noteTitle}>Informasi</Text>
          <Text style={styles.noteText}>
            Halaman ini hanya menampilkan informasi tagihan dan pembayaran.
            Perubahan status pembayaran dilakukan melalui proses pembayaran
            yang telah disediakan oleh sistem.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: WARNA.bg,
  },
  page: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 24,
  },
  section: {
    gap: 14,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: WARNA.text,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionCount: {
    fontSize: 12,
    color: WARNA.textMuted,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  summaryCard: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: WARNA.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 16,
    gap: 6,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: WARNA.textMuted,
  },
  summaryNumber: {
    fontSize: 27,
    fontWeight: '800',
    color: WARNA.primary,
  },
  summaryDescription: {
    fontSize: 11,
    color: WARNA.textMuted,
  },
  filterContainer: {
    flexDirection: 'row',
    padding: 5,
    borderRadius: 14,
    backgroundColor: WARNA.soft,
    gap: 5,
  },
  filterButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 10,
  },
  filterButtonActive: {
    backgroundColor: WARNA.primary,
  },
  filterText: {
    fontSize: 11,
    fontWeight: '600',
    color: WARNA.textMuted,
    textAlign: 'center',
  },
  filterTextActive: {
    color: WARNA.surface,
    fontWeight: '800',
  },
  billCard: {
    backgroundColor: WARNA.bg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 17,
    gap: 11,
  },
  billTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  billInfo: {
    flex: 1,
    gap: 4,
  },
  billName: {
    fontSize: 14,
    fontWeight: '700',
    color: WARNA.text,
  },
  billNim: {
    fontSize: 11,
    color: WARNA.textMuted,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
  },
  statusLunas: {
    backgroundColor: WARNA.highlight,
  },
  statusBelum: {
    backgroundColor: 'rgba(53, 193, 194, 0.16)',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
    color: WARNA.text,
  },
  divider: {
    height: 1,
    backgroundColor: WARNA.border,
    marginVertical: 3,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: WARNA.textMuted,
  },
  infoValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 11,
    fontWeight: '600',
    color: WARNA.text,
  },
  billAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: WARNA.primary,
  },
  paymentHistory: {
    gap: 10,
    marginTop: 5,
    padding: 12,
    borderRadius: 12,
    backgroundColor: WARNA.soft,
  },
  paymentTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: WARNA.text,
  },
  paymentItem: {
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: WARNA.border,
  },
  noPayment: {
    fontSize: 11,
    color: WARNA.textMuted,
    fontStyle: 'italic',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WARNA.soft,
    borderRadius: 14,
    paddingVertical: 28,
    paddingHorizontal: 20,
    gap: 8,
  },
  emptyIcon: {
    fontSize: 26,
    color: WARNA.accent,
  },
  emptyText: {
    fontSize: 13,
    color: WARNA.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  noteCard: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: WARNA.surface,
    borderWidth: 1,
    borderColor: WARNA.border,
    gap: 7,
  },
  noteTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: WARNA.text,
  },
  noteText: {
    fontSize: 11,
    lineHeight: 18,
    color: WARNA.textMuted,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: WARNA.textMuted,
  },
  errorCard: {
    backgroundColor: 'rgba(181, 24, 95, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(181, 24, 95, 0.2)',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  errorText: {
    fontSize: 12,
    color: WARNA.primary,
    fontWeight: '600',
  },
  retryText: {
    fontSize: 12,
    fontWeight: '700',
    color: WARNA.primary,
  },
});
