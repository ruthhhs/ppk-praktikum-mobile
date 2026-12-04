import { router } from 'expo-router';
import { useMemo, useState } from "react";
import {
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, palette } from "../../constants/theme";
import HeaderPages from '@/components/ui/HeaderPages';
import FilterChips, { type FilterChipOption } from '@/components/ui/FilterChips';
import DetailIzinModal from '@/components/izin/DetailIzinModal';
import {
    useAsistenWorkflowStore,
    type PengajuanIzin,
} from "../asisten/AsistenWorkflowStore";
import KartuIzin from '../../components/izin/KartuIzin';

type Filter = PengajuanIzin['status'];
type Decision = "diterima" | "ditolak";

const opsiFilter = (pendingCount: number): FilterChipOption<Filter>[] => [
  {
    id: 'menunggu',
    label: pendingCount > 0 ? `Menunggu (${pendingCount > 99 ? '99+' : pendingCount})` : 'Menunggu',
  },
  { id: 'diterima', label: 'Disetujui' },
  { id: 'ditolak', label: 'Ditolak' },
];

const TEKS_KOSONG: Record<Filter, string> = {
  menunggu: 'Tidak ada pengajuan menunggu',
  diterima: 'Tidak ada pengajuan disetujui',
  ditolak: 'Tidak ada pengajuan ditolak',
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

export default function AsistenIzinScreen() {
  const { pengajuan, sesi, putuskanIzin } = useAsistenWorkflowStore();
  const [filter, setFilter] = useState<Filter>("menunggu");
  const [selected, setSelected] = useState<{
    item: PengajuanIzin;
    decision: Decision;
  } | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PengajuanIzin | null>(null);
  const [feedback, setFeedback] = useState("");

  const filtered = useMemo(
    () =>
      pengajuan
        .filter((item) => item.status === filter)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [filter, pengajuan],
  );

  async function confirmDecision() {
    if (!selected) return;
    const result = await putuskanIzin(selected.item.id, selected.decision);
    setSelected(null);
    setFeedback(result.message);
  }

  function batalKonfirmasi() {
    const item = selected?.item;
    setSelected(null);
    if (item) setSelectedDetail(item);
  }

  const pendingCount = pengajuan.filter(
    (item) => item.status === "menunggu",
  ).length;

  function kembali() {
    if (router.canGoBack()) router.back();
    else router.replace('/asisten/beranda');
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.pageHeader}>
          <HeaderPages
            title="Pengajuan Izin"
            onBackPress={kembali}
          />
        </View>

        {feedback ? (
          <Text accessibilityRole="alert" style={styles.feedback}>
            {feedback}
          </Text>
        ) : null}

        <View style={styles.filters}>
          <FilterChips
            options={opsiFilter(pendingCount)}
            selected={filter}
            onSelect={setFilter}
          />
        </View>

        {filtered.length ? (
          filtered.map((item) => {
            const session = sesi.find((entry) => entry.id === item.sesiId);
            return (
              <KartuIzin
                key={item.id}
                nama={item.nama}
                nim={item.nim}
                judulSesi={
                  session
                    ? `${session.praktikum} ${session.kelas} - Pertemuan ${session.pertemuanKe}`
                    : 'Sesi tidak ditemukan'
                }
                status={item.status}
                onPress={() => setSelectedDetail(item)}
              />
            );
          })
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>
              {TEKS_KOSONG[filter]}
            </Text>
          </View>
        )}
      </ScrollView>

      <DetailIzinModal
        visible={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        nama={selectedDetail?.nama}
        nim={selectedDetail?.nim}
        judulSesi={
          selectedDetail
            ? (() => {
                const session = sesi.find((entry) => entry.id === selectedDetail.sesiId);
                return session
                  ? `${session.praktikum} ${session.kelas} - Pertemuan ${session.pertemuanKe}`
                  : 'Sesi tidak ditemukan';
              })()
            : ''
        }
        status={selectedDetail?.status ?? 'menunggu'}
        sentimen={
          selectedDetail?.statusKlasifikasi === 'berhasil'
            ? selectedDetail.kategoriAI
            : undefined
        }
        alasan={selectedDetail?.alasan ?? ''}
        diajukanPada={selectedDetail ? formatDate(selectedDetail.createdAt) : ''}
        diputuskanPada={
          selectedDetail?.reviewedAt
            ? formatDate(selectedDetail.reviewedAt)
            : undefined
        }
        onTolak={
          selectedDetail
            ? () => {
                setSelected({ item: selectedDetail, decision: 'ditolak' });
                setSelectedDetail(null);
              }
            : undefined
        }
        onTerima={
          selectedDetail
            ? () => {
                setSelected({ item: selectedDetail, decision: 'diterima' });
                setSelectedDetail(null);
              }
            : undefined
        }
      />

      <Modal
        visible={!!selected}
        transparent
        animationType="fade"
        onRequestClose={batalKonfirmasi}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.eyebrow}>KEPUTUSAN ASISTEN</Text>
            <Text style={styles.modalTitle}>
              {selected?.decision === "diterima"
                ? "Terima pengajuan izin?"
                : "Tolak pengajuan izin?"}
            </Text>
            <Text style={styles.modalDescription}>
              Keputusan ini akan terlihat oleh praktikan. Hasil klasifikasi AI
              hanya informasi pendukung.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                onPress={batalKonfirmasi}
                style={[styles.modalButton, styles.cancelButton]}
              >
                <Text style={styles.cancelText}>Kembali</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={confirmDecision}
                style={[
                  styles.modalButton,
                  selected?.decision === "ditolak"
                    ? styles.rejectButton
                    : styles.acceptButton,
                ]}
              >
                <Text
                  style={
                    selected?.decision === "ditolak"
                      ? styles.rejectText
                      : styles.acceptText
                  }
                >
                  {selected?.decision === "ditolak"
                    ? "Tolak izin"
                    : "Terima izin"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 34 },
  pageHeader: { marginBottom: 17 },
  eyebrow: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  countBubble: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.highlight,
  },
  countText: { color: colors.text, fontSize: 17, fontWeight: "800" },
  feedback: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 18,
    backgroundColor: colors.highlight,
    padding: 11,
    borderRadius: 10,
    marginBottom: 12,
  },
  filters: { marginBottom: 14 },
  filterButton: {
    flex: 1,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    backgroundColor: colors.bg,
  },
  filterButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  filterTextActive: { color: colors.bg },
  requestCard: {
    padding: 15,
    marginBottom: 11,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
    filterContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  filterBadge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.highlight,
  },
  filterBadgeActive: { backgroundColor: colors.bg },
  filterBadgeText: { color: colors.text, fontSize: 11, fontWeight: '800' },
  filterBadgeTextActive: { color: colors.primary },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 9,
  },
  studentInfo: { flex: 1 },
  studentName: { color: colors.text, fontSize: 15, fontWeight: "800" },
  studentMeta: { color: colors.textMuted, fontSize: 11, marginTop: 4 },
  status: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9 },
  statusWaiting: { backgroundColor: colors.highlight },
  statusAccepted: { backgroundColor: colors.accent },
  statusRejected: { backgroundColor: colors.primary },
  statusText: { color: colors.text, fontSize: 10, fontWeight: "800" },
  statusTextLight: { color: colors.bg },
  sessionInfo: {
    padding: 10,
    marginTop: 13,
    borderRadius: 10,
    backgroundColor: colors.bg,
  },
  sessionLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  sessionTitle: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "700",
    marginTop: 4,
  },
  reasonLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginTop: 14,
  },
  reason: { color: colors.text, fontSize: 13, lineHeight: 19, marginTop: 5 },
  classification: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    padding: 10,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.bg,
  },
  classificationLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  classificationValue: {
    flex: 1,
    color: colors.text,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
  },
  classificationFailed: { color: colors.primary },
  timestamp: { color: colors.textMuted, fontSize: 10, marginTop: 11 },
  reviewedText: {
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },
  decisionActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 13,
  },
  decisionButton: {
    minWidth: 84,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  rejectButton: {
    borderWidth: 1,
    borderColor: "rgba(181,24,95,0.35)",
    backgroundColor: colors.bg,
  },
  rejectText: { color: colors.primary, fontSize: 12, fontWeight: "800" },
  acceptButton: { backgroundColor: colors.highlight },
  acceptText: { color: colors.text, fontSize: 12, fontWeight: "800" },
  emptyState: {
    alignItems: "center",
    padding: 30,
    borderRadius: 14,
    backgroundColor: palette.teal[100],
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 5,
    fontStyle: "italic",
  },
  modalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    backgroundColor: colors.scrim,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 420,
    padding: 20,
    borderRadius: 16,
    backgroundColor: colors.bg,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 19,
    lineHeight: 25,
    fontWeight: "800",
    marginTop: 6,
  },
  modalDescription: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 15,
  },
  modalActions: { flexDirection: "row", gap: 9 },
  modalButton: {
    flex: 1,
    minHeight: 43,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  cancelText: { color: colors.text, fontSize: 12, fontWeight: "700" },
});
