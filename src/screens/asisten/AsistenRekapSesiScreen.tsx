import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import HeaderPages from '@/components/ui/HeaderPages';
import SesiCard from "../../components/sesi/SesiCard";
import { palette, colors as WARNA } from "../../constants/theme";
import { useRekapPresensiAsprak } from "./useRekapPresensiAsprak";

// type PraktikanHadir = {
//   id: string;
//   nama: string;
//   nim: string;
//   waktu: string;
// };

function StatusKehadiranBadge({
  status,
  menitTerlambat,
}: {
  status: "hadir" | "terlambat" | "izin" | "sakit" | "izin_menunggu" | "belum";
  menitTerlambat: number | null;
}) {
  const label =
    status === "hadir"
      ? "Hadir"
      : status === "terlambat"
        ? `Terlambat${menitTerlambat === null ? "" : ` · ${menitTerlambat} menit`}`
        : status === "izin"
          ? "Izin"
          : status === "sakit"
            ? "Sakit"
            : status === "izin_menunggu"
              ? "Izin menunggu"
              : "Belum";
  return (
    <View
      style={[
        styles.attendanceBadge,
        status === "terlambat" && styles.attendanceLate,
        status === "izin" && styles.attendanceExcused,
        status === "sakit" && styles.attendanceSick,
        status === "izin_menunggu" && styles.attendanceWaiting,
        status === "belum" && styles.attendanceMissing,
      ]}
    >
      <Text
        style={[
          styles.attendanceBadgeText,
          status === "terlambat" && styles.attendanceLateText,
          status === "belum" && styles.attendanceMissingText,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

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
      ? styles.buttonOutline
      : variant === "danger"
        ? styles.buttonDanger
        : styles.buttonPrimary;

  const textStyle =
    variant === "outline" || variant === "danger"
      ? styles.buttonTextDark
      : styles.buttonTextLight;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        buttonStyle,
        pressed && styles.pressed,
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={[styles.buttonText, textStyle]}>{label}</Text>
    </Pressable>
  );
}

function formatLokasi(jarak: number | null, akurasi: number | null) {
  if (jarak === null) return "Lokasi tidak tercatat";
  const bagianAkurasi =
    akurasi === null ? "" : ` · akurasi ±${Math.round(akurasi)} m`;
  return `Jarak ${Math.round(jarak)} m${bagianAkurasi}`;
}

export default function AsistenRekapSesiScreen() {
  const { sesiId, returnTo, returnKelasId, returnFilter } = useLocalSearchParams<{
    sesiId?: string;
    returnTo?: string;
    returnKelasId?: string;
    returnFilter?: string;
  }>();
  const activeSessionId = Array.isArray(sesiId) ? sesiId[0] : sesiId;
  const asalHalaman = Array.isArray(returnTo) ? returnTo[0] : returnTo;
  const asalKelasId = Array.isArray(returnKelasId)
    ? returnKelasId[0]
    : returnKelasId;
  const filterAsal = Array.isArray(returnFilter)
    ? returnFilter[0]
    : returnFilter;
  const { session, daftar, status, error, offline, retry, tutup } =
    useRekapPresensiAsprak(activeSessionId);

  const [modalTutupTerbuka, setModalTutupTerbuka] = useState(false);
  const [menutup, setMenutup] = useState(false);
  const [feedback, setFeedback] = useState("");

  function kembaliKeDetail() {
    if (asalHalaman === "beranda") {
      router.replace("/asisten/beranda");
      return;
    }

    if (asalHalaman === "kelola-jadwal") {
      if (asalKelasId) {
        router.replace({
          pathname: "/asisten/kelola",
          params: {
            jadwalKelasId: asalKelasId,
            filterJadwal: filterAsal,
          },
        });
      } else {
        router.replace("/asisten/kelola");
      }
      return;
    }

    if (router.canGoBack()) {
      router.back();
      return;
    }
    if (activeSessionId) {
      router.replace({
        pathname: '/asisten/detail-sesi',
        params: { sesiId: activeSessionId },
      });
      return;
    }
    router.replace('/asisten/beranda');
  }

  async function tutupSesi() {
    if (!session || menutup || offline || session.status !== "dibuka") return;
    setMenutup(true);
    setFeedback("");
    try {
      const result = await tutup(session.id);
      setFeedback(result.message);
      if (result.success) setModalTutupTerbuka(false);
    } catch (error) {
      console.error("Gagal menutup sesi dari halaman rekap:", error);
      setFeedback("Sesi gagal ditutup. Periksa koneksi, lalu coba lagi.");
    } finally {
      setMenutup(false);
    }
  }

  // Loading, error, atau sesi tidak ditemukan
  if (status !== "ready" || !session) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
        <View style={styles.page}>
          <HeaderPages
            title="Rekap Kehadiran"
            onBackPress={kembaliKeDetail}
          />

          <View style={styles.emptyState}>
            {status === "loading" ? (
              <>
                <ActivityIndicator size="large" color={WARNA.primary} />
                <Text style={styles.emptyDescription}>Memuat rekap…</Text>
              </>
            ) : status === "error" ? (
              <>
                <Text style={styles.emptyTitle}>Rekap tidak bisa dimuat</Text>
                <Text style={styles.emptyDescription}>
                  {error || "Periksa koneksi internetmu, lalu coba lagi."}
                </Text>
                <Tombol label="Coba lagi" onPress={retry} />
              </>
            ) : (
              <>
                <Text style={styles.emptyTitle}>Sesi tidak ditemukan</Text>
                <Text style={styles.emptyDescription}>
                  Sesi ini mungkin sudah dihapus. Kembali ke daftar sesi.
                </Text>
              </>
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const jumlahHadir = daftar.filter(
    (item) => item.status === "hadir" || item.status === "terlambat",
  ).length;
  const jumlahTerlambat = daftar.filter(
    (item) => item.status === "terlambat",
  ).length;
  const jumlahIzin = daftar.filter((item) => item.catatanIzin).length;
  const jumlahBelum = daftar.filter(
    (item) => item.status === "belum" || item.status === "izin_menunggu",
  ).length;
  const jumlahPraktikan = daftar.length;
  const persentase =
    jumlahPraktikan > 0
      ? Math.round((jumlahHadir / jumlahPraktikan) * 100)
      : 0;

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
      <View style={styles.page}>
        <HeaderPages
          title="Rekap Kehadiran"
          onBackPress={kembaliKeDetail}
        />

        <ScrollView
          style={styles.pageScroll}
          contentContainerStyle={styles.pageScrollContent}
          showsVerticalScrollIndicator={false}
        >
          {offline && (
            <View style={styles.offlineBanner}>
              <Text style={styles.offlineText}>
                Kamu sedang offline. Daftar kehadiran mungkin belum yang terbaru.
              </Text>
            </View>
          )}

          <SesiCard
            variant="asprak"
            sesi={session}
            namaPraktikum={session.praktikum}
          />

          <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.summaryEyebrow}>TOTAL KEHADIRAN</Text>
              <Text style={styles.summaryCount}>
                {jumlahHadir}
                <Text style={styles.summaryTotal}> / {jumlahPraktikan}</Text>
              </Text>
              <Text style={styles.summaryCaption}>praktikan hadir</Text>
            </View>
            <View style={styles.percentCircle}>
              <Text style={styles.percentValue}>{persentase}%</Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${persentase}%` as `${number}%` },
              ]}
            />
          </View>
          <Text style={styles.summaryBreakdown}>
            Terlambat {jumlahTerlambat} · Hadir berizin {jumlahIzin} · Belum {jumlahBelum}
          </Text>
          </View>

          <View style={styles.listHeading}>
          <View>
            <Text style={styles.listTitle}>Daftar praktikan</Text>
            <Text style={styles.listSubtitle}>
              Status seluruh praktikan aktif di kelas
            </Text>
          </View>
          <Text style={styles.listCount}>{jumlahPraktikan} praktikan</Text>
          </View>

          <View style={styles.list}>
          {daftar.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIcon}>
                <Text style={styles.emptyIconText}>—</Text>
              </View>
              <Text style={styles.emptyTitle}>Belum ada praktikan aktif</Text>
              <Text style={styles.emptyDescription}>
                Peserta aktif di kelas akan muncul di rekap ini.
              </Text>
            </View>
          ) : (
            <View style={styles.listContent}>
              {daftar.map((praktikan, index) => (
              <View key={praktikan.id} style={styles.attendeeRow}>
                <Text style={styles.attendeeNumber}>
                  {String(index + 1).padStart(2, "0")}
                </Text>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {praktikan.nama
                      .split(" ")
                      .slice(0, 2)
                      .map((bagian) => bagian[0])
                      .join("")
                      .toUpperCase()}
                  </Text>
                </View>
                <View style={styles.attendeeInfo}>
                  <Text style={styles.attendeeName}>{praktikan.nama}</Text>
                  <Text style={styles.attendeeNim}>{praktikan.nim}</Text>
                  {(praktikan.status === "hadir" ||
                    praktikan.status === "terlambat") && !praktikan.catatanIzin && (
                    <Text style={styles.attendeeLokasi}>
                      {formatLokasi(praktikan.jarakMeter, praktikan.akurasi)}
                    </Text>
                  )}
                  {praktikan.catatanIzin ? (
                    <Text style={styles.attendeeLokasi}>
                      Catatan izin: {praktikan.catatanIzin}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.attendeeStatus}>
                  <StatusKehadiranBadge
                    status={praktikan.status}
                    menitTerlambat={praktikan.menitTerlambat}
                  />
                  {praktikan.waktu !== "—" ? (
                    <View style={styles.timePill}>
                      <Text style={styles.timeText}>{praktikan.waktu}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              ))}
            </View>
          )}
          </View>

          {feedback ? (
          <Text accessibilityRole="alert" style={styles.feedback}>
            {feedback}
          </Text>
        ) : null}
        {session.status === "dibuka" ? (
          <View style={styles.bottomAction}>
            <Tombol
              label={menutup ? "Menutup…" : "Tutup Sesi"}
              variant="danger"
              disabled={offline || menutup}
              onPress={() => setModalTutupTerbuka(true)}
            />
          </View>
        ) : (
          <View style={styles.closedBanner}>
            <View style={styles.closedCheck}>
              <Text style={styles.closedCheckText}>
                {session.status === "ditutup" ? "✓" : "·"}
              </Text>
            </View>
            <Text style={styles.closedText}>
              {session.status === "ditutup"
                ? "Sesi telah ditutup"
                : "Sesi belum dibuka"}
            </Text>
          </View>
          )}
        </ScrollView>
      </View>

      <Modal
        visible={modalTutupTerbuka}
        transparent
        animationType="fade"
        onRequestClose={() => setModalTutupTerbuka(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Batalkan konfirmasi"
            onPress={() => setModalTutupTerbuka(false)}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalIcon}>
              <Text style={styles.modalIconText}>!</Text>
            </View>
            <Text style={styles.modalTitle}>Tutup sesi?</Text>
            <Text style={styles.modalDescription}>
              Presensi tidak bisa dilakukan lagi setelah sesi ditutup.
            </Text>
            <View style={styles.modalActions}>
              <Tombol
                label="Batal"
                variant="outline"
                disabled={menutup}
                onPress={() => setModalTutupTerbuka(false)}
              />
              <Tombol
                label={menutup ? "Menutup…" : "Tutup Sesi"}
                variant="danger"
                disabled={menutup}
                onPress={tutupSesi}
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
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 16,
  },
  pageScroll: {
    flex: 1,
  },
  pageScrollContent: {
    gap: 16,
    paddingBottom: 16,
  },
  backButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 8,
    paddingRight: 12,
  },
  backArrow: {
    color: WARNA.primary,
    fontSize: 28,
    lineHeight: 28,
    marginTop: -3,
  },
  backLabel: {
    color: WARNA.text,
    fontSize: 13,
    fontWeight: "700",
  },
  heading: {
    marginTop: 14,
    marginBottom: 16,
  },
  eyebrow: {
    color: WARNA.primary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 5,
  },
  title: {
    color: WARNA.text,
    fontSize: 27,
    lineHeight: 33,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  summaryCard: {
    marginTop: 14,
    padding: 18,
    borderRadius: 20,
    backgroundColor: WARNA.text,
  },
  summaryTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  summaryEyebrow: {
    color: "rgba(254, 255, 224, 0.75)",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  summaryCount: {
    color: WARNA.surface,
    fontSize: 31,
    lineHeight: 37,
    fontWeight: "800",
    marginTop: 5,
  },
  summaryTotal: {
    color: "rgba(254, 255, 224, 0.72)",
    fontSize: 18,
    fontWeight: "600",
  },
  summaryCaption: {
    color: "rgba(254, 255, 224, 0.75)",
    fontSize: 11,
    marginTop: 1,
  },
  percentCircle: {
    width: 60,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: WARNA.highlight,
    borderRadius: 30,
  },
  percentValue: {
    color: WARNA.highlight,
    fontSize: 14,
    fontWeight: "800",
  },
  progressTrack: {
    height: 7,
    overflow: "hidden",
    borderRadius: 99,
    backgroundColor: "rgba(254, 255, 224, 0.2)",
  },
  progressFill: {
    height: "100%",
    borderRadius: 99,
    backgroundColor: WARNA.highlight,
  },
  listHeading: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 22,
    marginBottom: 11,
  },
  listTitle: {
    color: WARNA.text,
    fontSize: 16,
    fontWeight: "800",
  },
  listSubtitle: {
    color: WARNA.textMuted,
    fontSize: 10,
    marginTop: 3,
  },
  listCount: {
    color: WARNA.primary,
    fontSize: 11,
    fontWeight: "800",
  },
  feedback: {
    color: WARNA.text,
    backgroundColor: WARNA.highlight,
    borderRadius: 10,
    padding: 10,
    fontSize: 12,
    marginBottom: 8,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: 8,
    paddingBottom: 12,
  },
  attendeeRow: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 11,
    paddingVertical: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 15,
    backgroundColor: WARNA.bg,
  },
  attendeeNumber: {
    width: 12,
    color: WARNA.textMuted,
    fontSize: 10,
    fontWeight: "700",
  },
  avatar: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: palette.teal[100],
  },
  avatarText: {
    color: palette.teal[40],
    fontSize: 10,
    fontWeight: "800",
  },
  attendeeInfo: {
    flex: 1,
    minWidth: 0,
  },
  attendeeName: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "700",
  },
  attendeeNim: {
    color: WARNA.textMuted,
    fontSize: 10,
    marginTop: 3,
  },
  attendeeLokasi: {
    fontSize: 12,
    color: WARNA.textMuted,
    marginTop: 2,
  },
  attendeeStatus: {
    alignItems: "flex-end",
    gap: 5,
  },
  attendanceBadge: {
    alignSelf: "flex-end",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: WARNA.highlight,
  },
  attendanceLate: {
    backgroundColor: WARNA.primary,
  },
  attendanceExcused: {
    backgroundColor: WARNA.accent,
  },
  attendanceSick: {
    backgroundColor: WARNA.surface,
  },
  attendanceWaiting: {
    backgroundColor: WARNA.bg,
    borderWidth: 1,
    borderColor: WARNA.border,
  },
  attendanceMissing: {
    backgroundColor: WARNA.bg,
    borderWidth: 1,
    borderColor: WARNA.border,
  },
  attendanceBadgeText: {
    color: WARNA.text,
    fontSize: 10,
    fontWeight: "700",
  },
  attendanceLateText: {
    color: WARNA.bg,
  },
  attendanceMissingText: {
    color: WARNA.textMuted,
  },
  summaryBreakdown: {
    color: WARNA.surface,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 10,
  },
  timePill: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: WARNA.surface,
  },
  timeText: {
    color: WARNA.text,
    fontSize: 10,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  emptyState: {
    alignItems: "center",
    padding: 28,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 18,
    backgroundColor: WARNA.surface,
  },
  emptyIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 21,
    backgroundColor: WARNA.highlight,
    marginBottom: 10,
  },
  emptyIconText: {
    color: WARNA.text,
    fontSize: 20,
    fontWeight: "700",
  },
  emptyTitle: {
    color: WARNA.text,
    fontSize: 13,
    fontWeight: "800",
  },
  emptyDescription: {
    color: WARNA.textMuted,
    fontSize: 11,
    textAlign: "center",
    marginTop: 4,
  },
  bottomAction: {
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: WARNA.bg,
  },
  closedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 13,
    marginTop: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 14,
    backgroundColor: WARNA.surface,
  },
  closedCheck: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: WARNA.highlight,
  },
  closedCheckText: {
    color: WARNA.text,
    fontSize: 14,
    fontWeight: "800",
  },
  closedText: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "700",
  },
  button: {
    minHeight: 48,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 13,
  },
  buttonPrimary: {
    borderColor: WARNA.primary,
    backgroundColor: WARNA.primary,
  },
  buttonOutline: {
    borderColor: WARNA.border,
    backgroundColor: WARNA.bg,
  },
  buttonDanger: {
    borderColor: WARNA.primary,
    backgroundColor: WARNA.bg,
  },
  buttonText: {
    fontSize: 12,
    fontWeight: "800",
  },
  buttonTextLight: {
    color: WARNA.surface,
  },
  buttonTextDark: {
    color: WARNA.primary,
  },
  pressed: {
    opacity: 0.75,
  },
  modalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 22,
    backgroundColor: WARNA.scrim,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    padding: 20,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 22,
    backgroundColor: WARNA.surface,
  },
  modalIcon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "rgba(181, 24, 95, 0.1)",
    marginBottom: 13,
  },
  modalIconText: {
    color: WARNA.primary,
    fontSize: 18,
    fontWeight: "800",
  },
  modalTitle: {
    color: WARNA.text,
    fontSize: 18,
    fontWeight: "800",
  },
  modalDescription: {
    color: WARNA.textMuted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 19,
  },
  offlineBanner: {
    backgroundColor: WARNA.surface,
    borderWidth: 1,
    borderColor: WARNA.primary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  offlineText: { color: WARNA.primary, fontSize: 13, fontWeight: "600" },
});
