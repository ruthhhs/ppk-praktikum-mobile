
import { query as firestoreQuery, where } from "@react-native-firebase/firestore";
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
import { colors } from "../../constants/theme";
import { LABORATORIUM_TETAP } from "../../data/lokasi";
import type {
  JadwalDoc,
  KelasDoc,
  PraktikumDoc,
} from "../../data/firestoreType";
import { useAuth } from "../../hooks/useAuth";
import {
  firestoreRefs,
  listenCollection,
  updateDocument,
} from "../../services/firebase/firestore";
import { kirimNotifikasi } from "../../services/backend";
import { useDaftarPraktikan } from "./useDaftarPraktikan";

type KelasData = Pick<
  KelasDoc,
  "nama" | "praktikumId" | "labId" | "asistenUids" | "aktif"
> & { id: string };

type PraktikumData = Pick<PraktikumDoc, "nama" | "deskripsi" | "aktif"> & {
  id: string;
};

type JadwalData = Omit<JadwalDoc, "aktif"> & {
  id: string;
  aktif: boolean;
};

type PesertaData = {
  id: string;
  uid: string;
  nama: string;
  nim?: string;
  aktif: boolean;
};

type Tab = "kelas" | "jadwal";

type JadwalDraft = {
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
};

type PickerType = "tanggal" | "jamMulai" | "jamSelesai" | "lokasi" | null;

const NAMA_BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const NAMA_HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

const PILIHAN_JAM = Array.from({ length: 24 }, (_, index) =>
  String(index).padStart(2, "0"),
);

const PILIHAN_MENIT = Array.from({ length: 60 }, (_, index) =>
  String(index).padStart(2, "0"),
);

const WHEEL_ITEM_HEIGHT = 44;
const WHEEL_PADDING = WHEEL_ITEM_HEIGHT * 2;

function formatTanggal(value: string) {
  if (!isValidDate(value)) return "Pilih tanggal";
  const [year, month, day] = value.split("-").map(Number);
  return `${day} ${NAMA_BULAN[month - 1]} ${year}`;
}

function tanggalKeDate(value: string) {
  if (!isValidDate(value)) return new Date();
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function dateKeTanggal(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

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

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function validJam(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value || "-"}</Text>
    </View>
  );
}

export default function AsistenKelolaDataScreen() {
  const { user, role } = useAuth();
  const uid = user?.uid;

  // Asprak tidak memiliki izin list /users; data peserta kelas sudah menyimpan nama & nim.
  const {
    petaByUid,
    loading: loadingPraktikan,
    error: errorPraktikan,
  } = useDaftarPraktikan(false);

  const [tab, setTab] = useState<Tab>("kelas");
  const [praktikum, setPraktikum] = useState<PraktikumData[]>([]);
  const [kelas, setKelas] = useState<KelasData[]>([]);
  const [jadwal, setJadwal] = useState<JadwalData[]>([]);
  const [pesertaByKelas, setPesertaByKelas] = useState<
    Record<string, PesertaData[]>
  >({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const [selectedKelasId, setSelectedKelasId] = useState<string | null>(null);
  const [pesertaOpen, setPesertaOpen] = useState(false);

  const [editingJadwal, setEditingJadwal] = useState<JadwalData | null>(null);
  const [draft, setDraft] = useState<JadwalDraft>({
    tanggal: "",
    jamMulai: "",
    jamSelesai: "",
    lokasi: "",
  });

  const [formError, setFormError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<PickerType>(null);
  const [wheelHour, setWheelHour] = useState("08");
  const [wheelMinute, setWheelMinute] = useState("00");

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

  // Asprak hanya membaca kelas yang ditugaskan kepadanya.
  useEffect(() => {
    if (role !== "asprak" || !uid) {
      setLoading(false);
      setPraktikum([]);
      setKelas([]);
      setJadwal([]);
      return undefined;
    }

    setLoading(true);
    setError("");
    setPraktikum([]);

    const onError = (reason: unknown) => {
      setError(errorMessage(reason));
      setLoading(false);
    };

    const unsubscribeKelas = listenCollection(
      firestoreQuery(
        firestoreRefs.kelas(),
        where("asistenUids", "array-contains", uid),
      ),
      (items) => {
        setKelas(items.map((item) => ({ ...item })));
        setLoading(false);
      },
      onError,
    );

    return () => unsubscribeKelas();
  }, [role, uid]);

  // Batasi kelas berdasarkan UID Asprak.
  const kelasSaya = useMemo(
    () =>
      uid
        ? kelas.filter(
            (item) =>
              Array.isArray(item.asistenUids) &&
              item.asistenUids.includes(uid),
          )
        : [],
    [kelas, uid],
  );

  const kelasSayaIds = useMemo(
    () => new Set(kelasSaya.map((item) => item.id)),
    [kelasSaya],
  );

  const kelasSayaIdKey = useMemo(
    () => kelasSaya.map((item) => item.id).sort().join(","),
    [kelasSaya],
  );

  // Ambil daftar peserta dan jadwal hanya dari kelas yang diampu Asprak.
  useEffect(() => {
    if (!kelasSayaIdKey) {
      setPesertaByKelas({});
      setJadwal([]);
      return undefined;
    }

    const jadwalPerKelas = new Map<string, JadwalData[]>();
    const unsubscribers: (() => void)[] = [];

    kelasSayaIdKey.split(",").forEach((kelasId) => {
      unsubscribers.push(
        listenCollection(
          firestoreRefs.peserta(kelasId),
          (items) => {
            setPesertaByKelas((previous) => ({
              ...previous,
              [kelasId]: items.map((item) => ({
                id: item.id,
                uid: item.uid,
                nama: item.nama,
                nim: item.nim,
                aktif: item.aktif,
              })),
            }));
          },
          (reason) => setError(errorMessage(reason)),
        ),
      );

      unsubscribers.push(
        listenCollection(
          firestoreQuery(
            firestoreRefs.jadwal(),
            where("kelasId", "==", kelasId),
          ),
          (items) => {
            jadwalPerKelas.set(
              kelasId,
              items.map((item) => ({ ...item })),
            );
            setJadwal(Array.from(jadwalPerKelas.values()).flat());
          },
          (reason) => setError(errorMessage(reason)),
        ),
      );
    });

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [kelasSayaIdKey]);

  const jadwalSaya = useMemo(
    () =>
      jadwal
        .filter((item) => kelasSayaIds.has(item.kelasId))
        .sort((a, b) =>
          `${a.tanggal} ${a.jamMulai}`.localeCompare(
            `${b.tanggal} ${b.jamMulai}`,
          ),
        ),
    [jadwal, kelasSayaIds],
  );

  const selectedKelas =
    kelasSaya.find((item) => item.id === selectedKelasId) ?? null;

  const pesertaTerpilih = useMemo(
    () =>
      [...(selectedKelasId ? pesertaByKelas[selectedKelasId] ?? [] : [])].sort(
        (a, b) => {
          const namaA = petaByUid.get(a.uid)?.nama ?? a.nama;
          const namaB = petaByUid.get(b.uid)?.nama ?? b.nama;
          return namaA.localeCompare(namaB, "id-ID");
        },
      ),
    [pesertaByKelas, selectedKelasId, petaByUid],
  );

  const query = search.trim().toLocaleLowerCase("id-ID");

  function namaPraktikum(praktikumId: string) {
    return (
      praktikum.find((item) => item.id === praktikumId)?.nama ??
      "Praktikum tidak ditemukan"
    );
  }

  function namaKelas(kelasId: string) {
    return kelasSaya.find((item) => item.id === kelasId)?.nama ?? "-";
  }

  function jumlahPeserta(kelasId: string) {
    return (pesertaByKelas[kelasId] ?? []).filter((item) => item.aktif).length;
  }

  const kelasFiltered = kelasSaya.filter((item) =>
    `${item.nama} ${namaPraktikum(item.praktikumId)}`
      .toLocaleLowerCase("id-ID")
      .includes(query),
  );

  const jadwalFiltered = jadwalSaya.filter((item) =>
    `${item.tanggal} ${item.lokasi} ${namaKelas(item.kelasId)} ${item.pertemuanKe}`
      .toLocaleLowerCase("id-ID")
      .includes(query),
  );

  function bukaPeserta(kelasId: string) {
    setSelectedKelasId(kelasId);
    setPesertaOpen(true);
  }

  function tutupPeserta() {
    setPesertaOpen(false);
    setSelectedKelasId(null);
  }

  function bukaEditJadwal(item: JadwalData) {
    setEditingJadwal(item);

    const tanggalDipilih = tanggalKeDate(item.tanggal);

    setCalendarMonth(
      new Date(
        tanggalDipilih.getFullYear(),
        tanggalDipilih.getMonth(),
        1,
      ),
    );

    setPicker(null);

    setDraft({
      tanggal: item.tanggal,
      jamMulai: item.jamMulai,
      jamSelesai: item.jamSelesai,
      lokasi: item.lokasi,
    });

    setFormError("");
  }

  function ubahDraft(field: keyof JadwalDraft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
  }

  function bukaPickerJam(field: "jamMulai" | "jamSelesai") {
    const value = draft[field] || "08:00";
    const [hour, minute] = value.split(":");

    setWheelHour(/^\d{2}$/.test(hour) ? hour : "08");
    setWheelMinute(/^\d{2}$/.test(minute) ? minute : "00");
    setPicker(field);
  }

  function konfirmasiPickerJam() {
    if (picker !== "jamMulai" && picker !== "jamSelesai") return;

    ubahDraft(picker, `${wheelHour}:${wheelMinute}`);
    setPicker(null);
  }

  // Simpan perubahan jadwal dan panggil backend notifikasi.
  async function simpanPerubahanJadwal() {
    if (!editingJadwal) return;

    const { tanggal, jamMulai, jamSelesai, lokasi } = draft;

    if (
      !isValidDate(tanggal) ||
      !validJam(jamMulai) ||
      !validJam(jamSelesai) ||
      jamSelesai <= jamMulai ||
      !lokasi.trim()
    ) {
      setFormError(
        "Periksa kembali tanggal (YYYY-MM-DD), jam (HH:MM), dan lokasi.",
      );
      return;
    }

    try {
      setBusy(true);
      setFormError("");

      // 1. Update jadwal di Firestore.
      // Hanya tanggal, jam mulai, jam selesai, dan lokasi.
      await updateDocument(firestoreRefs.jadwalDoc(editingJadwal.id), {
        tanggal,
        jamMulai,
        jamSelesai,
        lokasi: lokasi.trim(),
      });

      // 2. Panggil Supabase Edge Function untuk notifikasi.
      await kirimNotifikasi("jadwal_diubah", editingJadwal.id);

      // 3. Tutup modal setelah proses selesai.
      setEditingJadwal(null);
      setFeedback("Jadwal berhasil diperbarui.");
    } catch (reason) {
      setFormError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kembali"
          onPress={() => router.back()}
          style={styles.back}
        >
          <Text style={styles.backArrow}>‹</Text>
          <Text style={styles.backText}>Kembali</Text>
        </Pressable>

        <Text style={styles.eyebrow}>AREA ASPRAK</Text>
        <Text style={styles.title}>Kelola</Text>
        <Text style={styles.subtitle}>
          Lihat kelas yang kamu ampu, daftar praktikan, dan jadwal praktikum.
        </Text>

        {error ? (
          <Text accessibilityRole="alert" style={styles.errorBanner}>
            {error}
          </Text>
        ) : null}

        {feedback ? (
          <Text accessibilityRole="alert" style={styles.feedback}>
            {feedback}
          </Text>
        ) : null}

        <View style={styles.tabs}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === "kelas" }}
            onPress={() => {
              setTab("kelas");
              setSearch("");
            }}
            style={[styles.tab, tab === "kelas" && styles.tabSelected]}
          >
            <Text
              style={[
                styles.tabText,
                tab === "kelas" && styles.tabTextSelected,
              ]}
            >
              Kelas Diampu
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === "jadwal" }}
            onPress={() => {
              setTab("jadwal");
              setSearch("");
            }}
            style={[styles.tab, tab === "jadwal" && styles.tabSelected]}
          >
            <Text
              style={[
                styles.tabText,
                tab === "jadwal" && styles.tabTextSelected,
              ]}
            >
              Jadwal
            </Text>
          </Pressable>
        </View>

        <View style={styles.sectionHeader}>
          <View style={styles.flex}>
            <Text style={styles.sectionTitle}>
              {tab === "kelas" ? "Kelas yang Diampu" : "Jadwal Praktikum"}
            </Text>
            <Text style={styles.helper}>
              {tab === "kelas" ? kelasFiltered.length : jadwalFiltered.length}{" "}
              data
            </Text>
          </View>
        </View>

        <TextInput
          accessibilityLabel="Cari data"
          value={search}
          onChangeText={setSearch}
          placeholder={tab === "kelas" ? "Cari kelas..." : "Cari jadwal..."}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        {loading ? (
          <View style={styles.state}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.helper}>Memuat data...</Text>
          </View>
        ) : tab === "kelas" ? (
          kelasFiltered.length ? (
            kelasFiltered.map((item) => (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.flex}>
                    <Text style={styles.cardTitle}>Kelas {item.nama}</Text>
                    <Text style={styles.cardDetail}>
                      {namaPraktikum(item.praktikumId)}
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

                <View style={styles.cardInfo}>
                  <InfoRow
                    label="Jumlah praktikan aktif"
                    value={`${jumlahPeserta(item.id)} orang`}
                  />
                  <InfoRow
                    label="Jadwal kelas"
                    value={`${jadwalSaya.filter((j) => j.kelasId === item.id).length} pertemuan`}
                  />
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => bukaPeserta(item.id)}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>Lihat Praktikan</Text>
                </Pressable>
              </View>
            ))
          ) : (
            <EmptyState text="Belum ada kelas yang ditugaskan kepadamu." />
          )
        ) : jadwalFiltered.length ? (
          jadwalFiltered.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>
                    Pertemuan {item.pertemuanKe}
                  </Text>
                  <Text style={styles.cardDetail}>
                    Kelas {namaKelas(item.kelasId)} ·{" "}
                    {namaPraktikum(
                      kelasSaya.find((k) => k.id === item.kelasId)
                        ?.praktikumId ?? "",
                    )}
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

              <View style={styles.cardInfo}>
                <InfoRow label="Tanggal" value={item.tanggal} />
                <InfoRow
                  label="Waktu"
                  value={`${item.jamMulai}–${item.jamSelesai}`}
                />
                <InfoRow label="Lokasi" value={item.lokasi} />
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => bukaEditJadwal(item)}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Ubah Jadwal</Text>
              </Pressable>
            </View>
          ))
        ) : (
          <EmptyState text="Belum ada jadwal untuk kelas yang kamu ampu." />
        )}
      </ScrollView>

      {/* Daftar praktikan bersifat baca saja. */}
      <Modal
        visible={pesertaOpen}
        transparent
        animationType="slide"
        onRequestClose={tutupPeserta}
      >
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.eyebrow}>DAFTAR PRAKTIKAN</Text>
            <Text style={styles.modalTitle}>
              Kelas {selectedKelas?.nama ?? ""}
            </Text>

            <Text style={[styles.helper, styles.modalSubtitle]}>
              {selectedKelas
                ? namaPraktikum(selectedKelas.praktikumId)
                : ""}
              {" · "}
              {pesertaTerpilih.filter((item) => item.aktif).length} praktikan
              aktif
            </Text>

            {loadingPraktikan ? (
              <View style={styles.state}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.helper}>Memuat profil praktikan...</Text>
              </View>
            ) : errorPraktikan ? (
              <Text style={styles.errorText}>
                Gagal memuat informasi profil praktikan.
              </Text>
            ) : (
              <ScrollView
                style={styles.memberScroll}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
              >
                {pesertaTerpilih.length ? (
                  pesertaTerpilih.map((item) => {
                    const profil = petaByUid.get(item.uid);

                    return (
                      <View key={item.id} style={styles.memberRow}>
                        <View style={styles.flex}>
                          <Text style={styles.memberName}>
                            {profil?.nama ?? item.nama ?? item.uid}
                          </Text>

                          <Text style={styles.memberDetail}>
                            {profil?.nim ?? item.nim
                              ? `NIM ${profil?.nim ?? item.nim}`
                              : "NIM tidak tersedia"}
                          </Text>
                        </View>

                        <Text
                          style={[
                            styles.memberStatus,
                            item.aktif
                              ? styles.statusActive
                              : styles.statusInactive,
                          ]}
                        >
                          {item.aktif ? "Aktif" : "Nonaktif"}
                        </Text>
                      </View>
                    );
                  })
                ) : (
                  <Text style={styles.helper}>
                    Belum ada praktikan di kelas ini.
                  </Text>
                )}
              </ScrollView>
            )}

            <Pressable
              accessibilityRole="button"
              onPress={tutupPeserta}
              style={[styles.primaryButton, styles.closeButton]}
            >
              <Text style={styles.primaryButtonText}>Tutup</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Asprak hanya boleh mengubah tanggal, jam, dan lokasi jadwal. */}
      <Modal
        visible={!!editingJadwal}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingJadwal(null)}
      >
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.eyebrow}>UBAH JADWAL</Text>
            <Text style={styles.modalTitle}>
              Pertemuan {editingJadwal?.pertemuanKe ?? ""}
            </Text>

            <Text style={[styles.helper, styles.modalSubtitle]}>
              Kelas {editingJadwal ? namaKelas(editingJadwal.kelasId) : ""}
            </Text>

            <View style={styles.readOnlyBox}>
              <Text style={styles.readOnlyLabel}>Nomor pertemuan</Text>
              <Text style={styles.readOnlyValue}>
                {editingJadwal?.pertemuanKe ?? "-"}
              </Text>
              <Text style={styles.readOnlyHint}>
                Nomor pertemuan tidak dapat diubah oleh Asprak.
              </Text>
            </View>

            <ScrollView contentContainerStyle={styles.form}>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Tanggal</Text>
                <Pressable
                  style={styles.pickerButton}
                  onPress={() => setPicker("tanggal")}
                >
                  <Text style={styles.pickerValue}>
                    {formatTanggal(draft.tanggal)}
                  </Text>
                  <Text style={styles.pickerIcon}>▦</Text>
                </Pressable>
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Jam mulai</Text>
                <Pressable
                  style={styles.pickerButton}
                  onPress={() => bukaPickerJam("jamMulai")}
                >
                  <Text style={styles.pickerValue}>
                    {draft.jamMulai || "Pilih jam mulai"}
                  </Text>
                  <Text style={styles.pickerIcon}>◷</Text>
                </Pressable>
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Jam selesai</Text>
                <Pressable
                  style={styles.pickerButton}
                  onPress={() => bukaPickerJam("jamSelesai")}
                >
                  <Text style={styles.pickerValue}>
                    {draft.jamSelesai || "Pilih jam selesai"}
                  </Text>
                  <Text style={styles.pickerIcon}>◷</Text>
                </Pressable>
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Laboratorium</Text>
                <Pressable
                  style={styles.pickerButton}
                  onPress={() => setPicker("lokasi")}
                >
                  <Text style={styles.pickerValue}>
                    {draft.lokasi || "Pilih laboratorium"}
                  </Text>
                  <Text style={styles.pickerIcon}>⌄</Text>
                </Pressable>
              </View>
            </ScrollView>

            {formError ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {formError}
              </Text>
            ) : null}

            <View style={styles.inline}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => setEditingJadwal(null)}
                style={[styles.modalButton, styles.cancelButton]}
              >
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={simpanPerubahanJadwal}
                style={[styles.modalButton, styles.saveButton]}
              >
                <Text style={styles.primaryButtonText}>
                  {busy ? "Menyimpan..." : "Simpan"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal pemilihan tanggal, jam, dan laboratorium. */}
      <Modal
        visible={picker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPicker(null)}
      >
        <View style={styles.overlay}>
          <View style={styles.pickerModal}>
            <View style={styles.pickerHeader}>
              <Text style={styles.modalTitle}>
                {picker === "tanggal"
                  ? "Pilih tanggal"
                  : picker === "lokasi"
                    ? "Pilih laboratorium"
                    : picker === "jamMulai"
                      ? "Pilih jam mulai"
                      : "Pilih jam selesai"}
              </Text>

              <Pressable onPress={() => setPicker(null)}>
                <Text style={styles.pickerClose}>✕</Text>
              </Pressable>
            </View>

            {picker === "tanggal" ? (
              <View>
                <View style={styles.monthHeader}>
                  <Pressable
                    style={styles.monthArrow}
                    onPress={() =>
                      setCalendarMonth(
                        (current) =>
                          new Date(
                            current.getFullYear(),
                            current.getMonth() - 1,
                            1,
                          ),
                      )
                    }
                  >
                    <Text style={styles.monthArrowText}>‹</Text>
                  </Pressable>

                  <Text style={styles.monthTitle}>
                    {NAMA_BULAN[calendarMonth.getMonth()]}{" "}
                    {calendarMonth.getFullYear()}
                  </Text>

                  <Pressable
                    style={styles.monthArrow}
                    onPress={() =>
                      setCalendarMonth(
                        (current) =>
                          new Date(
                            current.getFullYear(),
                            current.getMonth() + 1,
                            1,
                          ),
                      )
                    }
                  >
                    <Text style={styles.monthArrowText}>›</Text>
                  </Pressable>
                </View>

                <View style={styles.calendarGrid}>
                  {NAMA_HARI.map((hari) => (
                    <Text key={hari} style={styles.calendarWeekday}>
                      {hari}
                    </Text>
                  ))}

                  {calendarCells.map((day, index) => {
                    if (day === null) {
                      return (
                        <View
                          key={`empty-${index}`}
                          style={styles.calendarCell}
                        />
                      );
                    }

                    const value = dateKeTanggal(
                      new Date(
                        calendarMonth.getFullYear(),
                        calendarMonth.getMonth(),
                        day,
                      ),
                    );

                    const selected = draft.tanggal === value;

                    return (
                      <Pressable
                        key={value}
                        style={[
                          styles.calendarCell,
                          selected && styles.calendarCellSelected,
                        ]}
                        onPress={() => {
                          ubahDraft("tanggal", value);
                          setPicker(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.calendarDay,
                            selected && styles.calendarDaySelected,
                          ]}
                        >
                          {day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : picker === "lokasi" ? (
              <View style={styles.pickerOptions}>
                {LABORATORIUM_TETAP.map((lab) => (
                  <Pressable
                    key={lab.id}
                    style={[
                      styles.pickerOption,
                      draft.lokasi === lab.nama &&
                        styles.pickerOptionSelected,
                    ]}
                    onPress={() => {
                      ubahDraft("lokasi", lab.nama);
                      setPicker(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.pickerOptionText,
                        draft.lokasi === lab.nama &&
                          styles.pickerOptionTextSelected,
                      ]}
                    >
                      {lab.nama}
                    </Text>

                    {draft.lokasi === lab.nama ? (
                      <Text style={styles.pickerCheck}>✓</Text>
                    ) : null}
                  </Pressable>
                ))}
              </View>
            ) : (
              <View>
                <Text style={styles.wheelHint}>
                  Geser angka untuk memilih jam dan menit
                </Text>

                <View style={styles.wheelLabels}>
                  <Text style={styles.wheelLabel}>JAM</Text>
                  <Text style={styles.wheelLabel}>MENIT</Text>
                </View>

                <View style={styles.wheelContainer}>
                  <View
                    pointerEvents="none"
                    style={styles.wheelSelection}
                  />

                  <ScrollView
                    style={styles.wheelColumn}
                    showsVerticalScrollIndicator={false}
                    snapToInterval={WHEEL_ITEM_HEIGHT}
                    decelerationRate="fast"
                    contentContainerStyle={styles.wheelContent}
                    contentOffset={{
                      x: 0,
                      y:
                        WHEEL_PADDING +
                        Number(wheelHour) * WHEEL_ITEM_HEIGHT,
                    }}
                    onMomentumScrollEnd={(event) => {
                      const index = Math.max(
                        0,
                        Math.min(
                          23,
                          Math.round(
                            (event.nativeEvent.contentOffset.y -
                              WHEEL_PADDING) /
                              WHEEL_ITEM_HEIGHT,
                          ),
                        ),
                      );

                      setWheelHour(String(index).padStart(2, "0"));
                    }}
                  >
                    {PILIHAN_JAM.map((value) => (
                      <Pressable
                        key={value}
                        style={styles.wheelItem}
                        onPress={() => setWheelHour(value)}
                      >
                        <Text
                          style={[
                            styles.wheelNumber,
                            wheelHour === value &&
                              styles.wheelNumberSelected,
                          ]}
                        >
                          {value}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>

                  <Text style={styles.wheelColon}>:</Text>

                  <ScrollView
                    style={styles.wheelColumn}
                    showsVerticalScrollIndicator={false}
                    snapToInterval={WHEEL_ITEM_HEIGHT}
                    decelerationRate="fast"
                    contentContainerStyle={styles.wheelContent}
                    contentOffset={{
                      x: 0,
                      y:
                        WHEEL_PADDING +
                        Number(wheelMinute) * WHEEL_ITEM_HEIGHT,
                    }}
                    onMomentumScrollEnd={(event) => {
                      const index = Math.max(
                        0,
                        Math.min(
                          59,
                          Math.round(
                            (event.nativeEvent.contentOffset.y -
                              WHEEL_PADDING) /
                              WHEEL_ITEM_HEIGHT,
                          ),
                        ),
                      );

                      setWheelMinute(String(index).padStart(2, "0"));
                    }}
                  >
                    {PILIHAN_MENIT.map((value) => (
                      <Pressable
                        key={value}
                        style={styles.wheelItem}
                        onPress={() => setWheelMinute(value)}
                      >
                        <Text
                          style={[
                            styles.wheelNumber,
                            wheelMinute === value &&
                              styles.wheelNumberSelected,
                          ]}
                        >
                          {value}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>

                <View style={styles.wheelActions}>
                  <Pressable
                    style={[styles.modalButton, styles.cancelButton]}
                    onPress={() => setPicker(null)}
                  >
                    <Text style={styles.cancelText}>Batal</Text>
                  </Pressable>

                  <Pressable
                    style={[styles.modalButton, styles.saveButton]}
                    onPress={konfirmasiPickerJam}
                  >
                    <Text style={styles.primaryButtonText}>
                      Pilih {wheelHour}:{wheelMinute}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <View style={styles.state}>
      <Text style={styles.emptyTitle}>Belum ada data</Text>
      <Text style={styles.helper}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 40 },
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 18,
  },
  backArrow: { color: colors.primary, fontSize: 28 },
  backText: { color: colors.text, fontWeight: "700" },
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
    lineHeight: 19,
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
  tabs: { flexDirection: "row", gap: 8, marginBottom: 18 },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
  },
  tabSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: { color: colors.textMuted, fontSize: 12, fontWeight: "700" },
  tabTextSelected: { color: colors.bg },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: "800" },
  flex: { flex: 1 },
  helper: { color: colors.textMuted, fontSize: 12 },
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
  cardTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  cardDetail: { color: colors.textMuted, fontSize: 12, marginTop: 5 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: "hidden",
    fontSize: 10,
    fontWeight: "800",
  },
  badgeActive: { backgroundColor: colors.highlight, color: colors.text },
  badgeInactive: {
    backgroundColor: colors.border,
    color: colors.textMuted,
  },
  cardInfo: { marginTop: 12, marginBottom: 12, gap: 8 },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  infoLabel: { color: colors.textMuted, fontSize: 11, flex: 1 },
  infoValue: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "700",
    textAlign: "right",
    flex: 1,
  },
  primaryButton: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
  },
  primaryButtonText: {
    color: colors.bg,
    fontSize: 12,
    fontWeight: "800",
  },
  state: {
    alignItems: "center",
    padding: 32,
    backgroundColor: colors.surface,
    borderRadius: 13,
    gap: 8,
  },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800" },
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
  modalTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "800",
    marginTop: 6,
    marginBottom: 8,
  },
  modalSubtitle: { marginBottom: 12 },
  memberScroll: { maxHeight: 360 },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  memberName: { color: colors.text, fontSize: 13, fontWeight: "700" },
  memberDetail: { color: colors.textMuted, fontSize: 11, marginTop: 3 },
  memberStatus: { fontSize: 10, fontWeight: "800" },
  statusActive: { color: colors.primary },
  statusInactive: { color: colors.textMuted },
  closeButton: { marginTop: 14 },
  readOnlyBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  readOnlyLabel: { color: colors.textMuted, fontSize: 11 },
  readOnlyValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 4,
  },
  readOnlyHint: { color: colors.textMuted, fontSize: 10, marginTop: 4 },
  form: { paddingBottom: 4 },
  field: { marginBottom: 13 },
  fieldLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
  },
  inline: { flexDirection: "row", gap: 9, marginTop: 12 },
  errorText: { color: colors.primary, fontSize: 12, marginTop: 8 },
  modalButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 43,
    borderRadius: 10,
  },
  cancelButton: { borderWidth: 1, borderColor: colors.border },
  cancelText: { color: colors.text, fontWeight: "700" },
  saveButton: { backgroundColor: colors.primary },
  pickerButton: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
  },
  pickerValue: { color: colors.text, fontSize: 13, fontWeight: "600" },
  pickerIcon: { color: colors.primary, fontSize: 18, fontWeight: "800" },
  pickerModal: {
    maxHeight: "85%",
    borderRadius: 16,
    padding: 18,
    backgroundColor: colors.bg,
  },
  pickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pickerClose: { color: colors.textMuted, fontSize: 18, padding: 5 },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  monthTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  monthArrow: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  monthArrowText: { color: colors.primary, fontSize: 25, lineHeight: 28 },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarWeekday: {
    width: "14.2857%",
    textAlign: "center",
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    paddingVertical: 5,
  },
  calendarCell: {
    width: "14.2857%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  calendarCellSelected: { backgroundColor: colors.primary },
  calendarDay: { color: colors.text, fontSize: 12, fontWeight: "600" },
  calendarDaySelected: { color: colors.bg, fontWeight: "800" },
  pickerOptions: { gap: 7 },
  timeOptions: { maxHeight: 390 },
  wheelHint: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 12,
  },
  wheelLabels: {
    flexDirection: "row",
    justifyContent: "space-evenly",
    marginBottom: 6,
  },
  wheelLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  wheelContainer: {
    height: WHEEL_ITEM_HEIGHT * 5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    overflow: "hidden",
  },
  wheelColumn: {
    width: 76,
    height: WHEEL_ITEM_HEIGHT * 5,
    flexGrow: 0,
  },
  wheelContent: { paddingVertical: WHEEL_PADDING },
  wheelItem: {
    height: WHEEL_ITEM_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  wheelNumber: { color: colors.textMuted, fontSize: 20, fontWeight: "600" },
  wheelNumberSelected: {
    color: colors.primary,
    fontSize: 26,
    fontWeight: "900",
  },
  wheelColon: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
    marginHorizontal: 5,
  },
  wheelSelection: {
    position: "absolute",
    top: WHEEL_ITEM_HEIGHT * 2,
    left: 20,
    right: 20,
    height: WHEEL_ITEM_HEIGHT,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    borderRadius: 8,
  },
  wheelActions: { flexDirection: "row", gap: 9, marginTop: 14 },
  pickerOption: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  pickerOptionSelected: {
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.highlight,
  },
  pickerOptionText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  pickerOptionTextSelected: {
    color: colors.primary,
    fontWeight: "800",
  },
  pickerCheck: { color: colors.primary, fontWeight: "900", fontSize: 16 },
});
