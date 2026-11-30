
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

import {
  globalStyles,
  WARNA as BASE_WARNA,
} from "../../styles/global";

import type { JadwalDoc } from "../../data/firestoreType";
import { LABORATORIUM_TETAP } from "../../data/lokasi";
import {
  firestoreRefs,
  readDocument,
  type WithId,
} from "../../services/firebase/firestore";

import {
  generateJadwalOtomatis,
  pantauJadwalKelas,
  ubahJadwal,
  nonaktifkanJadwal,
} from "../../services/aslab/jadwalService";

// --------------------------------------------------
// WARNA TAMBAHAN
// --------------------------------------------------

const WARNA = {
  ...BASE_WARNA,
  soft: "#F5F8F6",
};

// --------------------------------------------------
// TYPE
// --------------------------------------------------

type Props = {
  kelasId: string;
  kelasNama: string;
};

type FilterStatus = "semua" | "aktif" | "nonaktif";

type JadwalData = JadwalDoc & {
  id: string;
};

type GenerateDraft = {
  tanggalMulai: string;
  jumlahPertemuan: string;
  jamMulai: string;
  jamSelesai: string;
};

type EditDraft = {
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
};

type PendingAction = {
  id: string;
  pertemuanKe: number;
};

const FILTERS: { id: FilterStatus; label: string }[] = [
  { id: "semua", label: "Semua" },
  { id: "aktif", label: "Aktif" },
  { id: "nonaktif", label: "Nonaktif" },
];

const EMPTY_GENERATE: GenerateDraft = {
  tanggalMulai: "",
  jumlahPertemuan: "14",
  jamMulai: "08:00",
  jamSelesai: "10:00",
};

const NAMA_HARI = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function dateKeYYYYMMDD(date: Date): string {
  const tahun = date.getFullYear();
  const bulan = String(date.getMonth() + 1).padStart(2, "0");
  const hari = String(date.getDate()).padStart(2, "0");
  return `${tahun}-${bulan}-${hari}`;
}

function formatTanggalIndonesia(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Pilih hari & tanggal";
  const [tahun, bulan, hari] = value.split("-").map(Number);
  const date = new Date(tahun, bulan - 1, hari);
  if (
    date.getFullYear() !== tahun ||
    date.getMonth() !== bulan - 1 ||
    date.getDate() !== hari
  ) {
    return "Pilih hari & tanggal";
  }
  return `${NAMA_HARI[date.getDay()]}, ${hari} ${NAMA_BULAN[bulan - 1]} ${tahun}`;
}

const EMPTY_EDIT: EditDraft = {
  tanggal: "",
  jamMulai: "",
  jamSelesai: "",
  lokasi: "",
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
      <Text style={[globalStyles.buttonText, textStyle]}>
        {label}
      </Text>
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

      {helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}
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
    <View style={styles.filterContainer}>
      {FILTERS.map((filter) => {
        const aktif = selected === filter.id;

        return (
          <Pressable
            key={filter.id}
            accessibilityRole="button"
            accessibilityState={{ selected: aktif }}
            onPress={() => onSelect(filter.id)}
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
              {filter.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// --------------------------------------------------
// COMPONENT: STATUS BADGE
// --------------------------------------------------

function StatusBadge({
  aktif,
}: {
  aktif: boolean;
}) {
  return (
    <View
      style={[
        styles.badge,
        aktif ? styles.badgeActive : styles.badgeInactive,
      ]}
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
// COMPONENT: JADWAL CARD
// --------------------------------------------------

function JadwalCard({
  item,
  onEdit,
  onToggle,
}: {
  item: JadwalData;
  onEdit: () => void;
  onToggle: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardCopy}>
          <Text style={styles.cardTitle}>
            Pertemuan {item.pertemuanKe}
          </Text>

          <Text style={styles.cardDetail}>
            {item.tanggal}
          </Text>
        </View>

        <StatusBadge aktif={item.aktif} />
      </View>

      <View style={styles.infoContainer}>
        <View style={styles.infoItem}>
          <Text style={styles.infoLabel}>WAKTU</Text>
          <Text style={styles.infoValue}>
            {item.jamMulai} - {item.jamSelesai}
          </Text>
        </View>

        <View style={styles.infoItem}>
          <Text style={styles.infoLabel}>LOKASI</Text>
          <Text style={styles.infoValue}>
            {item.lokasi}
          </Text>
        </View>
      </View>

      {item.aktif ? (
        <View style={styles.cardActions}>
          <View style={styles.actionButton}>
            <Tombol
              label="Ubah"
              variant="outline"
              onPress={onEdit}
            />
          </View>

          <View style={styles.actionButton}>
            <Tombol
              label="Nonaktifkan"
              variant="danger"
              onPress={onToggle}
            />
          </View>
        </View>
      ) : null}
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

      <Text style={styles.emptyDescription}>
        {description}
      </Text>
    </View>
  );
}

// --------------------------------------------------
// MAIN SCREEN
// --------------------------------------------------

export default function JadwalKelasScreen({
  kelasId,
  kelasNama,
}: Props) {
  // DATA
  const [jadwal, setJadwal] = useState<JadwalData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // FILTER DAN SEARCH
  const [filter, setFilter] = useState<FilterStatus>("semua");
  const [search, setSearch] = useState("");

  // MODAL GENERATE
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generateDraft, setGenerateDraft] =
    useState<GenerateDraft>(EMPTY_GENERATE);
  const [generateError, setGenerateError] = useState("");
  const [lokasiKelas, setLokasiKelas] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const calendarCells = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const offset = new Date(year, month, 1).getDay();
    const totalHari = new Date(year, month + 1, 0).getDate();

    return [
      ...Array.from({ length: offset }, () => null as number | null),
      ...Array.from({ length: totalHari }, (_, index) => index + 1),
    ];
  }, [calendarMonth]);

  // MODAL EDIT
  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] =
    useState<EditDraft>(EMPTY_EDIT);
  const [editError, setEditError] = useState("");

  // MODAL KONFIRMASI
  const [pendingAction, setPendingAction] =
    useState<PendingAction | null>(null);
  const [confirmError, setConfirmError] = useState("");

  // STATUS OPERASI
  const [busy, setBusy] = useState(false);

  // LISTEN FIRESTORE
  useEffect(() => {
    if (!kelasId) {
      setJadwal([]);
      setLoading(false);
      setError("Data kelas tidak ditemukan.");
      return undefined;
    }

    setLoading(true);
    setError("");

    const unsubscribe = pantauJadwalKelas(
      kelasId,
      (items) => {
        setJadwal(
          items.map((item) => ({
            ...item,
            id: item.id,
          })),
        );

        setLoading(false);
      },
      (reason) => {
        console.error("[ERROR JADWAL KELAS]", reason);
        setError(errorMessage(reason));
        setLoading(false);
      },
    );

    void readDocument(firestoreRefs.kelasDoc(kelasId))
      .then((kelas) => {
        if (!kelas?.labId) return;
        const lab = LABORATORIUM_TETAP.find((item) => item.id === kelas.labId);
        if (lab?.nama) {
          setLokasiKelas(lab.nama);
        }
      })
      .catch(() => {});

    return () => unsubscribe();
  }, [kelasId]);

  // FILTER DAN SEARCH
  const filteredJadwal = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("id-ID");

    return jadwal.filter((item) => {
      const cocokSearch =
        `pertemuan ${item.pertemuanKe} ${item.tanggal} ${item.lokasi}`
          .toLocaleLowerCase("id-ID")
          .includes(keyword);

      const cocokFilter =
        filter === "semua" ||
        (filter === "aktif" && item.aktif) ||
        (filter === "nonaktif" && !item.aktif);

      return cocokSearch && cocokFilter;
    });
  }, [jadwal, search, filter]);

  const activeCount = jadwal.filter((item) => item.aktif).length;

  // UPDATE DRAFT
  function updateGenerateDraft(
    field: keyof GenerateDraft,
    value: string,
  ) {
    setGenerateDraft((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function updateEditDraft(
    field: keyof EditDraft,
    value: string,
  ) {
    setEditDraft((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // MODAL GENERATE
  function openGenerate() {
    setGenerateError("");
    setFeedback("");
    const sekarang = new Date();
    setCalendarMonth(
      new Date(sekarang.getFullYear(), sekarang.getMonth(), 1),
    );
    setCalendarOpen(false);
    setGenerateDraft({
      ...EMPTY_GENERATE,
      tanggalMulai: dateKeYYYYMMDD(sekarang),
    });
    setGenerateOpen(true);
  }

  function closeGenerate() {
    if (busy) return;

    setCalendarOpen(false);
    setGenerateOpen(false);
    setGenerateError("");
  }

  // GENERATE JADWAL
  async function saveGenerate() {
    try {
      setBusy(true);
      setGenerateError("");

      const tanggalMulai = generateDraft.tanggalMulai.trim();
      const jumlah = Number(generateDraft.jumlahPertemuan);

      if (!tanggalMulai) {
        throw new Error("Tanggal mulai wajib dipilih.");
      }

      if (
        !generateDraft.jumlahPertemuan.trim() ||
        !Number.isInteger(jumlah) ||
        jumlah < 1
      ) {
        throw new Error(
          "Jumlah pertemuan harus berupa bilangan bulat minimal 1.",
        );
      }

      if (jumlah > 250) {
        throw new Error(
          "Jumlah pertemuan maksimal 250.",
        );
      }

      if (jadwal.some((item) => item.aktif)) {
        throw new Error(
          "Masih ada jadwal aktif. Nonaktifkan jadwal lama sebelum membuat jadwal baru.",
        );
      }

      let lokasiOtomatis = lokasiKelas.trim();
      if (!lokasiOtomatis) {
        const kelas = await readDocument(firestoreRefs.kelasDoc(kelasId));
        const lab = LABORATORIUM_TETAP.find(
          (item) => item.id === kelas?.labId,
        );
        lokasiOtomatis = lab?.nama ?? "Laboratorium";
      }

      await generateJadwalOtomatis({
        kelasId,
        tanggalMulai,
        jumlahPertemuan: jumlah,
        jamMulai: generateDraft.jamMulai.trim(),
        jamSelesai: generateDraft.jamSelesai.trim(),
        lokasi: lokasiOtomatis,
      });

      setCalendarOpen(false);
      setGenerateOpen(false);
      setFeedback("Jadwal dan sesi berhasil dibuat.");
      setGenerateDraft(EMPTY_GENERATE);
    } catch (reason) {
      console.error("[ERROR GENERATE JADWAL]", reason);

      setGenerateError(
        reason instanceof Error
          ? reason.message
          : errorMessage(reason),
      );
    } finally {
      setBusy(false);
    }
  }

  // MODAL EDIT
  function openEdit(item: JadwalData) {
    setEditError("");
    setFeedback("");
    setEditingId(item.id);

    setEditDraft({
      tanggal: item.tanggal,
      jamMulai: item.jamMulai,
      jamSelesai: item.jamSelesai,
      lokasi: item.lokasi,
    });

    setEditOpen(true);
  }

  function closeEdit() {
    if (busy) return;

    setEditOpen(false);
    setEditingId(null);
    setEditError("");
  }

  // SIMPAN EDIT
  async function saveEdit() {
    if (!editingId) return;

    try {
      setBusy(true);
      setEditError("");

      if (!editDraft.tanggal.trim()) {
        throw new Error("Tanggal wajib diisi.");
      }

      if (!editDraft.lokasi.trim()) {
        throw new Error("Lokasi wajib diisi.");
      }

      await ubahJadwal(editingId, {
        tanggal: editDraft.tanggal.trim(),
        jamMulai: editDraft.jamMulai.trim(),
        jamSelesai: editDraft.jamSelesai.trim(),
        lokasi: editDraft.lokasi.trim(),
      });

      setEditOpen(false);
      setEditingId(null);
      setFeedback("Jadwal berhasil diperbarui.");
    } catch (reason) {
      console.error("[ERROR EDIT JADWAL]", reason);

      setEditError(
        reason instanceof Error
          ? reason.message
          : errorMessage(reason),
      );
    } finally {
      setBusy(false);
    }
  }

  // KONFIRMASI NONAKTIF
  function prepareToggle(item: JadwalData) {
    setConfirmError("");

    setPendingAction({
      id: item.id,
      pertemuanKe: item.pertemuanKe,
    });
  }

  async function confirmToggle() {
    if (!pendingAction) return;

    try {
      setBusy(true);
      setConfirmError("");

      await nonaktifkanJadwal(pendingAction.id);

      setFeedback(
        `Pertemuan ke-${pendingAction.pertemuanKe} berhasil dinonaktifkan.`,
      );

      setPendingAction(null);
    } catch (reason) {
      console.error("[ERROR NONAKTIFKAN JADWAL]", reason);
      setConfirmError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  // RENDER
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={styles.safeArea}
    >
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        {/* HEADER */}

        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backButton,
            pressed && globalStyles.buttonPressed,
          ]}
        >
          <Text style={styles.backArrow}>‹</Text>
          <Text style={styles.backText}>Kembali</Text>
        </Pressable>

        <View style={styles.heading}>
          <Text style={styles.eyebrow}>AREA ASLAB</Text>

          <Text style={styles.title}>Kelola Jadwal</Text>

          <Text style={styles.subtitle}>
            Atur jadwal pertemuan dan sesi praktikum untuk kelas{" "}
            {kelasNama}.
          </Text>
        </View>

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

        {/* SUMMARY */}

        <View style={styles.summaryContainer}>
          <View style={styles.summaryCard}>
            <View style={styles.summaryCopy}>
              <Text style={styles.summaryLabel}>
                JADWAL AKTIF
              </Text>

              <Text style={styles.summaryDescription}>
                Pertemuan yang masih berjalan
              </Text>
            </View>

            <Text style={styles.summaryNumber}>
              {activeCount}
            </Text>
          </View>

          <View style={styles.summaryCard}>
            <View style={styles.summaryCopy}>
              <Text style={styles.summaryLabel}>
                TOTAL PERTEMUAN
              </Text>

              <Text style={styles.summaryDescription}>
                Seluruh jadwal tersimpan
              </Text>
            </View>

            <Text style={styles.summaryNumber}>
              {jadwal.length}
            </Text>
          </View>
        </View>

        {/* DAFTAR JADWAL */}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>
                Daftar Jadwal
              </Text>

              <Text style={styles.helper}>
                {filteredJadwal.length} data ditemukan
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={openGenerate}
              style={({ pressed }) => [
                styles.addButton,
                pressed && globalStyles.buttonPressed,
              ]}
            >
              <Text style={styles.addButtonText}>
                + Generate
              </Text>
            </Pressable>
          </View>

          {/* SEARCH */}

          <TextInput
            accessibilityLabel="Cari jadwal"
            value={search}
            onChangeText={setSearch}
            placeholder="Cari tanggal atau lokasi..."
            placeholderTextColor={WARNA.textMuted}
            style={styles.input}
          />

          {/* FILTER */}

          <FilterChips
            selected={filter}
            onSelect={setFilter}
          />

          {/* DATA */}

          {loading ? (
            <View style={styles.state}>
              <ActivityIndicator color={WARNA.primary} />

              <Text style={styles.helper}>
                Memuat jadwal kelas...
              </Text>
            </View>
          ) : filteredJadwal.length > 0 ? (
            filteredJadwal.map((item) => (
              <JadwalCard
                key={item.id}
                item={item}
                onEdit={() => openEdit(item)}
                onToggle={() => prepareToggle(item)}
              />
            ))
          ) : (
            <EmptyState
              title="Belum ada jadwal"
              description={
                search || filter !== "semua"
                  ? "Tidak ada jadwal yang sesuai dengan pencarian atau filter."
                  : "Jadwal yang dibuat akan muncul di sini."
              }
            />
          )}
        </View>
      </ScrollView>

      {/* ==========================================
          MODAL GENERATE JADWAL
      ========================================== */}

      <Modal
        visible={generateOpen}
        transparent
        animationType="slide"
        onRequestClose={closeGenerate}
      >
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.eyebrow}>JADWAL BARU</Text>

            <Text style={styles.modalTitle}>
              Generate Jadwal Otomatis
            </Text>

            <Text style={styles.modalDescription}>
              Jadwal akan dibuat berurutan pada hari Senin sampai
              Jumat. Sabtu dan Minggu akan dilewati.
            </Text>

            <ScrollView
              contentContainerStyle={styles.form}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Tanggal mulai</Text>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setCalendarOpen((prev) => !prev)}
                  style={({ pressed }) => [
                    styles.datePickerButton,
                    pressed && globalStyles.buttonPressed,
                  ]}
                >
                  <Text
                    style={
                      generateDraft.tanggalMulai
                        ? styles.datePickerValue
                        : styles.datePickerPlaceholder
                    }
                  >
                    {formatTanggalIndonesia(generateDraft.tanggalMulai)}
                  </Text>
                  <Text style={styles.datePickerAction}>
                    {calendarOpen ? "Tutup" : "Pilih"}
                  </Text>
                </Pressable>

                {calendarOpen ? (
                  <View style={styles.calendarCard}>
                    <View style={styles.calendarHeader}>
                      <Pressable
                        onPress={() =>
                          setCalendarMonth(
                            (prev) =>
                              new Date(
                                prev.getFullYear(),
                                prev.getMonth() - 1,
                                1,
                              ),
                          )
                        }
                        style={styles.calendarNavButton}
                      >
                        <Text style={styles.calendarNavText}>‹</Text>
                      </Pressable>

                      <Text style={styles.calendarMonthText}>
                        {NAMA_BULAN[calendarMonth.getMonth()]}{" "}
                        {calendarMonth.getFullYear()}
                      </Text>

                      <Pressable
                        onPress={() =>
                          setCalendarMonth(
                            (prev) =>
                              new Date(
                                prev.getFullYear(),
                                prev.getMonth() + 1,
                                1,
                              ),
                          )
                        }
                        style={styles.calendarNavButton}
                      >
                        <Text style={styles.calendarNavText}>›</Text>
                      </Pressable>
                    </View>

                    <View style={styles.calendarWeekRow}>
                      {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map(
                        (hari) => (
                          <Text key={hari} style={styles.calendarWeekText}>
                            {hari}
                          </Text>
                        ),
                      )}
                    </View>

                    <View style={styles.calendarGrid}>
                      {calendarCells.map((day, index) => {
                        if (!day) {
                          return (
                            <View
                              key={`empty-${index}`}
                              style={styles.calendarCell}
                            />
                          );
                        }

                        const cellDate = new Date(
                          calendarMonth.getFullYear(),
                          calendarMonth.getMonth(),
                          day,
                        );
                        const iso = dateKeYYYYMMDD(cellDate);
                        const selected = generateDraft.tanggalMulai === iso;

                        return (
                          <Pressable
                            key={iso}
                            onPress={() => {
                              updateGenerateDraft("tanggalMulai", iso);
                              setCalendarOpen(false);
                            }}
                            style={[
                              styles.calendarCell,
                              selected && styles.calendarCellSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.calendarCellText,
                                selected && styles.calendarCellTextSelected,
                              ]}
                            >
                              {day}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
              </View>

              <Field
                label="Jumlah pertemuan"
                value={generateDraft.jumlahPertemuan}
                onChangeText={(value) =>
                  updateGenerateDraft("jumlahPertemuan", value)
                }
                placeholder="14"
                keyboardType="numeric"
              />

              <Field
                label="Jam mulai"
                value={generateDraft.jamMulai}
                onChangeText={(value) =>
                  updateGenerateDraft("jamMulai", value)
                }
                placeholder="08:00"
                helper="Format waktu HH:mm."
              />

              <Field
                label="Jam selesai"
                value={generateDraft.jamSelesai}
                onChangeText={(value) =>
                  updateGenerateDraft("jamSelesai", value)
                }
                placeholder="10:00"
              />

              {generateError ? (
                <Text style={styles.errorText}>
                  {generateError}
                </Text>
              ) : null}

              <View style={styles.modalActions}>
                <View style={styles.modalAction}>
                  <Tombol
                    label="Batal"
                    variant="outline"
                    onPress={closeGenerate}
                    disabled={busy}
                  />
                </View>

                <View style={styles.modalAction}>
                  <Tombol
                    label={busy ? "Memproses..." : "Generate"}
                    onPress={saveGenerate}
                    disabled={busy}
                  />
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ==========================================
          MODAL EDIT JADWAL
      ========================================== */}

      <Modal
        visible={editOpen}
        transparent
        animationType="slide"
        onRequestClose={closeEdit}
      >
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.eyebrow}>UBAH DATA</Text>

            <Text style={styles.modalTitle}>
              Edit Jadwal
            </Text>

            <ScrollView
              contentContainerStyle={styles.form}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Field
                label="Tanggal"
                value={editDraft.tanggal}
                onChangeText={(value) =>
                  updateEditDraft("tanggal", value)
                }
                placeholder="YYYY-MM-DD"
              />

              <Field
                label="Jam mulai"
                value={editDraft.jamMulai}
                onChangeText={(value) =>
                  updateEditDraft("jamMulai", value)
                }
                placeholder="08:00"
              />

              <Field
                label="Jam selesai"
                value={editDraft.jamSelesai}
                onChangeText={(value) =>
                  updateEditDraft("jamSelesai", value)
                }
                placeholder="10:00"
              />

              <Field
                label="Lokasi"
                value={editDraft.lokasi}
                onChangeText={(value) =>
                  updateEditDraft("lokasi", value)
                }
                placeholder="Lab Komputer 1"
              />

              {editError ? (
                <Text style={styles.errorText}>
                  {editError}
                </Text>
              ) : null}

              <View style={styles.modalActions}>
                <View style={styles.modalAction}>
                  <Tombol
                    label="Batal"
                    variant="outline"
                    onPress={closeEdit}
                    disabled={busy}
                  />
                </View>

                <View style={styles.modalAction}>
                  <Tombol
                    label={busy ? "Menyimpan..." : "Simpan"}
                    onPress={saveEdit}
                    disabled={busy}
                  />
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ==========================================
          MODAL KONFIRMASI NONAKTIF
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
              Nonaktifkan Jadwal?
            </Text>

            <Text style={styles.confirmText}>
              Pertemuan ke-{pendingAction?.pertemuanKe} akan
              dinonaktifkan. Data jadwal dan riwayat sesi tetap
              tersimpan.
            </Text>

            {confirmError ? (
              <Text style={styles.errorText}>
                {confirmError}
              </Text>
            ) : null}

            <View style={styles.modalActions}>
              <View style={styles.modalAction}>
                <Tombol
                  label="Batal"
                  variant="outline"
                  disabled={busy}
                  onPress={() => setPendingAction(null)}
                />
              </View>

              <View style={styles.modalAction}>
                <Tombol
                  label={busy ? "Memproses..." : "Nonaktifkan"}
                  variant="danger"
                  disabled={busy}
                  onPress={confirmToggle}
                />
              </View>
            </View>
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
    padding: 24,
    paddingBottom: 40,
    gap: 18,
  },

  // HEADER

  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
  },

  backArrow: {
    color: WARNA.primary,
    fontSize: 28,
    lineHeight: 30,
  },

  backText: {
    color: WARNA.text,
    fontSize: 13,
    fontWeight: "700",
  },

  heading: {
    gap: 5,
  },

  eyebrow: {
    color: WARNA.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
  },

  title: {
    color: WARNA.text,
    fontSize: 27,
    fontWeight: "800",
  },

  subtitle: {
    color: WARNA.textMuted,
    fontSize: 13,
    lineHeight: 19,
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

  // SUMMARY

  summaryContainer: {
    flexDirection: "row",
    gap: 10,
  },

  summaryCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 15,
    borderRadius: 16,
    backgroundColor: WARNA.surface,
    borderWidth: 1,
    borderColor: WARNA.border,
    gap: 5,
  },

  summaryCopy: {
    flex: 1,
    gap: 5,
  },

  summaryLabel: {
    color: WARNA.textMuted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  summaryDescription: {
    color: WARNA.textMuted,
    fontSize: 10,
    lineHeight: 15,
  },

  summaryNumber: {
    color: WARNA.primary,
    fontSize: 27,
    fontWeight: "800",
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

  // FILTER

  filterContainer: {
    flexDirection: "row",
    padding: 5,
    borderRadius: 12,
    backgroundColor: WARNA.soft,
    gap: 5,
  },

  filterButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 9,
  },

  filterButtonActive: {
    backgroundColor: WARNA.primary,
  },

  filterText: {
    color: WARNA.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },

  filterTextActive: {
    color: WARNA.surface,
    fontWeight: "800",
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
    borderRadius: 9,
  },

  badgeActive: {
    backgroundColor: WARNA.highlight,
  },

  badgeInactive: {
    backgroundColor: WARNA.soft,
  },

  badgeText: {
    fontSize: 10,
    fontWeight: "800",
  },

  badgeTextActive: {
    color: WARNA.text,
  },

  badgeTextInactive: {
    color: WARNA.textMuted,
  },

  // CARD INFO

  infoContainer: {
    flexDirection: "row",
    gap: 20,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: WARNA.border,
  },

  infoItem: {
    flex: 1,
    gap: 5,
  },

  infoLabel: {
    color: WARNA.textMuted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  infoValue: {
    color: WARNA.text,
    fontSize: 13,
    fontWeight: "700",
  },

  // CARD ACTIONS

  cardActions: {
    flexDirection: "row",
    gap: 9,
  },

  actionButton: {
    flex: 1,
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

  confirmCard: {
    borderRadius: 18,
    padding: 20,
    backgroundColor: WARNA.bg,
    gap: 10,
  },

  modalTitle: {
    color: WARNA.text,
    fontSize: 20,
    fontWeight: "800",
    marginTop: 5,
    marginBottom: 8,
  },

  modalDescription: {
    color: WARNA.textMuted,
    fontSize: 12,
    lineHeight: 18,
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

  confirmText: {
    color: WARNA.textMuted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 8,
  },

  datePickerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: WARNA.surface,
  },

  datePickerValue: {
    color: WARNA.text,
    fontSize: 14,
    fontWeight: "600",
  },

  datePickerPlaceholder: {
    color: WARNA.textMuted,
    fontSize: 14,
  },

  datePickerAction: {
    color: WARNA.primary,
    fontSize: 12,
    fontWeight: "700",
  },

  calendarCard: {
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 14,
    padding: 12,
    backgroundColor: WARNA.surface,
    gap: 8,
  },

  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  calendarNavButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WARNA.soft,
  },

  calendarNavText: {
    color: WARNA.text,
    fontSize: 18,
    fontWeight: "700",
  },

  calendarMonthText: {
    color: WARNA.text,
    fontSize: 14,
    fontWeight: "700",
  },

  calendarWeekRow: {
    flexDirection: "row",
  },

  calendarWeekText: {
    width: "14.2857%",
    textAlign: "center",
    color: WARNA.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },

  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },

  calendarCell: {
    width: "14.2857%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },

  calendarCellSelected: {
    backgroundColor: WARNA.primary,
  },

  calendarCellText: {
    color: WARNA.text,
    fontSize: 13,
    fontWeight: "600",
  },

  calendarCellTextSelected: {
    color: WARNA.surface,
    fontWeight: "800",
  },
});
