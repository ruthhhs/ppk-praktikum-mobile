import { StyleSheet, Text, View } from 'react-native';
import type { SesiStatus } from '@/data/types';

// Badge seragam semua peran (PRD bagian 4):
// dibuka hijau, belum_dibuka pink, ditutup abu-abu.
export const LABEL_STATUS_SESI: Record<SesiStatus, string> = {
  belum_dibuka: 'Belum dibuka',
  dibuka: 'Dibuka',
  ditutup: 'Ditutup',
};

const GAYA: Record<SesiStatus, { latar: string; teks: string; titik?: string }> = {
  dibuka: { latar: '#DCFCE7', teks: '#166534', titik: '#16A34A' },
  belum_dibuka: { latar: '#FCE7F3', teks: '#9D174D' },
  ditutup: { latar: '#E5E7EB', teks: '#4B5563' },
};

export interface StatusBadgeSesiProps {
  status?: SesiStatus;
  /** Tampilan status jadwal atau presensi yang bukan status sesi. */
  label?: string;
  tone?: 'mendatang' | 'sukses' | 'gagal' | 'netral';
}

const GAYA_TAMBAHAN = {
  mendatang: { latar: 'rgba(96, 227, 227, 0.16)', teks: '#305d62' },
  sukses: { latar: '#eafcdc', teks: '#4e7b1a' },
  gagal: { latar: '#ffececca', teks: '#ca3434' },
  netral: { latar: '#E5E7EB', teks: '#4B5563' },
} as const;
type GayaBadge = { latar: string; teks: string; titik?: string };

export default function StatusBadgeSesi({
  status,
  label,
  tone,
}: StatusBadgeSesiProps) {
  const gaya: GayaBadge = tone
    ? GAYA_TAMBAHAN[tone]
    : GAYA[status ?? 'belum_dibuka'];
  const teksLabel = label ?? LABEL_STATUS_SESI[status ?? 'belum_dibuka'];
  return (
    <View
      style={[styles.badge, { backgroundColor: gaya.latar }]}
      accessibilityLabel={`Status: ${teksLabel}`}
    >
      {gaya.titik ? (
        <View style={[styles.titik, { backgroundColor: gaya.titik }]} />
      ) : null}
      <Text style={[styles.teks, { color: gaya.teks }]}>
        {teksLabel}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  titik: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  teks: {
    fontSize: 11,
    fontWeight: '700',
  },
});
