import { query, where } from "@react-native-firebase/firestore";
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
import FilterChips from "../../components/ui/FilterChips";
import HeaderPages from "../../components/ui/HeaderPages";

import { palette } from "../../constants/theme";
import { WARNA as BASE_WARNA, globalStyles } from "../../styles/global";

import type { PraktikumDoc } from "../../data/firestoreType";
import { useAuth } from "../../hooks/useAuth";
import {
  addDocument,
  firestoreRefs,
  listenCollection,
  serverTimestamp,
} from "../../services/firebase/firestore";

// --------------------------------------------------
// WARNA TAMBAHAN
// --------------------------------------------------

const WARNA = {
  ...BASE_WARNA,
  soft: "#F5F8F6",
};

type PraktikumData = Pick<
  PraktikumDoc,
  "nama" | "deskripsi" | "aktif" | "graceMenit" | "dendaNominal"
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

  if (code.includes("unauthenticated")) {
    return "Sesi login tidak ditemukan atau sudah berakhir.";
  }

  if (code.includes("failed-precondition")) {
    return "Operasi gagal. Periksa konfigurasi query atau index Firestore.";
  }

  return `Operasi Firestore gagal (${code}).`;
}

// --------------------------------------------------
// COMPONENT: TOMBOL
// --------------------------------------------------

function Tombol({
  label,
  onPress,
  variant = "primary",
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "outline" | "danger";
  disabled?: boolean;
}) {
  const buttonStyle =
    variant === "outline"
      ? globalStyles.buttonOutline
      : variant === "danger"
        ? globalStyles.buttonDanger
        : globalStyles.buttonPrimary;

  const textStyle =
    variant === "outline"
      ? globalStyles.buttonTextOutline
      : variant === "danger"
        ? globalStyles.buttonTextDanger
        : globalStyles.buttonTextPrimary;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        globalStyles.button,
        buttonStyle,
        disabled && styles.disabledButton,
        pressed && !disabled && globalStyles.buttonPressed,
      ]}
    >
      <Text style={[globalStyles.buttonText, textStyle]}>{label}</Text>
    </Pressable>
  );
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
        placeholderTextColor={WARNA.textMuted}
        keyboardType={keyboardType}
        style={styles.input}
      />

      {helper ? <Text style={styles.helper}>{helper}</Text> : null}
    </View>
  );
}

// --------------------------------------------------
// COMPONENT: STATUS BADGE
// --------------------------------------------------

function StatusBadge({ aktif }: { aktif: boolean }) {
  return (
    <View
      style={[styles.badge, aktif ? styles.badgeActive : styles.badgeInactive]}
    >
      <Text
        style={[
          styles.badgeText,
          aktif ? styles.badgeTextActive : styles.badgeTextInactive,
        ]}
      >
        {aktif ? "Aktif" : "Nonaktif"}
      </Text>
    </View>
  );
}

// --------------------------------------------------
// COMPONENT: RECORD CARD
// --------------------------------------------------

function RecordCard({
  item,
  onDetail,
}: {
  item: PraktikumData;
  onDetail: () => void;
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

        <StatusBadge aktif={item.aktif} />
      </View>

      {/* TOMBOL KELOLA KELAS */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Kelola kelas"
        onPress={onDetail}
        style={({ pressed }) => [
          styles.cardFooter,
          pressed && globalStyles.buttonPressed,
        ]}
      >
        <Text style={styles.detailLink}>Kelola Kelas</Text>
        <Text style={styles.detailArrow}>›</Text>
      </Pressable>
    </View>
  );
}

// --------------------------------------------------
// COMPONENT: EMPTY STATE
// --------------------------------------------------

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>◇</Text>

      <Text style={styles.emptyTitle}>{title}</Text>

      <Text style={styles.emptyDescription}>{description}</Text>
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
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState("");

  // STATUS OPERASI
  const [busy, setBusy] = useState(false);

  function kembali() {
    if (router.canGoBack()) router.back();
    else router.replace("/aslab/beranda");
  }

  // LISTEN FIRESTORE
  useEffect(() => {
    if (role !== "aslab" || !uid) {
      setPraktikum([]);
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setError("");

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
        console.error("[ERROR PRAKTIKUM]", reason);
        setError(errorMessage(reason));
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [role, uid]);

  // FILTER DAN SEARCH DATA
  const filteredPraktikum = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("id-ID");

    return praktikum.filter((item) => {
      const cocokSearch = `${item.nama} ${item.deskripsi}`
        .toLocaleLowerCase("id-ID")
        .includes(keyword);

      const cocokFilter =
        filter === "semua" ||
        (filter === "aktif" && item.aktif) ||
        (filter === "nonaktif" && !item.aktif);

      return cocokSearch && cocokFilter;
    });
  }, [praktikum, search, filter]);

  // FORM HANDLERS
  function updateDraft(field: keyof Draft, value: string) {
    setDraft((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openForm() {
    setFormError("");
    setFeedback("");
    setDraft(EMPTY_DRAFT);
    setFormOpen(true);
  }

  function closeForm() {
    if (busy) return;

    setFormOpen(false);
    setFormError("");
  }

  // NAVIGASI DETAIL PRAKTIKUM (KELOLA KELAS)
  function handleDetail(item: PraktikumData) {
    router.push({
      pathname: "/aslab/detail-praktikum",
      params: {
        praktikumId: item.id,
        praktikumNama: item.nama,
        praktikumDeskripsi: item.deskripsi,
        praktikumAktif: String(item.aktif),
        graceMenit: String(item.graceMenit ?? 0),
        dendaNominal: String(item.dendaNominal ?? 0),
      },
    });
  }

  // NAVIGASI KELOLA CSV
  function handleManageCsv() {
    router.push("/aslab/kelola-csv");
  }

  // SAVE PRAKTIKUM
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
        throw new Error("Grace period harus berupa bilangan bulat minimal 0.");
      }

      if (
        draft.dendaNominal.trim() === "" ||
        !Number.isInteger(dendaNominal) ||
        dendaNominal < 0
      ) {
        throw new Error("Nominal denda harus berupa bilangan bulat minimal 0.");
      }

      const value = {
        nama,
        deskripsi,
        graceMenit,
        dendaNominal,
        updatedAt: serverTimestamp(),
      };

      await addDocument(firestoreRefs.praktikum(), {
        ...value,
        aktif: true,
        praktikanUids: [],
        aslabUids: [uid],
        createdAt: serverTimestamp(),
      });

      setFormOpen(false);
      setFeedback("Data praktikum berhasil disimpan.");
    } catch (reason) {
      setFormError(
        reason instanceof Error ? reason.message : errorMessage(reason),
      );
    } finally {
      setBusy(false);
    }
  }

  // RENDER: AKSES
  if (role !== "aslab") {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
        <View style={styles.state}>
          <Text style={styles.emptyTitle}>Akses tidak tersedia</Text>

          <Text style={styles.helper}>
            Halaman ini hanya dapat diakses oleh Aslab.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // RENDER
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <HeaderPages title="Kelola Praktikum" onBackPress={kembali} />

        {/* ERROR */}
        {!!error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {/* FEEDBACK */}
        {!!feedback && (
          <View style={styles.feedbackBanner}>
            <Text style={styles.feedbackText}>{feedback}</Text>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          onPress={handleManageCsv}
          style={({ pressed }) => [
            styles.csvManagementButton,
            pressed && globalStyles.buttonPressed,
          ]}
        >
          <View style={styles.csvManagementCopy}>
            <Text style={styles.csvManagementTitle}>Kelola CSV</Text>
            <Text style={styles.csvManagementDescription}>
              Impor atau ekspor data setelah memilih praktikum.
            </Text>
          </View>
          <Text style={styles.csvManagementArrow}>›</Text>
        </Pressable>

        {/* DAFTAR PRAKTIKUM */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Daftar Praktikum</Text>

              <Text style={styles.helper}>
                {filteredPraktikum.length} data ditemukan
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => openForm()}
              style={({ pressed }) => [
                styles.addButton,
                pressed && globalStyles.buttonPressed,
              ]}
            >
              <Text style={styles.addButtonText}>+ Tambah</Text>
            </Pressable>
          </View>

          {/* SEARCH */}
          <TextInput
            accessibilityLabel="Cari praktikum"
            value={search}
            onChangeText={setSearch}
            placeholder="Cari nama praktikum..."
            placeholderTextColor={WARNA.textMuted}
            style={styles.input}
          />

          {/* FILTER */}
          <FilterChips
            options={FILTERS}
            selected={filter}
            onSelect={setFilter}
          />

          {/* DATA */}
          {loading ? (
            <View style={styles.state}>
              <ActivityIndicator color={WARNA.primary} />

              <Text style={styles.helper}>Memuat data praktikum...</Text>
            </View>
          ) : filteredPraktikum.length > 0 ? (
            filteredPraktikum.map((item) => (
              <RecordCard
                key={item.id}
                item={item}
                onDetail={() => handleDetail(item)}
              />
            ))
          ) : (
            <EmptyState
              title="Belum ada data praktikum"
              description={
                search || filter !== "semua"
                  ? "Tidak ada praktikum yang sesuai dengan pencarian atau filter."
                  : "Praktikum yang dibuat akan muncul di sini."
              }
            />
          )}
        </View>
      </ScrollView>

      {/* MODAL FORM PRAKTIKUM */}
      <Modal
        visible={formOpen}
        transparent
        animationType="slide"
        onRequestClose={closeForm}
      >
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.eyebrow}>DATA BARU</Text>

            <Text style={styles.modalTitle}>Tambah Praktikum</Text>

            <ScrollView
              contentContainerStyle={styles.form}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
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
                onChangeText={(value) => updateDraft("graceMenit", value)}
                placeholder="0"
                keyboardType="numeric"
                helper="Batas toleransi keterlambatan dalam menit."
              />

              <Field
                label="Nominal denda (Rp)"
                value={draft.dendaNominal}
                onChangeText={(value) => updateDraft("dendaNominal", value)}
                placeholder="0"
                keyboardType="numeric"
                helper="Masukkan 0 jika tidak ada denda."
              />

              {formError ? (
                <Text style={styles.errorText}>{formError}</Text>
              ) : null}

              <View style={styles.modalActions}>
                <View style={styles.modalAction}>
                  <Tombol
                    label="Batal"
                    variant="outline"
                    onPress={closeForm}
                    disabled={busy}
                  />
                </View>

                <View style={styles.modalAction}>
                  <Tombol
                    label={busy ? "Menyimpan..." : "Simpan"}
                    onPress={savePraktikum}
                    disabled={busy}
                  />
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: WARNA.bg,
  },

  page: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
    gap: 18,
  },

  eyebrow: {
    color: WARNA.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
  },

  // SECTION
  section: {
    gap: 14,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 4,
  },

  sectionHeading: {
    flex: 1,
    gap: 4,
  },

  sectionTitle: {
    color: WARNA.text,
    fontSize: 17,
    fontWeight: "800",
  },

  helper: {
    color: WARNA.textMuted,
    fontSize: 11,
    lineHeight: 17,
  },

  csvManagementButton: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: palette.pink[100],
    borderWidth: 2,
    borderColor: WARNA.primary,
    gap: 12,
  },

  csvManagementCopy: {
    flex: 1,
    gap: 4,
  },

  csvManagementTitle: {
    color: WARNA.primary,
    fontSize: 16,
    fontWeight: "800",
  },

  csvManagementDescription: {
    color: WARNA.primary,
    fontSize: 12,
    lineHeight: 18,
  },

  csvManagementArrow: {
    color: WARNA.bg,
    fontSize: 28,
    fontWeight: "600",
  },

  // ADD BUTTON
  addButton: {
    backgroundColor: WARNA.primary,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },

  addButtonText: {
    color: WARNA.surface,
    fontSize: 12,
    fontWeight: "800",
  },

  // INPUT
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 11,
    paddingHorizontal: 13,
    color: WARNA.text,
    fontSize: 13,
    backgroundColor: WARNA.bg,
  },

  // CARD
  card: {
    padding: 17,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    backgroundColor: WARNA.bg,
    gap: 13,
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },

  cardCopy: {
    flex: 1,
    gap: 5,
  },

  cardTitle: {
    color: WARNA.text,
    fontSize: 15,
    fontWeight: "800",
  },

  cardDetail: {
    color: WARNA.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },

  // BADGE
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 50,
  },

  badgeActive: {
    backgroundColor: "#eafcdc",
  },

  badgeInactive: {
    backgroundColor: "#E5E7EB",
  },

  badgeText: {
    fontSize: 10,
    fontWeight: "800",
  },

  badgeTextActive: {
    color: "#4e7b1a",
  },

  badgeTextInactive: {
    color: "#4B5563",
  },

  // CARD INFO
  // CARD ACTIONS
  cardFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 5,
  },

  detailLink: {
    color: WARNA.primary,
    fontSize: 12,
    fontWeight: "700",
  },

  detailArrow: {
    color: WARNA.primary,
    fontSize: 20,
    lineHeight: 20,
    marginTop: -2,
  },

  disabledButton: {
    opacity: 0.5,
  },

  // EMPTY STATE
  state: {
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    backgroundColor: WARNA.soft,
    borderRadius: 14,
    gap: 9,
  },

  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    backgroundColor: WARNA.soft,
    borderRadius: 14,
    gap: 8,
  },

  emptyIcon: {
    fontSize: 27,
    color: WARNA.accent,
  },

  emptyTitle: {
    color: WARNA.text,
    fontSize: 14,
    fontWeight: "800",
    textAlign: "center",
  },

  emptyDescription: {
    color: WARNA.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },

  // ERROR DAN FEEDBACK
  errorBanner: {
    padding: 13,
    borderRadius: 11,
    backgroundColor: "rgba(181, 24, 95, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(181, 24, 95, 0.2)",
  },

  errorText: {
    color: WARNA.primary,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 18,
  },

  feedbackBanner: {
    padding: 13,
    borderRadius: 11,
    backgroundColor: "rgba(208, 232, 110, 0.35)",
  },

  feedbackText: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "600",
  },

  // MODAL
  overlay: {
    flex: 1,
    justifyContent: "center",
    padding: 18,
    backgroundColor: WARNA.scrim,
  },

  modalCard: {
    maxHeight: "90%",
    borderRadius: 18,
    padding: 20,
    backgroundColor: WARNA.bg,
    gap: 8,
  },

  modalTitle: {
    color: WARNA.text,
    fontSize: 20,
    fontWeight: "800",
    marginTop: 5,
    marginBottom: 8,
  },

  form: {
    paddingBottom: 5,
    gap: 13,
  },

  field: {
    gap: 7,
  },

  fieldLabel: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "700",
  },

  modalActions: {
    flexDirection: "row",
    gap: 9,
    marginTop: 8,
  },

  modalAction: {
    flex: 1,
  },
});
