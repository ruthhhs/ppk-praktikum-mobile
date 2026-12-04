import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, palette } from '../../constants/theme';

export type StatusKartuIzin = 'menunggu' | 'diterima' | 'ditolak';

export type DataKartuIzin = {
  nama?: string;
  nim?: string;
  judulSesi: string;
  status: StatusKartuIzin;
  sentimen?: string;
  alasan: string;
  diajukanPada: string;
  diputuskanPada?: string;
};

export type KartuIzinProps = Pick<
  DataKartuIzin,
  'nama' | 'nim' | 'judulSesi' | 'status'
> & {
  onPress: () => void;
};

const LABEL_STATUS: Record<StatusKartuIzin, string> = {
  menunggu: 'Menunggu',
  diterima: 'Disetujui',
  ditolak: 'Ditolak',
};

const GAYA_STATUS: Record<StatusKartuIzin, { bg: string; teks: string }> = {
  menunggu: { bg: palette.teal[100], teks: palette.teal[40] },
  diterima: { bg: palette.green[95], teks: palette.green[40] },
  ditolak: { bg: palette.pink[95], teks: palette.pink[40] },
};

export default function KartuIzin({
  nama,
  nim,
  judulSesi,
  status,
  onPress,
}: KartuIzinProps) {
  const gayaStatus = GAYA_STATUS[status];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Lihat rincian izin ${nama ?? 'praktikan'}, status ${LABEL_STATUS[status]}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.identity}>
        <Text style={styles.name} numberOfLines={1}>
          {nama || 'Praktikan'}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {nim ? `NIM ${nim}` : 'NIM tidak tersedia'}
        </Text>
        <Text style={styles.session} numberOfLines={1}>
          {judulSesi}
        </Text>
      </View>

      <View style={styles.trailing}>
        <View style={[styles.status, { backgroundColor: gayaStatus.bg }]}>
          <Text style={[styles.statusText, { color: gayaStatus.teks }]} numberOfLines={1}>
            {LABEL_STATUS[status]}
          </Text>
        </View>
        {/* <Ionicons name="chevron-forward" size={20} color={colors.text} /> */}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 11,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.bg,
  },
  pressed: { opacity: 0.76 },
  identity: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: 17, fontWeight: '800' },
  meta: { color: colors.text, fontSize: 11, marginTop: 1 },
  session: { color: colors.text, fontSize: 11, marginTop: 6, fontWeight: '700' },
  trailing: { alignItems: 'center', justifyContent: 'center', gap: 7 },
  status: {
    minWidth: 62,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
  },
  statusText: { fontSize: 10, fontWeight: '700' },
});
