import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors } from "../../constants/theme";
import { useAuth } from "../../hooks/useAuth";
import { HeaderNotifikasi } from "../../components/notifikasi/HeaderNotifikasi";
import {
  firestoreRefs,
  listenCollection,
} from "../../services/firebase/firestore";

import {
  SesiCard,
  SesiAktifCard,
  SesiFilterChips,
  type DataSesi,
  type FilterSesi,
} from "../../components/sesi";

import {
  useAsistenWorkflowStore,
  type JadwalSiap,
  type SesiAsisten,
} from "./AsistenWorkflowStore";


type Sesi = SesiAsisten;

type InfoSesi = Pick<
  Sesi,
  | "praktikum"
  | "pertemuanKe"
  | "kelas"
  | "lab"
  | "tanggal"
  | "jamMulai"
  | "jamSelesai"
>;

type Baris =
  | {
      tipe: "jadwal";
      key: string;
      jadwal: JadwalSiap;
    }
  | {
      tipe: "sesiBelum";
      key: string;
      sesi: Sesi;
    }
  | {
      tipe: "ditutup";
      key: string;
      sesi: Sesi;
    };

// Sesuaikan dengan route rekap yang sudah ada.
const RUTE_REKAP = "/asisten/rekap-sesi";

const WARNA = {
  ...colors,
  soft: "#F5F8F6",
};

const TEKS_KOSONG: Record<FilterSesi, string> = {
  belum_dibuka:
    "Belum ada jadwal sesi yang perlu dibuka.",
  ditutup:
    "Belum ada sesi yang ditutup.",
};

// --------------------------------------------------
// HELPER
// --------------------------------------------------

/**
 * Mengubah data jadwal atau sesi menjadi bentuk DataSesi.
 * Tidak mengubah struktur dokumen Firestore.
 */
function toDataSesi(
  item: InfoSesi & { id: string },
  status: DataSesi["status"],
): DataSesi {
  return {
    id: item.id,
    pertemuanKe: item.pertemuanKe,
    kelas: item.kelas,
    lab: item.lab,
    tanggal: item.tanggal,
    jamMulai: item.jamMulai,
    jamSelesai: item.jamSelesai,
    status,
  };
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
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: "default" | "numeric";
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
    </View>
  );
}

// --------------------------------------------------
// COMPONENT: KARTU KEHADIRAN
// --------------------------------------------------

function Kehadiran({
  hadir,
  total,
}: {
  hadir: number;
  total: number;
}) {
  const persentase =
    total > 0 ? Math.round((hadir / total) * 100) : 0;

  return (
    <View style={styles.attendanceSection}>
      <View style={styles.attendanceHeading}>
        <Text style={styles.attendanceLabel}>
          Kehadiran
        </Text>

        <Text style={styles.attendanceCount}>
          {hadir}
          <Text style={styles.attendanceTotal}>
            {" "}/ {total} hadir
          </Text>
        </Text>
      </View>

      <View
        accessibilityRole="progressbar"
        accessibilityValue={{
          min: 0,
          max: 100,
          now: persentase,
        }}
        style={styles.progressTrack}
      >
        <View
          style={[
            styles.progressFill,
            {
              width: `${persentase}%` as `${number}%`,
            },
          ]}
        />
      </View>
    </View>
  );
}

// --------------------------------------------------
// MAIN SCREEN
// --------------------------------------------------

export default function AsistenJadwalBerandaScreen() {
  const {
    sesi,
    jadwalSiap,
    bukaSesiDariJadwal,
    loading,
    error,
  } = useAsistenWorkflowStore();
  const { profile } = useAuth();
  const [statusNotifikasi, setStatusNotifikasi] = useState({
    uid: "",
    jumlah: 0,
    galat: "",
  });
  const jumlahBelumDibaca =
    statusNotifikasi.uid === profile?.uid ? statusNotifikasi.jumlah : 0;
  const galatNotifikasi =
    statusNotifikasi.uid === profile?.uid ? statusNotifikasi.galat : "";

  useEffect(() => {
    if (!profile?.uid) return undefined;

    return listenCollection(
      firestoreRefs.notifikasi(profile.uid),
      (notifikasi) => {
        setStatusNotifikasi({
        uid: profile.uid,
        jumlah: notifikasi.filter((item) => !item.dibaca).length,
        galat: "",
        });
      },
      (listenerError) => {
        setStatusNotifikasi({
        uid: profile.uid,
        jumlah: 0,
        galat: `Badge notifikasi gagal dimuat (${listenerError.message}).`,
        });
      },
    );
  }, [profile?.uid]);

  // FILTER
  const [filter, setFilter] =
    useState<FilterSesi>("belum_dibuka");

  // MODAL BUKA SESI
  const [target, setTarget] =
    useState<JadwalSiap | null>(null);

  const [kode, setKode] = useState("");
  const [catatan, setCatatan] = useState("");
  const [galatForm, setGalatForm] = useState("");
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  // --------------------------------------------------
  // SESI AKTIF
  // --------------------------------------------------

  const sesiDibuka = useMemo(
    () => sesi.filter((item) => item.status === "dibuka"),
    [sesi],
  );

  // --------------------------------------------------
  // DAFTAR SESI
  // --------------------------------------------------

  const baris = useMemo<Baris[]>(() => {
    // Menghindari jadwal yang sudah memiliki sesi agar tidak
    // muncul dua kali pada daftar belum dibuka.

    const idJadwalSiap = new Set(
      jadwalSiap.map((item) => item.id),
    );

    // Sesi lama yang tidak memiliki jadwal aktif tetap
    // ditampilkan sebagai sesi belum dibuka.

    const sesiBelumTerpisah = sesi
      .filter(
        (item) =>
          item.status === "belum_dibuka" &&
          !(
            item.jadwalId &&
            idJadwalSiap.has(item.jadwalId)
          ),
      )
      .sort(
        (a, b) =>
          a.tanggal.localeCompare(b.tanggal) ||
          a.jamMulai.localeCompare(b.jamMulai),
      );

    const belumDibuka: Baris[] = [
      ...jadwalSiap.map(
        (jadwal): Baris => ({
          tipe: "jadwal",
          key: `j-${jadwal.id}`,
          jadwal,
        }),
      ),

      ...sesiBelumTerpisah.map(
        (item): Baris => ({
          tipe: "sesiBelum",
          key: `b-${item.id}`,
          sesi: item,
        }),
      ),
    ];

    // Sesi terbaru ditampilkan paling atas.

    const ditutup: Baris[] = sesi
      .filter((item) => item.status === "ditutup")
      .sort(
        (a, b) =>
          b.tanggal.localeCompare(a.tanggal) ||
          b.jamMulai.localeCompare(a.jamMulai),
      )
      .map(
        (item): Baris => ({
          tipe: "ditutup",
          key: `t-${item.id}`,
          sesi: item,
        }),
      );

    return filter === "belum_dibuka"
      ? belumDibuka
      : ditutup;
  }, [filter, jadwalSiap, sesi]);

  // --------------------------------------------------
  // BUKA FORM
  // --------------------------------------------------

  function bukaForm(jadwal: JadwalSiap) {
    setTarget(jadwal);
    setKode("");
    setCatatan("");
    setGalatForm("");
    setPesan("");
  }

  // --------------------------------------------------
  // PROSES BUKA SESI
  // --------------------------------------------------

  async function bukaSesi() {
    if (!target || sibuk) return;

    if (!/^\d{4}$/.test(kode)) {
      setGalatForm(
        "Kode presensi harus tepat 4 digit.",
      );
      return;
    }

    try {
      setSibuk(true);
      setGalatForm("");

      const hasil = await bukaSesiDariJadwal(
        target.id,
        kode,
        catatan,
      );

      if (!hasil.success) {
        setGalatForm(hasil.message);
        return;
      }

      setTarget(null);
      setPesan(hasil.message);
    } catch (reason) {
      setGalatForm(
        reason instanceof Error
          ? reason.message
          : "Gagal membuka sesi.",
      );
    } finally {
      setSibuk(false);
    }
  }

  // --------------------------------------------------
  // RENDER DAFTAR SESI
  // --------------------------------------------------

  function renderBaris({ item }: { item: Baris }) {
    switch (item.tipe) {
      // ----------------------------------------------
      // JADWAL BELUM DIBUKA
      // ----------------------------------------------

      case "jadwal":
        return (
          <SesiCard
            sesi={toDataSesi(
              item.jadwal,
              "belum_dibuka",
            )}
            namaPraktikum={item.jadwal.praktikum}
            footer={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Buka sesi ${item.jadwal.praktikum}`}
                onPress={() => bukaForm(item.jadwal)}
                style={({ pressed }) => [
                  styles.openButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.openButtonText}>
                  Buka sesi
                </Text>
              </Pressable>
            }
          />
        );

      // ----------------------------------------------
      // SESI LAMA BELUM DIBUKA
      // ----------------------------------------------

      case "sesiBelum":
        return (
          <SesiCard
            sesi={item.sesi}
            namaPraktikum={item.sesi.praktikum}
            onPress={() =>
              router.push({
                pathname: "/asisten/detail-sesi",
                params: {
                  sesiId: item.sesi.id,
                },
              })
            }
          />
        );

      // ----------------------------------------------
      // SESI DITUTUP
      // ----------------------------------------------

      case "ditutup":
        return (
          <SesiCard
            sesi={item.sesi}
            namaPraktikum={item.sesi.praktikum}
            onPress={() =>
              router.push({
                pathname: RUTE_REKAP,
                params: {
                  sesiId: item.sesi.id,
                },
              })
            }
            footer={
              <>
                <Kehadiran
                  hadir={item.sesi.hadir}
                  total={item.sesi.total}
                />

                <View style={styles.cardFooter}>
                  <Text style={styles.detailLink}>
                    Lihat rekap sesi
                  </Text>
                  <Text style={styles.detailArrow}>
                    ›
                  </Text>
                </View>
              </>
            }
          />
        );
    }
  }

  // --------------------------------------------------
  // HEADER FLATLIST
  // --------------------------------------------------

  const header = (
    <View>
      {/* BRAND SIP! */}

      <View style={styles.brandRow}>
        <View style={styles.brandMark}>
          <Text style={styles.brandMarkText}>SIP!</Text>
        </View>

        <Text style={styles.brandName}>
          Sistem Informasi Praktikum
        </Text>
      </View>

      {/* HEADING */}

      <View style={styles.titleBlock}>
        <View style={styles.titleRow}>
          <Text style={styles.screenTitle}>Beranda</Text>
          <HeaderNotifikasi
            jumlahBelumDibaca={jumlahBelumDibaca}
            onPress={() => router.push("/asisten/notifikasi")}
          />
        </View>

        <Text style={styles.screenSubtitle}>
          Pantau sesi dan kehadiran praktikan.
        </Text>
      </View>

      {/* FEEDBACK */}

      {galatNotifikasi ? (
        <Text accessibilityRole="alert" style={styles.formError}>
          {galatNotifikasi}
        </Text>
      ) : null}

      {pesan ? (
        <Text
          accessibilityRole="alert"
          style={styles.notice}
        >
          {pesan}
        </Text>
      ) : null}

      {/* SESI AKTIF */}

      {sesiDibuka.map((item) => (
        <SesiAktifCard
          key={item.id}
          sesi={item}
          namaPraktikum={item.praktikum}
          statTambahan={{
            label: "Hadir",
            nilai: `${item.hadir}/${item.total}`,
          }}
          onPress={() =>
            router.push({
              pathname: "/asisten/detail-sesi",
              params: {
                sesiId: item.id,
              },
            })
          }
        />
      ))}

      {/* KETIKA TIDAK ADA SESI AKTIF */}

      {!loading && !error && sesiDibuka.length === 0 ? (
        <View style={styles.summaryCard}>
          <Text style={styles.summaryEyebrow}>
            SESI DIBUKA SAAT INI
          </Text>

          <Text style={styles.summaryEmpty}>
            Belum ada sesi yang dibuka.
          </Text>
        </View>
      ) : null}

      {/* HEADING DAFTAR SESI */}

      <View style={styles.listHeading}>
        <Text style={styles.listTitle}>
          Daftar sesi
        </Text>

        <Text style={styles.listSubtitle}>
          Pilih sesi untuk melihat informasi lengkap.
        </Text>
      </View>

      {/* FILTER PM1 */}

      <View style={styles.filterContainer}>
        <SesiFilterChips
          nilai={filter}
          onChange={setFilter}
        />
      </View>
    </View>
  );

  // --------------------------------------------------
  // SCREEN
  // --------------------------------------------------

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={styles.safeArea}
    >
      <FlatList
        data={loading || error ? [] : baris}
        keyExtractor={(item) => item.key}
        renderItem={renderBaris}
        ListHeaderComponent={header}
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyState}>
              <ActivityIndicator
                color={WARNA.primary}
              />

              <Text style={styles.emptyDescription}>
                Memuat jadwal sesi...
              </Text>
            </View>
          ) : error ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                Gagal memuat jadwal
              </Text>

              <Text style={styles.emptyDescription}>
                {error}
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.emptyState,
                styles.emptyStateCompact,
              ]}
            >
              <Text style={styles.emptyDescription}>
                {TEKS_KOSONG[filter]}
              </Text>
            </View>
          )
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />

      {/* ==========================================
          MODAL BUKA SESI
      ========================================== */}

      <Modal
        visible={!!target}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!sibuk) setTarget(null);
        }}
      >
        <KeyboardAvoidingView
          behavior={
            Platform.OS === "ios" ? "padding" : undefined
          }
          style={styles.modalBackdrop}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tutup form"
            disabled={sibuk}
            onPress={() => setTarget(null)}
            style={StyleSheet.absoluteFill}
          />

          <View style={styles.formCard}>
            <View style={styles.modalHeading}>
              <View style={styles.modalHeadingText}>
                <Text style={styles.cardEyebrow}>
                  BUKA SESI
                </Text>

                <Text style={styles.modalTitle}>
                  {target
                    ? `${target.praktikum} · Pertemuan ${target.pertemuanKe}`
                    : ""}
                </Text>

                <Text style={styles.sessionMeta}>
                  {target
                    ? `Kelas ${target.kelas} · ${target.jamMulai}–${target.jamSelesai}`
                    : ""}
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup"
                disabled={sibuk}
                onPress={() => setTarget(null)}
              >
                <Text style={styles.modalClose}>
                  ×
                </Text>
              </Pressable>
            </View>

            {/* KODE PRESENSI */}

            <Field
              label="Kode presensi (4 digit)"
              value={kode}
              onChangeText={(value) => {
                setKode(
                  value.replace(/\D/g, "").slice(0, 4),
                );

                if (galatForm) setGalatForm("");
              }}
              placeholder="1234"
              keyboardType="numeric"
            />

            {/* CATATAN */}

            <Field
              label="Catatan (opsional)"
              value={catatan}
              onChangeText={setCatatan}
              placeholder="Topik pertemuan"
            />

            {/* ERROR */}

            {galatForm ? (
              <Text
                accessibilityRole="alert"
                style={styles.formError}
              >
                {galatForm}
              </Text>
            ) : null}

            {/* TOMBOL MODAL */}

            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                disabled={sibuk}
                onPress={() => setTarget(null)}
                style={[
                  styles.modalButton,
                  styles.cancelButton,
                  sibuk && styles.disabledButton,
                ]}
              >
                <Text style={styles.cancelText}>
                  Batal
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={sibuk}
                onPress={bukaSesi}
                style={[
                  styles.modalButton,
                  styles.saveButton,
                  sibuk && styles.disabledButton,
                ]}
              >
                <Text style={styles.saveText}>
                  {sibuk ? "Membuka..." : "Buka sesi"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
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

  listContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
  },

  sessionMeta: {
    color: WARNA.textMuted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
  },

  cardEyebrow: {
    fontSize: 11,
    fontWeight: '600',
    color: '#888888',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  // BRAND SIP!

  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginBottom: 18,
  },

  brandMark: {
    width: 42,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WARNA.primary,
  },

  brandMarkText: {
    color: WARNA.surface,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: -0.3,
  },

  brandName: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.1,
  },

  // HEADING

  titleBlock: {
    marginBottom: 20,
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },

  screenTitle: {
    flex: 1,
    color: WARNA.text,
    fontSize: 27,
    lineHeight: 33,
    fontWeight: "800",
    letterSpacing: -0.7,
  },

  screenSubtitle: {
    color: WARNA.textMuted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },

  pressed: {
    opacity: 0.75,
  },

  disabledButton: {
    opacity: 0.5,
  },

  // FEEDBACK

  notice: {
    color: WARNA.text,
    backgroundColor: WARNA.highlight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
    fontSize: 12,
    fontWeight: "700",
  },

  // EMPTY ACTIVE SESSION

  summaryCard: {
    padding: 17,
    borderRadius: 20,
    backgroundColor: WARNA.text,
    marginBottom: 26,
  },

  summaryEyebrow: {
    color: "rgba(254, 255, 224, 0.78)",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 12,
  },

  summaryEmpty: {
    color: "rgba(254, 255, 224, 0.78)",
    fontSize: 13,
    lineHeight: 19,
  },

  // LIST HEADING

  listHeading: {
    marginTop: 8,
    marginBottom: 14,
  },

  listTitle: {
    color: WARNA.text,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "800",
    letterSpacing: -0.2,
  },

  listSubtitle: {
    color: WARNA.textMuted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 3,
  },

  filterContainer: {
    marginBottom: 16,
  },

  // CARD FOOTER: KEHADIRAN

  attendanceSection: {
    marginTop: 15,
  },

  attendanceHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 7,
  },

  attendanceLabel: {
    color: WARNA.textMuted,
    fontSize: 11,
    fontWeight: "600",
  },

  attendanceCount: {
    color: WARNA.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  attendanceTotal: {
    color: WARNA.textMuted,
    fontWeight: "600",
  },
  progressTrack: {
    height: 6,
    overflow: "hidden",
    borderRadius: 99,
    backgroundColor: WARNA.border,
  },
  progressFill: {
    height: "100%",
    borderRadius: 99,
    backgroundColor: WARNA.primary,
  },

  cardFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 5,
    marginTop: 14,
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
  // BUTTON BUKA SESI
  openButton: {
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
    borderRadius: 12,
    backgroundColor: WARNA.primary,
  },
  openButtonText: {
    color: WARNA.surface,
    fontSize: 13,
    fontWeight: "800",
  },
  // EMPTY STATE
  emptyState: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 42,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: WARNA.border,
    backgroundColor: WARNA.soft,
  },
  emptyStateCompact: {
    paddingVertical: 22,
    marginBottom: 13,
  },
  emptyTitle: {
    color: WARNA.text,
    fontSize: 16,
    fontWeight: "800",
  },
  emptyDescription: {
    color: WARNA.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 5,
  },
  // MODAL
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  formCard: {
    padding: 20,
    paddingBottom: 28,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: WARNA.surface,
  },
  modalHeading: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 16,
  },
  modalHeadingText: {
    flex: 1,
  },
  modalTitle: {
    color: WARNA.text,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "800",
    letterSpacing: -0.2,
    marginTop: 4,
  },
  modalClose: {
    color: WARNA.text,
    fontSize: 28,
    lineHeight: 30,
  },

  // FIELD

  field: {
    marginBottom: 13,
  },

  fieldLabel: {
    color: WARNA.textMuted,
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 6,
  },

  input: {
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WARNA.border,
    backgroundColor: WARNA.bg,
    color: WARNA.text,
    fontSize: 14,
  },

  formError: {
    color: "#B4233F",
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 10,
  },
  // MODAL ACTIONS
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },

  modalButton: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },

  cancelButton: {
    borderWidth: 1,
    borderColor: WARNA.border,
    backgroundColor: WARNA.bg,
  },

  cancelText: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "700",
  },

  saveButton: {
    backgroundColor: WARNA.primary,
  },

  saveText: {
    color: WARNA.surface,
    fontSize: 12,
    fontWeight: "800",
  },
});