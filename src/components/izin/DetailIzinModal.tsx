import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, palette } from '../../constants/theme';
import type { DataKartuIzin, StatusKartuIzin } from './KartuIzin';

type DetailIzinModalProps = DataKartuIzin & {
  visible: boolean;
  onClose: () => void;
  onTolak?: () => void;
  onTerima?: () => void;
};

const LABEL_STATUS: Record<StatusKartuIzin, string> = {
  menunggu: 'Menunggu',
  diterima: 'Disetujui',
  ditolak: 'Ditolak',
};

const WARNA_STATUS: Record<StatusKartuIzin, { bg: string; text: string }> = {
  menunggu: { bg: palette.teal[100], text: palette.teal[40] },
  diterima: { bg: palette.green[95], text: palette.green[40] },
  ditolak: { bg: palette.pink[95], text: palette.pink[40] },
};

function BarisWaktu({ label, waktu }: { label: string; waktu: string }) {
  return (
    <View style={styles.timeRow}>
      <Text style={styles.timeLabel}>{label}</Text>
      <Text style={styles.timeValue}>{waktu}</Text>
    </View>
  );
}

export default function DetailIzinModal({
  visible,
  onClose,
  onTolak,
  onTerima,
  nama,
  nim,
  judulSesi,
  status,
  sentimen,
  alasan,
  diajukanPada,
  diputuskanPada,
}: DetailIzinModalProps) {
  const dapatDiputuskan = status === 'menunggu' && (onTolak || onTerima);
  const ikonStatus =
    status === 'menunggu'
      ? 'time-outline'
      : status === 'diterima'
        ? 'checkmark-circle-outline'
        : 'close-circle-outline';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.topRow}>
              <View style={styles.heading}>
                <Text style={styles.name}>{nama || 'Praktikan'}</Text>
                <Text style={styles.identity}>{nim ? `NIM ${nim}` : 'NIM tidak tersedia'}</Text>
                <Text style={styles.session}>{judulSesi}</Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup rincian izin"
                hitSlop={8}
                onPress={onClose}
                style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={21} color={colors.text} />
              </Pressable>
            </View>

            <View style={styles.reasonBox}>
              <Text style={styles.sectionLabel}>ALASAN IZIN</Text>
              <Text style={styles.reason}>{alasan || 'Alasan tidak tersedia.'}</Text>
            </View>

            <View style={styles.sentimentBox}>
              <View style={styles.sentimentHeading}>
                <Ionicons name="sparkles-outline" size={17} color={colors.textMuted} />
                <Text style={styles.sectionLabel}>SENTIMEN AI</Text>
              </View>
              <Text
                style={[
                  styles.sentiment,
                  sentimen?.toLowerCase() === 'negatif' && styles.negativeSentiment,
                ]}
              >
                {sentimen ? sentimen.charAt(0).toUpperCase() + sentimen.slice(1) : 'Tidak tersedia'}
              </Text>
            </View>

            <View
              style={[
                styles.sentimentBox,
                { backgroundColor: WARNA_STATUS[status].bg },
              ]}
            >
              <View style={styles.sentimentHeading}>
                <Ionicons
                  name={ikonStatus}
                  size={17}
                  color={WARNA_STATUS[status].text}
                />
                <Text style={[styles.sectionLabel, { color: WARNA_STATUS[status].text }]}>
                  STATUS
                </Text>
              </View>
              <Text style={[styles.sentiment, { color: WARNA_STATUS[status].text }]}>
                {LABEL_STATUS[status]}
              </Text>
            </View>

            <View style={styles.timeSection}>
              <BarisWaktu label="Diajukan" waktu={diajukanPada || 'Waktu tidak tersedia'} />
              <BarisWaktu
                label="Diputuskan"
                waktu={
                  status === 'menunggu'
                    ? 'Belum diputuskan'
                    : diputuskanPada || 'Waktu tidak tersedia'
                }
              />
            </View>
          </ScrollView>

          {dapatDiputuskan ? (
            <View style={styles.actions}>
              {onTolak ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={onTolak}
                  style={({ pressed }) => [styles.actionButton, styles.rejectButton, pressed && styles.pressed]}
                >
                  <Text style={styles.rejectText}>Tolak</Text>
                </Pressable>
              ) : null}
              {onTerima ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={onTerima}
                  style={({ pressed }) => [styles.actionButton, styles.acceptButton, pressed && styles.pressed]}
                >
                  <Text style={styles.acceptText}>Terima</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: colors.scrim,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '90%',
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: colors.bg,
  },
  content: { padding: 20, gap: 16 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  heading: { flex: 1, gap: 4 },
  eyebrow: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  name: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 4 },
  identity: { color: colors.textMuted, fontSize: 12 },
  closeButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: palette.teal[100],
  },
  pressed: { opacity: 0.7 },
  section: { gap: 5 },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  session: { color: colors.text, fontSize: 11, marginTop: 2, fontWeight: '700' },
  reasonBox: {
    padding: 13,
    gap: 7,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.bg,
  },
  reason: { color: colors.text, fontSize: 13, lineHeight: 20 },
  sentimentBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    backgroundColor: palette.teal[100],
  },
  sentimentHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sentiment: { color: colors.text, fontSize: 13, fontWeight: '800' },
  negativeSentiment: { color: colors.primary },
  timeSection: { gap: 10 },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  timeLabel: { color: colors.textMuted, fontSize: 11 },
  timeValue: { flex: 1, color: colors.text, fontSize: 11, textAlign: 'right' },
  actions: { flexDirection: 'row', gap: 10, padding: 20, paddingTop: 0 },
  actionButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  rejectButton: { borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.bg },
  rejectText: { color: colors.primary, fontSize: 13, fontWeight: '800' },
  acceptButton: { backgroundColor: colors.highlight },
  acceptText: { color: colors.text, fontSize: 13, fontWeight: '800' },
});
