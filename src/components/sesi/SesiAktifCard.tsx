import { colors } from "@/constants/theme";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatRentang } from "./format";
import StatusBadgeSesi from "./StatusBadgeSesi";
import type { DataSesi } from "./types";

// Kartu sesi yang sedang dibuka. Tampil menonjol di bagian atas Beranda (PRD bagian 4).
// Aksi tiap peran masuk lewat `aksi`: Asprak (Tutup sesi / Lihat detail),
// Praktikan (Presensi dan Ajukan Izin).

export interface SesiAktifCardProps {
  sesi: DataSesi;
  namaPraktikum: string;
  onPress?: () => void;
  /** Statistik tambahan di baris ringkasan, misalnya { label: 'Hadir', nilai: '12/30' }. */
  statTambahan?: { label: string; nilai: string };
  namaAsisten?: string[];
  /** Slot aksi di bawah kartu (tombol). */
  aksi?: ReactNode;
}

export default function SesiAktifCard({
  sesi,
  namaPraktikum,
  onPress,
  statTambahan,
  namaAsisten,
  aksi,
}: SesiAktifCardProps) {
  const isi = (
    <>
      <View style={styles.atas}>
        <View style={styles.judulBlok}>
          <Text style={styles.judul}>{namaPraktikum}</Text>
          <Text style={styles.meta}>
            Pertemuan {sesi.pertemuanKe} · Kelas {sesi.kelas}
          </Text>
        </View>
        <StatusBadgeSesi status="dibuka" />
      </View>

      <View style={styles.garis} />

      <View style={styles.detail}>
        <BarisInfo label="TANGGAL" nilai={formatTanggalPanjang(sesi.tanggal)} />
        <BarisInfo
          label="WAKTU"
          nilai={formatRentang(sesi.jamMulai, sesi.jamSelesai)}
        />
        <BarisInfo label="LOKASI" nilai={sesi.lab} />
        {namaAsisten ? (
          <BarisInfo
            label="ASISTEN"
            nilai={namaAsisten.length ? namaAsisten.join(" & ") : "-"}
          />
        ) : null}
      </View>

      {statTambahan ? (
        <View style={styles.statTambahan}>
          <Text style={styles.statLabel}>{statTambahan.label}</Text>
          <Text style={styles.statNilai}>{statTambahan.nilai}</Text>
        </View>
      ) : null}

      {aksi ? <View style={styles.aksi}>{aksi}</View> : null}
    </>
  );

  if (!onPress) return <View style={styles.kartu}>{isi}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Buka sesi ${namaPraktikum}, pertemuan ${sesi.pertemuanKe}, dibuka`}
      onPress={onPress}
      style={({ pressed }) => [styles.kartu, pressed && styles.ditekan]}
    >
      {isi}
    </Pressable>
  );
}

function formatTanggalPanjang(tanggal: string) {
  if (!tanggal || !tanggal.includes("-")) return tanggal || "-";
  const [tahun, bulan, hari] = tanggal.split("-").map(Number);
  return new Date(tahun, bulan - 1, hari).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function BarisInfo({ label, nilai }: { label: string; nilai: string }) {
  return (
    <View style={styles.barisInfo}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.nilaiInfo}>{nilai}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  kartu: {
    backgroundColor: colors.text,
    borderRadius: 20,
    padding: 18,
  },
  ditekan: { opacity: 0.9 },
  atas: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  judulBlok: { flex: 1 },
  judul: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  meta: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.8)",
    marginTop: 3,
  },
  garis: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.2)",
    marginVertical: 12,
  },
  detail: { gap: 10 },
  barisInfo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  label: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.6,
    color: "rgba(255, 255, 255, 0.7)",
  },
  nilaiInfo: {
    flex: 1,
    textAlign: "right",
    fontSize: 12,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  statTambahan: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.2)",
  },
  statNilai: { fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
  statLabel: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.7)",
  },
  aksi: { marginTop: 6 },
});
