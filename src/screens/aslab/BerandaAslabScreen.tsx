import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../hooks/useAuth";
import { HeaderBeranda } from '@/components/beranda/HeaderBeranda';
import { firestoreRefs, listenCollection } from '@/services/firebase/firestore';

import { colors } from "../../constants/theme";
import { firestoreRefs, listenCollection } from "../../services/firebase/firestore";
import { globalStyles } from "../../styles/global";

import {
  pantauDashboardAslab,
  type DashboardAslabData,
  type JadwalDashboard,
  type PeriodeDashboard,
} from "../../services/aslab/dashboardService";

const WARNA = {
  ...colors,
  soft: "#F5F8F6",
};

// =====================================
// TYPE
// =====================================

type FilterPeriode = {
  label: string;
  value: PeriodeDashboard;
};

type StatusAktivitas = "berlangsung" | "selesai" | "mendatang";

// =====================================
// DATA AWAL
// =====================================

const DATA_AWAL: DashboardAslabData = {
  jumlahPraktikum: 0,
  jumlahKelas: 0,
  jumlahAsprak: 0,
  jumlahPraktikan: 0,
  jadwalBerlangsung: [],
  jadwalMendatang: [],
  riwayatAktivitas: [],
  sesiAktif: [],
  riwayatPembayaran: [],
};

const FILTER_PERIODE: FilterPeriode[] = [
  { label: "Hari", value: "hari" },
  { label: "Minggu", value: "minggu" },
  { label: "Bulan", value: "bulan" },
];

// =====================================
// HELPER
// =====================================

function formatTanggal(tanggal?: string) {
  if (!tanggal || !tanggal.includes("-")) return tanggal || "-";

  const [tahun, bulan, hari] = tanggal.split("-").map(Number);
  const date = new Date(tahun, bulan - 1, hari);

  if (Number.isNaN(date.getTime())) return tanggal;

  return date
    .toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    .replace(".", "");
}

function formatRupiah(nominal: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(nominal);
}

function formatWaktu(date: Date | null) {
  if (!date) return "-";

  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

// =====================================
// COMPONENT TOMBOL
// =====================================

function Tombol({
  label,
  variant = "primary",
  onPress,
}: {
  label: string;
  variant?: "primary" | "outline" | "danger";
  onPress: () => void;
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
      onPress={onPress}
      style={({ pressed }) => [
        globalStyles.button,
        buttonStyle,
        pressed && globalStyles.buttonPressed,
      ]}
    >
      <Text style={[globalStyles.buttonText, textStyle]}>{label}</Text>
    </Pressable>
  );
}

// =====================================
// COMPONENT STATUS BADGE
// =====================================

function StatusBadge({ status }: { status: StatusAktivitas }) {
  const label = {
    berlangsung: "Berlangsung",
    selesai: "Selesai",
    mendatang: "Mendatang",
  }[status];

  const badgeStyle =
    status === "berlangsung"
      ? styles.badgeBerlangsung
      : status === "selesai"
        ? styles.badgeSelesai
        : styles.badgeMendatang;

  return (
    <View style={[styles.badge, badgeStyle]}>
      {status === "berlangsung" && <View style={styles.badgeDot} />}

      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

// =====================================
// COMPONENT HEADER SECTION
// =====================================

function HeaderSection({ judul, jumlah }: { judul: string; jumlah?: number }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{judul}</Text>

      {jumlah !== undefined && (
        <Text style={styles.sectionCount}>{jumlah} data</Text>
      )}
    </View>
  );
}

// =====================================
// COMPONENT RINGKASAN
// =====================================

function KartuRingkasan({
  judul,
  jumlah,
  keterangan,
}: {
  judul: string;
  jumlah: number;
  keterangan: string;
}) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel}>{judul}</Text>

      <Text style={styles.summaryNumber}>{jumlah}</Text>

      <Text style={styles.summaryDescription}>{keterangan}</Text>
    </View>
  );
}

// =====================================
// COMPONENT JADWAL
// =====================================

function KartuJadwal({
  item,
  status,
}: {
  item: JadwalDashboard;
  status: StatusAktivitas;
}) {
  return (
    <View style={styles.activityCard}>
      <View style={styles.activityTop}>
        <View style={styles.activityHeading}>
          <Text style={styles.activityKicker}>PRAKTIKUM</Text>

          <Text style={styles.activityTitle}>{item.praktikumNama}</Text>

          <Text style={styles.activitySubtitle}>Kelas {item.kelasNama}</Text>
        </View>

        <StatusBadge status={status} />
      </View>

      <View style={styles.divider} />

      <InfoBaris label="TANGGAL" nilai={formatTanggal(item.tanggal)} />

      <InfoBaris label="WAKTU" nilai={`${item.jamMulai}–${item.jamSelesai}`} />

      <InfoBaris label="LOKASI" nilai={item.lokasi || "-"} />

      <View style={styles.meetingTag}>
        <Text style={styles.meetingTagText}>Pertemuan {item.pertemuanKe}</Text>
      </View>
    </View>
  );
}

// =====================================
// COMPONENT INFO BARIS
// =====================================

function InfoBaris({ label, nilai }: { label: string; nilai: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>

      <Text style={styles.infoValue}>{nilai}</Text>
    </View>
  );
}

// =====================================
// COMPONENT SESI AKTIF
// =====================================

function KartuSesiAktif({
  kelasNama,
  lokasi,
  pertemuanKe,
}: {
  kelasNama: string;
  lokasi: string;
  pertemuanKe: number;
}) {
  return (
    <View style={styles.sessionCard}>
      <View style={styles.sessionTop}>
        <View style={styles.sessionIcon}>
          <Text style={styles.sessionIconText}>●</Text>
        </View>

        <View style={styles.sessionInfo}>
          <Text style={styles.sessionTitle}>{kelasNama}</Text>

          <Text style={styles.sessionSubtitle}>
            Pertemuan {pertemuanKe || "-"}
          </Text>
        </View>

        <View style={styles.liveBadge}>
          <View style={styles.badgeDot} />
          <Text style={styles.liveBadgeText}>AKTIF</Text>
        </View>
      </View>

      <View style={styles.divider} />

      <InfoBaris label="LOKASI" nilai={lokasi || "-"} />
    </View>
  );
}

// =====================================
// COMPONENT EMPTY STATE
// =====================================

function EmptyState({ pesan }: { pesan: string }) {
  return (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>◇</Text>

      <Text style={styles.emptyText}>{pesan}</Text>
    </View>
  );
}

// =====================================
// COMPONENT PEMBAYARAN
// =====================================

function KartuPembayaran({
  item,
}: {
  item: DashboardAslabData["riwayatPembayaran"][number];
}) {
  return (
    <View style={styles.paymentCard}>
      <View style={styles.paymentTop}>
        <View style={styles.paymentIcon}>
          <Text style={styles.paymentIconText}>Rp</Text>
        </View>

        <View style={styles.paymentInfo}>
          <Text style={styles.paymentTitle}>{item.praktikumNama}</Text>

          <Text style={styles.paymentDate}>{formatWaktu(item.paidAt)}</Text>
        </View>

        <View style={styles.paidBadge}>
          <Text style={styles.paidBadgeText}>Lunas</Text>
        </View>
      </View>

      <Text style={styles.paymentAmount}>{formatRupiah(item.nominal)}</Text>
    </View>
  );
}

// =====================================
// MAIN SCREEN
// =====================================

export default function BerandaAslabScreen() {
  const { user, profile } = useAuth();
  const [statusNotif, setStatusNotif] = useState({ uid: '', jumlah: 0 });
  const jumlahNotifBelumDibaca =
    statusNotif.uid === profile?.uid ? statusNotif.jumlah : 0;
  // =====================================
  // STATE UTAMA
  // =====================================

  const [periode, setPeriode] = useState<PeriodeDashboard>("hari");

  const [dashboard, setDashboard] = useState<DashboardAslabData>(DATA_AWAL);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusNotifikasi, setStatusNotifikasi] = useState({
    uid: "",
    jumlah: 0,
    galat: "",
  });
  const jumlahBelumDibaca =
    statusNotifikasi.uid === user?.uid ? statusNotifikasi.jumlah : 0;
  const galatNotifikasi =
    statusNotifikasi.uid === user?.uid ? statusNotifikasi.galat : "";

  useEffect(() => {
    if (!profile?.uid) return undefined;

    return listenCollection(
      firestoreRefs.notifikasi(profile.uid),
      (items) =>
        setStatusNotif({
          uid: profile.uid,
          jumlah: items.filter((item) => !item.dibaca).length,
        }),
      () => setStatusNotif({ uid: profile.uid, jumlah: 0 }),
    );
  }, [profile?.uid]);

  // =====================================
  // LOAD DATA DASHBOARD
  // =====================================

  useEffect(() => {
    let masihAktif = true;

    if (!user?.uid) return;

    const unsubscribe = pantauDashboardAslab(
      user.uid,
      periode,
      (data) => {
        if (!masihAktif) return;

        setDashboard(data);
        setLoading(false);
      },
      (err) => {
        console.error("[ERROR DASHBOARD ASLAB]", err);

        if (!masihAktif) return;

        setError("Gagal mengambil data dashboard.");
        setLoading(false);
      },
    );

    return () => {
      masihAktif = false;
      unsubscribe();
    };
  }, [periode, user?.uid]);

  useEffect(() => {
    if (!user?.uid) return undefined;

    return listenCollection(
      firestoreRefs.notifikasi(user.uid),
      (notifikasi) => {
        setStatusNotifikasi({
          uid: user.uid,
          jumlah: notifikasi.filter((item) => !item.dibaca).length,
          galat: "",
        });
      },
      (listenerError) => {
        setStatusNotifikasi({
          uid: user.uid,
          jumlah: 0,
          galat: `Badge notifikasi gagal dimuat (${listenerError.message}).`,
        });
      },
    );
  }, [user?.uid]);

  // =====================================
  // FILTER PERIODE
  // =====================================

  function handleGantiPeriode(value: PeriodeDashboard) {
    if (value === periode) return;
    setLoading(true);
    setError("");
    setPeriode(value);
  }

  // =====================================
  // NAVIGASI
  // =====================================

  function bukaPetaLaboratorium() {
    router.push("/aslab/peta" as Href);
  }

  // =====================================
  // RENDER LOADING
  // =====================================

  if (loading) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={WARNA.primary} />

          <Text style={styles.loadingText}>Memuat dashboard Aslab...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // =====================================
  // RENDER
  // =====================================

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <HeaderBeranda
          nama={profile?.nama ?? user?.displayName ?? 'Aslab'}
          role="aslab"
          jumlahBelumDibaca={jumlahNotifBelumDibaca}
          onPressNotifikasi={() => router.push('/aslab/notifikasi' as Href)}
        />

        {/* ERROR */}

        {!!error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {/* RINGKASAN */}

        <View style={styles.section}>
          <HeaderSection judul="Ringkasan" />

          <View style={styles.summaryGrid}>
            <KartuRingkasan
              judul="Praktikum"
              jumlah={dashboard.jumlahPraktikum}
              keterangan="Praktikum aktif"
            />

            <KartuRingkasan
              judul="Kelas"
              jumlah={dashboard.jumlahKelas}
              keterangan="Kelas aktif"
            />

            <KartuRingkasan
              judul="Asprak"
              jumlah={dashboard.jumlahAsprak}
              keterangan="Asprak terdaftar"
            />

            <KartuRingkasan
              judul="Praktikan"
              jumlah={dashboard.jumlahPraktikan}
              keterangan="Praktikan terdaftar"
            />
          </View>
        </View>

        {/* SESI AKTIF */}

        <View style={styles.section}>
          <HeaderSection
            judul="Sesi Praktikum Aktif"
            jumlah={dashboard.sesiAktif.length}
          />

          {dashboard.sesiAktif.length === 0 ? (
            <EmptyState pesan="Tidak ada sesi praktikum yang sedang dibuka." />
          ) : (
            dashboard.sesiAktif.map((item) => (
              <KartuSesiAktif
                key={item.id}
                kelasNama={item.kelasNama}
                lokasi={item.lokasi}
                pertemuanKe={item.pertemuanKe}
              />
            ))
          )}

          <View style={styles.mapButtonContainer}>
            <Tombol
              label="Lihat Peta Laboratorium"
              variant="outline"
              onPress={bukaPetaLaboratorium}
            />
          </View>
        </View>

        {/* AKTIVITAS LABORATORIUM */}

        <View style={styles.section}>
          <HeaderSection judul="Aktivitas Laboratorium" />

          {/* FILTER PERIODE */}

          <View style={styles.filterContainer}>
            {FILTER_PERIODE.map((item) => {
              const aktif = periode === item.value;

              return (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  onPress={() => handleGantiPeriode(item.value)}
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
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* SEDANG BERLANGSUNG */}

          <View style={styles.activitySection}>
            <HeaderSection
              judul="Sedang Berlangsung"
              jumlah={dashboard.jadwalBerlangsung.length}
            />

            {dashboard.jadwalBerlangsung.length === 0 ? (
              <EmptyState pesan="Tidak ada aktivitas yang sedang berlangsung." />
            ) : (
              dashboard.jadwalBerlangsung.map((item) => (
                <KartuJadwal key={item.id} item={item} status="berlangsung" />
              ))
            )}
          </View>

          {/* JADWAL MENDATANG */}

          <View style={styles.activitySection}>
            <HeaderSection
              judul="Jadwal Mendatang"
              jumlah={dashboard.jadwalMendatang.length}
            />

            {dashboard.jadwalMendatang.length === 0 ? (
              <EmptyState pesan="Belum ada jadwal mendatang pada periode ini." />
            ) : (
              dashboard.jadwalMendatang.map((item) => (
                <KartuJadwal key={item.id} item={item} status="mendatang" />
              ))
            )}
          </View>

          {/* RIWAYAT AKTIVITAS */}

          <View style={styles.activitySection}>
            <HeaderSection
              judul="Riwayat Aktivitas"
              jumlah={dashboard.riwayatAktivitas.length}
            />

            {dashboard.riwayatAktivitas.length === 0 ? (
              <EmptyState pesan="Belum ada riwayat aktivitas pada periode ini." />
            ) : (
              dashboard.riwayatAktivitas.map((item) => (
                <KartuJadwal key={item.id} item={item} status="selesai" />
              ))
            )}
          </View>
        </View>

        {/* RIWAYAT PEMBAYARAN */}

        <View style={styles.section}>
          <HeaderSection
            judul="Riwayat Pembayaran Denda"
            jumlah={dashboard.riwayatPembayaran.length}
          />

          {dashboard.riwayatPembayaran.length === 0 ? (
            <EmptyState pesan="Belum ada pembayaran denda yang lunas." />
          ) : (
            dashboard.riwayatPembayaran.map((item) => (
              <KartuPembayaran key={item.id} item={item} />
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// =====================================
// STYLES
// =====================================

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: WARNA.bg,
  },

  page: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 24,
  },

  // LOADING

  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: WARNA.textMuted,
  },

  // SECTION

  section: {
    gap: 14,
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: WARNA.text,
  },

  sectionCount: {
    fontSize: 12,
    color: WARNA.textMuted,
  },

  activitySection: {
    gap: 12,
    marginTop: 10,
  },

  // SUMMARY

  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },

  summaryCard: {
    width: "47%",
    flexGrow: 1,
    backgroundColor: WARNA.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 16,
    gap: 6,
  },

  summaryLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: WARNA.textMuted,
  },

  summaryNumber: {
    fontSize: 30,
    fontWeight: "800",
    color: WARNA.primary,
  },

  summaryDescription: {
    fontSize: 11,
    color: WARNA.textMuted,
  },

  // FILTER

  filterContainer: {
    flexDirection: "row",
    padding: 5,
    borderRadius: 14,
    backgroundColor: WARNA.soft,
    gap: 5,
  },

  filterButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 11,
    borderRadius: 10,
  },

  filterButtonActive: {
    backgroundColor: WARNA.primary,
  },

  filterText: {
    fontSize: 12,
    fontWeight: "600",
    color: WARNA.textMuted,
  },

  filterTextActive: {
    color: WARNA.surface,
    fontWeight: "800",
  },

  // ACTIVITY

  activityCard: {
    backgroundColor: WARNA.bg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 18,
    gap: 10,
  },

  activityTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },

  activityHeading: {
    flex: 1,
    gap: 4,
  },

  activityKicker: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    color: WARNA.textMuted,
  },

  activityTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: WARNA.text,
  },

  activitySubtitle: {
    fontSize: 13,
    color: WARNA.textMuted,
  },

  divider: {
    height: 1,
    backgroundColor: WARNA.border,
    marginVertical: 5,
  },

  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },

  infoLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    color: WARNA.textMuted,
  },

  infoValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 12,
    fontWeight: "600",
    color: WARNA.text,
  },

  meetingTag: {
    alignSelf: "flex-start",
    backgroundColor: WARNA.soft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 4,
  },

  meetingTagText: {
    fontSize: 11,
    fontWeight: "700",
    color: WARNA.text,
  },

  // BADGE

  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },

  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: WARNA.primary,
  },

  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: WARNA.text,
  },

  badgeBerlangsung: {
    backgroundColor: "rgba(208, 232, 110, 0.45)",
  },

  badgeSelesai: {
    backgroundColor: WARNA.soft,
  },

  badgeMendatang: {
    backgroundColor: "rgba(53, 193, 194, 0.16)",
  },

  // SESSION

  sessionCard: {
    backgroundColor: WARNA.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 18,
    gap: 12,
  },

  sessionTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  sessionIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: WARNA.bg,
    alignItems: "center",
    justifyContent: "center",
  },

  sessionIconText: {
    fontSize: 12,
    color: WARNA.primary,
  },

  sessionInfo: {
    flex: 1,
    gap: 4,
  },

  sessionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: WARNA.text,
  },

  sessionSubtitle: {
    fontSize: 12,
    color: WARNA.textMuted,
  },

  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(208, 232, 110, 0.45)",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },

  liveBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: WARNA.text,
  },

  mapButtonContainer: {
    marginTop: 2,
  },

  // PAYMENT

  paymentCard: {
    backgroundColor: WARNA.bg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 16,
    gap: 12,
  },

  paymentTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  paymentIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: WARNA.surface,
    alignItems: "center",
    justifyContent: "center",
  },

  paymentIconText: {
    fontSize: 12,
    fontWeight: "800",
    color: WARNA.primary,
  },

  paymentInfo: {
    flex: 1,
    gap: 4,
  },

  paymentTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: WARNA.text,
  },

  paymentDate: {
    fontSize: 11,
    color: WARNA.textMuted,
  },

  paidBadge: {
    backgroundColor: WARNA.highlight,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },

  paidBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: WARNA.text,
  },

  paymentAmount: {
    fontSize: 18,
    fontWeight: "800",
    color: WARNA.primary,
  },

  // EMPTY STATE

  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WARNA.soft,
    borderRadius: 14,
    paddingVertical: 28,
    paddingHorizontal: 20,
    gap: 8,
  },

  emptyIcon: {
    fontSize: 26,
    color: WARNA.accent,
  },

  emptyText: {
    fontSize: 13,
    color: WARNA.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },

  // ERROR

  errorCard: {
    backgroundColor: "rgba(181, 24, 95, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(181, 24, 95, 0.2)",
    borderRadius: 12,
    padding: 14,
  },

  errorText: {
    fontSize: 12,
    color: WARNA.primary,
    fontWeight: "600",
  },

  notificationError: {
    color: WARNA.primary,
    fontSize: 12,
    lineHeight: 18,
  },
});
