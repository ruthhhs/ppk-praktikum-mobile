import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, palette } from '@/constants/theme';
import { formatRentang, formatTanggalSingkat } from './format';
import StatusBadgeSesi, { LABEL_STATUS_SESI } from './StatusBadgeSesi';
import type { DataSesi } from './types';

// Kartu sesi bersama (PM1). Murni presentasional: tidak memanggil hook/Firestore.
// Dipakai Beranda Asprak (B) dan Praktikan (C) untuk sesi belum dibuka dan ditutup.
// Isi yang berbeda per peran (jumlah hadir, status presensi, tombol) masuk lewat `footer`.

export interface SesiCardProps {
  sesi: DataSesi;
  namaPraktikum: string;
  /** Layout role: detail asprak tiga baris, aslab ditambah daftar asisten. */
  variant?: 'default' | 'asprak' | 'praktikan' | 'aslab';
  /** Nama asprak yang ditugaskan pada kelas; tampil pada layout aslab. */
  namaAsisten?: string[];
  /** Override badge sesi untuk jadwal aslab atau status presensi praktikan. */
  badge?: {
    label: string;
    tone: 'mendatang' | 'sukses' | 'gagal' | 'netral';
  };
  /** Keterangan ringkas di bawah detail, misalnya status menunggu praktikan. */
  keterangan?: string;
  /** Bila diisi, seluruh kartu dapat diketuk. */
  onPress?: () => void;
  /** Slot bawah kartu, diisi pemakai sesuai perannya. */
  footer?: ReactNode;
}

export default function SesiCard({
  sesi,
  namaPraktikum,
  variant = 'default',
  namaAsisten = [],
  badge,
  keterangan,
  onPress,
  footer,
}: SesiCardProps) {
  const isi = (
    <>
      <View style={styles.baris}>
        <View style={styles.judulBlok}>
          <Text style={styles.nama}>{namaPraktikum}</Text>
          <Text style={styles.meta}>
            {variant === 'aslab'
              ? `Pertemuan ${sesi.pertemuanKe}`
              : `Pertemuan ${sesi.pertemuanKe} · Kelas ${sesi.kelas}`}
          </Text>
        </View>
        {badge ? (
          <StatusBadgeSesi label={badge.label} tone={badge.tone} />
        ) : (
          <StatusBadgeSesi status={sesi.status} />
        )}
      </View>

      <View style={styles.garis} />

      {variant !== 'default' ? (
        <View style={styles.detailAslab}>
          <BarisInfo label="TANGGAL" nilai={formatTanggalPanjang(sesi.tanggal)} />
          <BarisInfo label="WAKTU" nilai={formatRentang(sesi.jamMulai, sesi.jamSelesai)} />
          <BarisInfo label="LOKASI" nilai={sesi.lab} />
          {variant === 'aslab' ? (
            <BarisInfo label="ASISTEN" nilai={namaAsisten.length ? namaAsisten.join(' & ') : '-'} />
          ) : null}
        </View>
      ) : <View style={styles.grid}>
        <View style={styles.blok}>
          <Text style={styles.label}>WAKTU</Text>
          <Text style={styles.nilai}>{formatTanggalSingkat(sesi.tanggal)}</Text>
          <Text style={styles.subNilai}>
            {formatRentang(sesi.jamMulai, sesi.jamSelesai)}
          </Text>
        </View>
        <View style={styles.blok}>
          <Text style={styles.label}>LOKASI</Text>
          <Text style={styles.nilai}>Kelas {sesi.kelas}</Text>
          <Text style={styles.subNilai}>{sesi.lab}</Text>
        </View>
      </View>}

      {keterangan ? <Text style={styles.keterangan}>{keterangan}</Text> : null}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </>
  );

  if (!onPress) return <View style={styles.kartu}>{isi}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Buka sesi ${namaPraktikum}, pertemuan ${sesi.pertemuanKe}, ${badge?.label ?? LABEL_STATUS_SESI[sesi.status]}`}
      onPress={onPress}
      style={({ pressed }) => [styles.kartu, pressed && styles.ditekan]}
    >
      {isi}
    </Pressable>
  );
}

function formatTanggalPanjang(tanggal: string) {
  if (!tanggal || !tanggal.includes('-')) return tanggal || '-';
  const [tahun, bulan, hari] = tanggal.split('-').map(Number);
  return new Date(tahun, bulan - 1, hari).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function BarisInfo({ label, nilai }: { label: string; nilai: string }) {
  return (
    <View style={styles.barisInfo}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.nilaiInfo}>{nilai}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  kartu: {
    backgroundColor: colors.bg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  ditekan: { opacity: 0.85 },
  baris: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  judulBlok: { flex: 1 },
  nama: { fontSize: 16, fontWeight: '700', color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  garis: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 12,
  },
  grid: { flexDirection: 'row', gap: 16 },
  detailAslab: { gap: 10 },
  barisInfo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  nilaiInfo: { flex: 1, textAlign: 'right', fontSize: 12, fontWeight: '600', color: colors.text },
  blok: { flex: 1 },
  label: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: colors.textMuted,
  },
  nilai: { fontSize: 12, fontWeight: '600', color: colors.text, marginTop: 4 },
  subNilai: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  keterangan: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
    marginTop: 12,
  },
  footer: { marginTop: 12 },
});
