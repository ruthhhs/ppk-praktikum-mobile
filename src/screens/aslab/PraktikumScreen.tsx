
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { query, where } from "@react-native-firebase/firestore";

import { colors } from "../../constants/theme";
import type { PraktikumDoc } from "../../data/firestoreType";
import { useAuth } from "../../hooks/useAuth";
import {
  addDocument,
  firestoreRefs,
  listenCollection,
  serverTimestamp,
  updateDocument,
} from "../../services/firebase/firestore";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

type PraktikumData = Pick<
  PraktikumDoc,
  | "nama"
  | "deskripsi"
  | "aktif"
  | "graceMenit"
  | "dendaNominal"
> & {
  id: string;
};

type FilterStatus = "semua" | "aktif" | "nonaktif";

type Draft = {
  nama: string;
  deskripsi: string;
  graceMenit: string;
  dendaNominal: string;
};

type PendingAction = {
  id: string;
  nama: string;
  mode: "aktifkan" | "nonaktifkan";
};

const FILTERS: { id: FilterStatus; label: string }[] = [
  { id: "semua", label: "Semua" },
  { id: "aktif", label: "Aktif" },
  { id: "nonaktif", label: "Nonaktif" },
];

const EMPTY_DRAFT: Draft = {
  nama: "",
  deskripsi: "",
  graceMenit: "0",
  dendaNominal: "0",
};

// --------------------------------------------------
// HELPER
// --------------------------------------------------

function errorMessage(error: unknown) {
  const code =
    typeof error === "object" && error && "code" in error
      ? String(error.code)
      : "unknown";

  if (code.includes("permission-denied")) {
    return "Akses Firestore ditolak oleh Rules.";
  }

  if (code.includes("unavailable")) {
    return "Firestore tidak tersedia. Periksa koneksi internet.";
  }

  return `Operasi Firestore gagal (${code}).`;
}

// --------------------------------------------------
// COMPONENT: FIELD
// --------------------------------------------------

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  helper,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: "default" | "numeric";
  helper?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>

      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={keyboardType}
        style={styles.input}
      />

      {helper ? <Text style={styles.helper}>{helper}</Text> : null}
    </View>
  );
}

// --------------------------------------------------
// COMPONENT: FILTER CHIPS
// --------------------------------------------------

function FilterChips({
  selected,
  onSelect,
}: {
  selected: FilterStatus;
  onSelect: (value: FilterStatus) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tabs}
    >
      {FILTERS.map((filter) => (
        <Pressable
          key={filter.id}
          accessibilityRole="button"
          accessibilityState={{ selected: selected === filter.id }}
          onPress={() => onSelect(filter.id)}
          style={[
            styles.tab,
            selected === filter.id && styles.tabSelected,
          ]}
        >
          <Text
            style={[
              styles.tabText,
              selected === filter.id && styles.tabTextSelected,
            ]}
          >
            {filter.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

// --------------------------------------------------
// COMPONENT: RECORD CARD
// --------------------------------------------------

function RecordCard({
  item,
  onEdit,
  onToggle,
}: {
  item: PraktikumData;
  onEdit: () => void;
  onToggle: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardCopy}>
          <Text style={styles.cardTitle}>{item.nama}</Text>

          <Text style={styles.cardDetail}>
            {item.deskripsi || "Tanpa deskripsi"}
          </Text>
        </View>

        <Text
          style={[
            styles.badge,
            item.aktif ? styles.badgeActive : styles.badgeInactive,
          ]}
        >
          {item.aktif ? "Aktif" : "Nonaktif"}
        </Text>
      </View>

      <View style={styles.infoContainer}>
        <View style={styles.infoItem}>
          <Text style={styles.infoLabel}>Grace period</Text>
          <Text style={styles.infoValue}>
            {item.graceMenit ?? 0} menit
          </Text>
        </View>

        <View style={styles.infoItem}>
          <Text style={styles.infoLabel}>Denda</Text>
          <Text style={styles.infoValue}>
            Rp {(item.dendaNominal ?? 0).toLocaleString("id-ID")}
          </Text>
        </View>
      </View>

      <View style={styles.cardActions}>
        <Pressable
          accessibilityRole="button"
          onPress={onEdit}
          style={styles.actionButton}
        >
          <Text style={styles.actionText}>Ubah</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onToggle}
          style={[styles.actionButton, styles.secondaryAction]}
        >
          <Text style={[styles.actionText, styles.secondaryActionText]}>
            {item.aktif ? "Nonaktifkan" : "Aktifkan"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// --------------------------------------------------
// MAIN SCREEN
// --------------------------------------------------

export default function PraktikumScreen() {
  const { user, role } = useAuth();
  const uid = user?.uid;

  // DATA
  const [praktikum, setPraktikum] = useState<PraktikumData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // FILTER DAN SEARCH
  const [filter, setFilter] = useState<FilterStatus>("semua");
  const [search, setSearch] = useState("");

  // FORM
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState("");

  // KONFIRMASI AKTIF/NONAKTIF
  const [pendingAction, setPendingAction] =
    useState<PendingAction | null>(null);
  const [confirmError, setConfirmError] = useState("");

  // STATUS OPERASI
  const [busy, setBusy] = useState(false);

  // --------------------------------------------------
  // LISTEN FIRESTORE
  // --------------------------------------------------

  useEffect(() => {
    if (role !== "aslab" || !uid) {
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setError("");

    // Aslab hanya mengambil praktikum yang UID-nya
    // terdaftar dalam array aslabUids.
    const praktikumQuery = query(
      firestoreRefs.praktikum(),
      where("aslabUids", "array-contains", uid),
    );

    const unsubscribe = listenCollection(
      praktikumQuery,
      (items) => {
        setPraktikum(
          items.map((item) => ({
            id: item.id,
            nama: item.nama,
            deskripsi: item.deskripsi,
            aktif: item.aktif,
            graceMenit: item.graceMenit,
            dendaNominal: item.dendaNominal,
          })),
        );

        setLoading(false);
      },
      (reason) => {
        setError(errorMessage(reason));
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [role, uid]);

  // --------------------------------------------------
  // FILTER DAN SEARCH DATA
  // --------------------------------------------------

  const filteredPraktikum = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("id-ID");

    return praktikum.filter((item) => {
      const cocokSearch =
        `${item.nama} ${item.deskripsi}`
          .toLocaleLowerCase("id-ID")
          .includes(keyword);

      const cocokFilter =
        filter === "semua" ||
        (filter === "aktif" && item.aktif) ||
        (filter === "nonaktif" && !item.aktif);

      return cocokSearch && cocokFilter;
    });
  }, [praktikum, search, filter]);

  const activeCount = praktikum.filter((item) => item.aktif).length;

  // --------------------------------------------------
  // FORM HANDLERS
  // --------------------------------------------------

  function updateDraft(field: keyof Draft, value: string) {
    setDraft((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openForm(id?: string) {
    setFormError("");
    setFeedback("");
    setEditingId(id ?? null);

    if (id) {
      const item = praktikum.find((entry) => entry.id === id);

      if (!item) return;

      setDraft({
        nama: item.nama,
        deskripsi: item.deskripsi,
        graceMenit: String(item.graceMenit ?? 0),
        dendaNominal: String(item.dendaNominal ?? 0),
      });
    } else {
      setDraft(EMPTY_DRAFT);
    }

    setFormOpen(true);
  }

  function closeForm() {
    if (busy) return;

    setFormOpen(false);
    setFormError("");
  }

  // --------------------------------------------------
  // SAVE PRAKTIKUM
  // --------------------------------------------------

  async function savePraktikum() {
    if (!uid) {
      setFormError("Sesi login tidak ditemukan.");
      return;
    }

    try {
      setBusy(true);
      setFormError("");

      const nama = draft.nama.trim();
      const deskripsi = draft.deskripsi.trim();

      const graceMenit = Number(draft.graceMenit);
      const dendaNominal = Number(draft.dendaNominal);

      if (!nama) {
        throw new Error("Nama praktikum wajib diisi.");
      }

      if (
        draft.graceMenit.trim() === "" ||
        !Number.isInteger(graceMenit) ||
        graceMenit < 0
      ) {
        throw new Error(
          "Grace period harus berupa bilangan bulat minimal 0.",
        );
      }

      if (
        draft.dendaNominal.trim() === "" ||
        !Number.isInteger(dendaNominal) ||
        dendaNominal < 0
      ) {
        throw new Error(
          "Nominal denda harus berupa bilangan bulat minimal 0.",
        );
      }

      const value = {
        nama,
        deskripsi,
        graceMenit,
        dendaNominal,
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        // Tidak mengubah aktif dan aslabUids ketika edit.
        await updateDocument(
          firestoreRefs.praktikumDoc(editingId),
          value,
        );
      } else {
        // Praktikum baru otomatis dimiliki Aslab yang membuatnya.
        await addDocument(firestoreRefs.praktikum(), {
          ...value,
          aktif: true,
          praktikanUids: [],
          aslabUids: [uid],
          createdAt: serverTimestamp(),
        });
      }

      setFormOpen(false);
      setFeedback("Data praktikum berhasil disimpan.");
    } catch (reason) {
      setFormError(
        reason instanceof Error
          ? reason.message
          : errorMessage(reason),
      );
    } finally {
      setBusy(false);
    }
  }

  // --------------------------------------------------
  // AKTIFKAN / NONAKTIFKAN
  // --------------------------------------------------

  function prepareToggle(item: PraktikumData) {
    setConfirmError("");
    setPendingAction({
      id: item.id,
      nama: item.nama,
      mode: item.aktif ? "nonaktifkan" : "aktifkan",
    });
  }

  async function confirmToggle() {
    if (!pendingAction) return;

    const aktif = pendingAction.mode === "aktifkan";

    try {
      setBusy(true);
      setConfirmError("");

      await updateDocument(
        firestoreRefs.praktikumDoc(pendingAction.id),
        {
          aktif,
          updatedAt: serverTimestamp(),
        },
      );

      setFeedback(
        `Praktikum berhasil ${aktif ? "diaktifkan" : "dinonaktifkan"}.`,
      );

      setPendingAction(null);
    } catch (reason) {
      setConfirmError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  if (role !== "aslab") {
    return (
      <SafeAreaView
        edges={["top", "left", "right"]}
        style={styles.safeArea}
      >
        <View style={styles.state}>
          <Text style={styles.emptyTitle}>Akses tidak tersedia</Text>
          <Text style={styles.helper}>
            Halaman ini hanya dapat diakses oleh Aslab.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={styles.safeArea}
    >
      <ScrollView contentContainerStyle={styles.content}>
        {/* HEADER */}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.back}
        >
          <Text style={styles.backArrow}>‹</Text>
          <Text style={styles.backText}>Kembali</Text>
        </Pressable>

        <Text style={styles.eyebrow}>AREA ASLAB</Text>
        <Text style={styles.title}>Kelola Praktikum</Text>
        <Text style={styles.subtitle}>
          Kelola data praktikum, grace period, dan nominal denda.
        </Text>

        {/* ERROR */}
        {error ? (
          <Text accessibilityRole="alert" style={styles.errorBanner}>
            {error}
          </Text>
        ) : null}

        {/* FEEDBACK */}
        {feedback ? (
          <Text accessibilityRole="alert" style={styles.feedback}>
            {feedback}
          </Text>
        ) : null}

        {/* SUMMARY */}
        <View style={styles.summary}>
          <Text style={styles.summaryNumber}>{activeCount}</Text>
          <Text style={styles.summaryLabel}>
            praktikum aktif
          </Text>
        </View>

        {/* FILTER */}
        <FilterChips
          selected={filter}
          onSelect={setFilter}
        />

        {/* HEADING DAN TOMBOL TAMBAH */}
        <View style={styles.headingRow}>
          <View style={styles.cardCopy}>
            <Text style={styles.sectionTitle}>Daftar Praktikum</Text>
            <Text style={styles.helper}>
              {filteredPraktikum.length} data
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => openForm()}
            style={styles.addButton}
          >
            <Text style={styles.addText}>＋ Tambah</Text>
          </Pressable>
        </View>

        {/* SEARCH */}
        <TextInput
          accessibilityLabel="Cari praktikum"
          value={search}
          onChangeText={setSearch}
          placeholder="Cari nama praktikum..."
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        {/* DATA */}
        {loading ? (
          <View style={styles.state}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.helper}>
              Memuat data Firestore...
            </Text>
          </View>
        ) : filteredPraktikum.length > 0 ? (
          filteredPraktikum.map((item) => (
            <RecordCard
              key={item.id}
              item={item}
              onEdit={() => openForm(item.id)}
              onToggle={() => prepareToggle(item)}
            />
          ))
        ) : (
          <View style={styles.state}>
            <Text style={styles.emptyTitle}>
              Belum ada data praktikum
            </Text>
            <Text style={styles.helper}>
              Praktikum yang dibuat akan muncul di sini.
            </Text>
          </View>
        )}
      </ScrollView>

      {/* ==========================================
          MODAL FORM PRAKTIKUM
      ========================================== */}

      <Modal
        visible={formOpen}
        transparent
        animationType="slide"
        onRequestClose={closeForm}
      >
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.eyebrow}>
              {editingId ? "UBAH DATA" : "DATA BARU"}
            </Text>

            <Text style={styles.modalTitle}>
              {editingId ? "Ubah Praktikum" : "Tambah Praktikum"}
            </Text>

            <ScrollView
              contentContainerStyle={styles.form}
              keyboardShouldPersistTaps="handled"
            >
              <Field
                label="Nama praktikum"
                value={draft.nama}
                onChangeText={(value) => updateDraft("nama", value)}
                placeholder="Contoh: Praktikum Struktur Data"
              />

              <Field
                label="Deskripsi"
                value={draft.deskripsi}
                onChangeText={(value) => updateDraft("deskripsi", value)}
                placeholder="Deskripsi praktikum"
              />

              <Field
                label="Grace period (menit)"
                value={draft.graceMenit}
                onChangeText={(value) =>
                  updateDraft("graceMenit", value)
                }
                placeholder="0"
                keyboardType="numeric"
                helper="Batas toleransi keterlambatan dalam menit."
              />

              <Field
                label="Nominal denda (Rp)"
                value={draft.dendaNominal}
                onChangeText={(value) =>
                  updateDraft("dendaNominal", value)
                }
                placeholder="0"
                keyboardType="numeric"
                helper="Masukkan 0 jika tidak ada denda."
              />

              {formError ? (
                <Text style={styles.errorText}>{formError}</Text>
              ) : null}

              <View style={styles.inline}>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={closeForm}
                  style={[styles.modalButton, styles.cancel]}
                >
                  <Text>Batal</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={savePraktikum}
                  style={[
                    styles.modalButton,
                    styles.save,
                    busy && styles.saveDisabled,
                  ]}
                >
                  <Text style={styles.saveText}>
                    {busy ? "Menyimpan..." : "Simpan"}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ==========================================
          MODAL KONFIRMASI AKTIF/NONAKTIF
      ========================================== */}

      <Modal
        visible={!!pendingAction}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!busy) setPendingAction(null);
        }}
      >
        <View style={styles.overlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.eyebrow}>KONFIRMASI</Text>

            <Text style={styles.modalTitle}>
              {pendingAction?.mode === "aktifkan"
                ? "Aktifkan Praktikum?"
                : "Nonaktifkan Praktikum?"}
            </Text>

            <Text style={styles.confirmText}>
              {pendingAction?.mode === "aktifkan"
                ? `Praktikum "${pendingAction?.nama}" akan diaktifkan kembali.`
                : `Praktikum "${pendingAction?.nama}" akan dinonaktifkan. Praktikum tidak dapat dipilih untuk kelas baru, tetapi data dan riwayat tetap tersimpan.`}
            </Text>

            {confirmError ? (
              <Text style={styles.errorText}>{confirmError}</Text>
            ) : null}

            <View style={styles.inline}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => setPendingAction(null)}
                style={[styles.modalButton, styles.cancel]}
              >
                <Text>Batal</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={confirmToggle}
                style={[
                  styles.modalButton,
                  styles.save,
                  busy && styles.saveDisabled,
                ]}
              >
                <Text style={styles.saveText}>
                  {busy
                    ? "Memproses..."
                    : pendingAction?.mode === "aktifkan"
                      ? "Aktifkan"
                      : "Nonaktifkan"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// --------------------------------------------------
// STYLES
// Mengikuti StyleSheet AsistenKelolaDataScreen
// --------------------------------------------------

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 18,
  },
  backArrow: {
    color: colors.primary,
    fontSize: 28,
  },
  backText: {
    color: colors.text,
    fontWeight: "700",
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "800",
    marginTop: 6,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 5,
    marginBottom: 18,
  },
  errorBanner: {
    color: colors.bg,
    backgroundColor: colors.primary,
    padding: 11,
    borderRadius: 10,
    fontSize: 12,
    marginBottom: 10,
  },
  feedback: {
    color: colors.text,
    backgroundColor: colors.highlight,
    padding: 11,
    borderRadius: 10,
    fontSize: 12,
    marginBottom: 10,
  },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 16,
    borderRadius: 14,
    backgroundColor: colors.text,
    marginBottom: 16,
  },
  summaryNumber: {
    color: colors.surface,
    fontSize: 26,
    fontWeight: "800",
  },
  summaryLabel: {
    color: colors.highlight,
    fontSize: 12,
    fontWeight: "700",
  },
  tabs: {
    gap: 8,
    paddingBottom: 18,
  },
  tab: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
  },
  tabSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  tabTextSelected: {
    color: colors.bg,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  cardCopy: {
    flex: 1,
  },
  addButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  addText: {
    color: colors.bg,
    fontSize: 12,
    fontWeight: "800",
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    color: colors.text,
    marginBottom: 12,
  },
  card: {
    padding: 14,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginBottom: 10,
  },
  cardHeader: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
  },
  cardTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
  },
  cardDetail: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 5,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    fontSize: 10,
    fontWeight: "800",
  },
  badgeActive: {
    backgroundColor: colors.highlight,
    color: colors.text,
  },
  badgeInactive: {
    backgroundColor: colors.border,
    color: colors.textMuted,
  },
  infoContainer: {
    flexDirection: "row",
    gap: 24,
    marginTop: 13,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  infoItem: {
    gap: 4,
  },
  infoLabel: {
    color: colors.textMuted,
    fontSize: 10,
  },
  infoValue: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  cardActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  actionButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
    backgroundColor: colors.text,
  },
  actionText: {
    color: colors.bg,
    fontSize: 11,
    fontWeight: "700",
  },
  secondaryAction: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryActionText: {
    color: colors.text,
  },
  state: {
    alignItems: "center",
    padding: 32,
    backgroundColor: colors.surface,
    borderRadius: 13,
    gap: 8,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
  },
  helper: {
    color: colors.textMuted,
    fontSize: 12,
  },
  overlay: {
    flex: 1,
    justifyContent: "center",
    padding: 18,
    backgroundColor: colors.scrim,
  },
  modalCard: {
    maxHeight: "90%",
    borderRadius: 16,
    padding: 18,
    backgroundColor: colors.bg,
  },
  confirmCard: {
    borderRadius: 16,
    padding: 18,
    backgroundColor: colors.bg,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "800",
    marginTop: 6,
    marginBottom: 12,
  },
  form: {
    paddingBottom: 4,
  },
  field: {
    marginBottom: 13,
  },
  fieldLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
  },
  errorText: {
    color: colors.primary,
    fontSize: 12,
    marginBottom: 10,
  },
  inline: {
    flexDirection: "row",
    gap: 9,
  },
  modalButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 43,
    borderRadius: 10,
  },
  cancel: {
    borderWidth: 1,
    borderColor: colors.border,
  },
  save: {
    backgroundColor: colors.primary,
  },
  saveDisabled: {
    opacity: 0.5,
  },
  saveText: {
    color: colors.bg,
    fontWeight: "800",
  },
  confirmText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
  },
});
