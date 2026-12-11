import HeaderPages from "@/components/ui/HeaderPages";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import QrSesiCard from "../../components/qr/QrSesiCard";
import SesiCard from "../../components/sesi/SesiCard";
import { firestoreRefs, readDocument } from "../../services/firebase/firestore";
import { WARNA as BASE_WARNA, globalStyles } from "../../styles/global";
import {
  useAsistenWorkflowStore,
  type SesiAsisten,
} from "./AsistenWorkflowStore";

const WARNA = {
  ...BASE_WARNA,
  soft: "#F5F8F6",
};

type TindakanKonfirmasi = "buka" | "tutup" | null;

type Sesi = SesiAsisten;

function Tombol({
  label,
  variant = "primary",
  onPress,
  disabled = false,
}: {
  label: string;
  variant?: "primary" | "outline" | "danger";
  onPress: () => void;
  disabled?: boolean;
}) {
  const buttonStyle =
    variant === "outline"
      ? globalStyles.buttonOutline
      : variant === "danger"
        ? globalStyles.buttonDanger
        : globalStyles.buttonPrimary;

  const textStyle =
    variant === "danger"
      ? globalStyles.buttonTextDanger
      : variant === "outline"
        ? globalStyles.buttonTextOutline
        : globalStyles.buttonTextPrimary;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        globalStyles.button,
        buttonStyle,
        pressed && globalStyles.buttonPressed,
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={[globalStyles.buttonText, textStyle]}>{label}</Text>
    </Pressable>
  );
}

export default function AsistenDetailSesiScreen() {
  const { sesiId } = useLocalSearchParams<{ sesiId?: string }>();
  const {
    sesi: daftarSesi,
    loading: storeLoading,
    buka,
    tutup,
  } = useAsistenWorkflowStore();

  const requestedId = Array.isArray(sesiId) ? sesiId[0] : sesiId;
  // Jangan memilih sesi pertama secara otomatis jika parameter sesiId tidak ada.
  const sesiStore = requestedId
    ? daftarSesi.find((item) => item.id === requestedId)
    : undefined;

  const [sesi, setSesi] = useState<Sesi | null>(() => sesiStore ?? null);
  const [formTerbuka, setFormTerbuka] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState<TindakanKonfirmasi>(null);
  const [kodePresensi, setKodePresensi] = useState("");
  const [catatan, setCatatan] = useState("");
  const [errorKode, setErrorKode] = useState("");
  const [memproses, setMemproses] = useState(false);

  useEffect(() => {
    if (sesiStore) {
      setSesi(sesiStore);
      setCatatan(sesiStore.catatan ?? "");
      setKodePresensi(sesiStore.kodePresensi ?? "");

      // If opened but code not loaded yet, fetch from Firestore
      if (sesiStore.status === "dibuka" && !sesiStore.kodePresensi) {
        let masihAktif = true;
        readDocument(firestoreRefs.kodePresensi(sesiStore.id))
          .then((doc) => {
            if (masihAktif && doc?.kode) {
              setSesi((curr) =>
                curr && curr.id === sesiStore.id
                  ? { ...curr, kodePresensi: doc.kode }
                  : curr,
              );
            }
          })
          .catch((error) => {
            console.warn("Gagal memuat kode presensi:", error);
          });
        return () => {
          masihAktif = false;
        };
      }
    }
  }, [sesiStore]);

  function bukaForm() {
    setKodePresensi("");
    setCatatan(sesi?.catatan ?? "");
    setErrorKode("");
    setFormTerbuka(true);
  }

  function lanjutKonfirmasiBuka() {
    if (!/^\d{4}$/.test(kodePresensi)) {
      setErrorKode("Kode presensi harus terdiri dari 4 angka.");
      return;
    }

    setErrorKode("");
    setFormTerbuka(false);
    setKonfirmasi("buka");
  }

  async function jalankanKonfirmasi() {
    if (!sesi || !konfirmasi || memproses) return;

    setMemproses(true);
    setErrorKode("");
    try {
      if (konfirmasi === "buka") {
        const result = await buka(sesi.id, kodePresensi.trim(), catatan);
        if (!result.success) {
          setKonfirmasi(null);
          setFormTerbuka(true);
          setErrorKode(result.message);
          return;
        }
        setSesi((sesiSaatIni) =>
          sesiSaatIni
            ? {
                ...sesiSaatIni,
                status: "dibuka",
                kodePresensi: kodePresensi.trim(),
                catatan: catatan.trim(),
              }
            : null,
        );
      } else {
        const result = await tutup(sesi.id);
        if (!result.success) {
          setErrorKode(result.message);
          setKonfirmasi(null);
          return;
        }
        setSesi((sesiSaatIni) =>
          sesiSaatIni ? { ...sesiSaatIni, status: "ditutup" } : null,
        );
      }
      setKonfirmasi(null);
    } catch (error) {
      console.error("Gagal memproses sesi:", error);
      setErrorKode("Tindakan gagal diproses. Periksa koneksi lalu coba lagi.");
      setKonfirmasi(null);
    } finally {
      setMemproses(false);
    }
  }

  function bukaRekap() {
    if (!sesi) return;
    router.push({
      pathname: "/asisten/rekap-sesi",
      params: { sesiId: sesi.id },
    });
  }

  function kembali() {
    if (router.canGoBack()) router.back();
    else router.replace("/asisten/beranda");
  }

  if (!sesi) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
        <View style={styles.page}>
          <HeaderPages title="Detail Sesi" onBackPress={kembali} />
          <View style={styles.emptyContainer}>
            {storeLoading ? (
              <>
                <ActivityIndicator size="large" color={WARNA.primary} />
                <Text style={styles.loadingText}>Memuat detail sesi…</Text>
              </>
            ) : (
              <>
                <Text style={styles.emptyTitle}>Sesi tidak ditemukan</Text>
                <Text style={styles.emptyText}>
                  Sesi ini mungkin sudah dihapus atau belum tersedia di Cloud
                  Firestore.
                </Text>
                <View style={{ marginTop: 16 }}>
                  <Tombol label="Kembali ke Jadwal" onPress={kembali} />
                </View>
              </>
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <HeaderPages title="Detail Sesi" onBackPress={kembali} />

        {!!errorKode && !formTerbuka && (
          <View style={styles.errorNotice}>
            <Text style={styles.errorNoticeText}>{errorKode}</Text>
          </View>
        )}

        <SesiCard variant="asprak" sesi={sesi} namaPraktikum={sesi.praktikum} />

        {!!sesi.catatan && (
          <View style={styles.topicBox}>
            <Text style={styles.topicTitle}>Topik pertemuan</Text>
            <Text style={styles.topicValue}>{sesi.catatan}</Text>
          </View>
        )}

        {sesi.status === "dibuka" && !!sesi.kodePresensi && (
          <>
            <QrSesiCard
              sesiId={sesi.id}
              kode={sesi.kodePresensi}
              namaPraktikum={sesi.praktikum}
              pertemuanKe={sesi.pertemuanKe}
              kelas={sesi.kelas}
            />
          </>
        )}

        {sesi.status === "belum_dibuka" && (
          <View style={styles.actions}>
            <Tombol label="Buka Sesi" onPress={bukaForm} />
          </View>
        )}

        {sesi.status === "dibuka" && (
          <View style={styles.actions}>
            <Tombol label="Lihat Rekap" onPress={bukaRekap} />
            <Tombol
              label="Tutup Sesi"
              variant="danger"
              onPress={() => setKonfirmasi("tutup")}
              disabled={memproses}
            />
          </View>
        )}

        {sesi.status === "ditutup" && (
          <>
            <View style={styles.closedNotice}>
              <View style={styles.closedMark}>
                <Text style={styles.closedMarkText}>✓</Text>
              </View>
              <View style={styles.closedCopy}>
                <Text style={styles.closedTitle}>Sesi telah ditutup</Text>
                <Text style={styles.closedDescription}>
                  Praktikan tidak dapat melakukan presensi lagi.
                </Text>
              </View>
            </View>
            <View style={styles.actions}>
              <Tombol label="Lihat Rekap" onPress={bukaRekap} />
            </View>
          </>
        )}
      </ScrollView>

      <Modal
        visible={formTerbuka}
        transparent
        animationType="slide"
        onRequestClose={() => setFormTerbuka(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalBackdrop}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tutup form"
            onPress={() => setFormTerbuka(false)}
            style={StyleSheet.absoluteFill}
          />

          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />

            <Text style={styles.sheetTitle}>Buka sesi praktikum</Text>
            <Text style={styles.sheetSubtitle}>
              Tentukan kode presensi 4 angka untuk sesi ini.
            </Text>

            <Text style={styles.inputLabel}>Kode presensi</Text>
            <TextInput
              value={kodePresensi}
              onChangeText={(value) => {
                setKodePresensi(value.replace(/\D/g, "").slice(0, 4));
                if (errorKode) setErrorKode("");
              }}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="Contoh: 4827"
              placeholderTextColor={WARNA.textMuted}
              style={[
                styles.input,
                styles.codeInput,
                !!errorKode && styles.inputError,
              ]}
            />
            {!!errorKode && <Text style={styles.errorText}>{errorKode}</Text>}

            <Text style={styles.inputLabel}>Catatan (opsional)</Text>
            <TextInput
              value={catatan}
              onChangeText={setCatatan}
              placeholder="Misal: materi pengantar bab 3"
              placeholderTextColor={WARNA.textMuted}
              style={styles.input}
            />

            <View style={styles.sheetActions}>
              <Tombol
                label="Batal"
                variant="outline"
                onPress={() => setFormTerbuka(false)}
              />
              <Tombol label="Lanjutkan" onPress={lanjutKonfirmasiBuka} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={konfirmasi !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setKonfirmasi(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Batalkan konfirmasi"
            onPress={() => setKonfirmasi(null)}
            style={StyleSheet.absoluteFill}
          />

          <View style={styles.confirmDialog}>
            <Text style={styles.confirmTitle}>
              {konfirmasi === "buka" ? "Buka sesi sekarang?" : "Tutup sesi?"}
            </Text>
            <Text style={styles.confirmDescription}>
              {konfirmasi === "buka"
                ? `Kode ${kodePresensi} akan diaktifkan untuk praktikan.`
                : "Praktikan tidak bisa melakukan presensi lagi setelah sesi ditutup."}
            </Text>

            <View style={styles.confirmActions}>
              <Tombol
                label="Batal"
                variant="outline"
                onPress={() => setKonfirmasi(null)}
                disabled={memproses}
              />
              <Tombol
                label={
                  memproses
                    ? "Memproses…"
                    : konfirmasi === "buka"
                      ? "Buka Sesi"
                      : "Tutup Sesi"
                }
                variant={konfirmasi === "tutup" ? "danger" : "primary"}
                onPress={jalankanKonfirmasi}
                disabled={memproses}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: WARNA.bg,
  },
  page: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 40,
    gap: 16,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 64,
    paddingHorizontal: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: WARNA.textMuted,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: WARNA.text,
    marginBottom: 8,
    textAlign: "center",
  },
  emptyText: {
    fontSize: 14,
    color: WARNA.textMuted,
    textAlign: "center",
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingVertical: 6,
    paddingRight: 12,
    gap: 4,
  },
  backArrow: {
    fontSize: 22,
    color: WARNA.text,
    lineHeight: 22,
  },
  backLabel: {
    fontSize: 14,
    color: WARNA.text,
    fontWeight: "500",
  },
  heading: {
    gap: 4,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: WARNA.textMuted,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: WARNA.text,
  },
  subtitle: {
    fontSize: 14,
    color: WARNA.textMuted,
  },
  topicBox: {
    backgroundColor: WARNA.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 16,
  },
  topicTitle: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
  },
  topicValue: {
    fontSize: 14,
    color: WARNA.text,
  },
  errorNotice: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WARNA.primary,
    backgroundColor: WARNA.soft,
  },
  errorNoticeText: {
    color: WARNA.primary,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "600",
  },
  closedNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 12,
    backgroundColor: WARNA.soft,
    borderWidth: 1,
    borderColor: WARNA.border,
  },
  closedMark: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: WARNA.text,
    alignItems: "center",
    justifyContent: "center",
  },
  closedMarkText: {
    color: WARNA.bg,
    fontSize: 14,
    fontWeight: "700",
  },
  closedCopy: {
    flex: 1,
  },
  closedTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: WARNA.text,
  },
  closedDescription: {
    fontSize: 12,
    color: WARNA.textMuted,
    marginTop: 2,
  },
  actions: {
    gap: 8,
    marginTop: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(23, 69, 74, 0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: WARNA.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    gap: 12,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: WARNA.border,
    alignSelf: "center",
    marginBottom: 8,
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: WARNA.text,
  },
  sheetSubtitle: {
    fontSize: 13,
    color: WARNA.textMuted,
    marginBottom: 8,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: WARNA.text,
  },
  input: {
    backgroundColor: WARNA.soft,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WARNA.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    color: WARNA.text,
  },
  codeInput: {
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: 8,
    textAlign: "center",
  },
  inputError: {
    borderColor: WARNA.primary,
  },
  errorText: {
    fontSize: 12,
    color: WARNA.primary,
    marginTop: -4,
  },
  sheetActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  confirmDialog: {
    margin: 24,
    backgroundColor: WARNA.bg,
    borderRadius: 20,
    padding: 24,
    gap: 12,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: WARNA.text,
  },
  confirmDescription: {
    fontSize: 14,
    color: WARNA.textMuted,
    lineHeight: 20,
  },
  confirmActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
});
