import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { globalStyles, WARNA as BASE_WARNA } from "../../styles/global";

import {
  eksporDataAsprak,
  eksporDataJadwal,
  eksporDataKelas,
  eksporDataPraktikan,
} from "../../services/aslab/exportCSVService";

import { ubahKeCSV } from "../../utils/csvExporter";

const WARNA = {
  ...BASE_WARNA,
  soft: "#F5F8F6",
};

type Props = {
  praktikumId: string;
  praktikumNama: string;
};

type JenisExport = "kelas" | "praktikan" | "asprak" | "jadwal";

type PilihanExport = {
  id: JenisExport;
  judul: string;
  deskripsi: string;
  kode: string;
  kolom: { key: string; label: string }[];
};

const PILIHAN_EXPORT: PilihanExport[] = [
  {
    id: "kelas",
    judul: "Data Kelas",
    deskripsi: "Daftar kelas, laboratorium, dan jumlah anggota.",
    kode: "01",
    kolom: [
      { key: "nama", label: "Nama Kelas" },
      { key: "labId", label: "Laboratorium" },
      { key: "jumlahAsprak", label: "Jumlah Asprak" },
      { key: "jumlahPraktikan", label: "Jumlah Praktikan" },
      { key: "status", label: "Status" },
    ],
  },
  {
    id: "praktikan",
    judul: "Data Praktikan",
    deskripsi: "Daftar praktikan beserta kelas dan status keanggotaan.",
    kode: "02",
    kolom: [
      { key: "nama", label: "Nama" },
      { key: "nim", label: "NIM" },
      { key: "kelas", label: "Kelas" },
      { key: "uid", label: "UID" },
      { key: "status", label: "Status" },
    ],
  },
  {
    id: "asprak",
    judul: "Data Asprak",
    deskripsi: "Daftar asisten praktikum berdasarkan kelas.",
    kode: "03",
    kolom: [
      { key: "nama", label: "Nama" },
      { key: "email", label: "Email" },
      { key: "nim", label: "NIM" },
      { key: "kelas", label: "Kelas" },
      { key: "uid", label: "UID" },
    ],
  },
  {
    id: "jadwal",
    judul: "Data Jadwal",
    deskripsi: "Daftar jadwal pertemuan seluruh kelas praktikum.",
    kode: "04",
    kolom: [
      { key: "kelas", label: "Kelas" },
      { key: "pertemuan", label: "Pertemuan" },
      { key: "tanggal", label: "Tanggal" },
      { key: "jamMulai", label: "Jam Mulai" },
      { key: "jamSelesai", label: "Jam Selesai" },
      { key: "lokasi", label: "Lokasi" },
      { key: "status", label: "Status" },
    ],
  },
];

function Tombol({
  label,
  variant = "primary",
  onPress,
  disabled = false,
}: {
  label: string;
  variant?: "primary" | "outline";
  onPress: () => void;
  disabled?: boolean;
}) {
  const buttonStyle =
    variant === "outline"
      ? globalStyles.buttonOutline
      : globalStyles.buttonPrimary;

  const textStyle =
    variant === "outline"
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
        disabled && styles.buttonDisabled,
        pressed && !disabled && globalStyles.buttonPressed,
      ]}
    >
      <Text style={[globalStyles.buttonText, textStyle]}>
        {label}
      </Text>
    </Pressable>
  );
}

function PilihanCard({
  item,
  selected,
  onPress,
}: {
  item: PilihanExport;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.optionCard,
        selected && styles.optionCardActive,
        pressed && styles.optionPressed,
      ]}
    >
      <View
        style={[
          styles.optionNumber,
          selected && styles.optionNumberActive,
        ]}
      >
        <Text
          style={[
            styles.optionNumberText,
            selected && styles.optionNumberTextActive,
          ]}
        >
          {item.kode}
        </Text>
      </View>

      <View style={styles.optionContent}>
        <Text style={styles.optionTitle}>{item.judul}</Text>
        <Text style={styles.optionDescription}>
          {item.deskripsi}
        </Text>
      </View>

      <View
        style={[
          styles.radio,
          selected && styles.radioActive,
        ]}
      >
        {selected && <View style={styles.radioInner} />}
      </View>
    </Pressable>
  );
}

export default function ExportCSVScreen({
  praktikumId,
  praktikumNama,
}: Props) {
  const [jenis, setJenis] = useState<JenisExport>("kelas");
  const [loading, setLoading] = useState(false);

  async function handleExport() {
    try {
      setLoading(true);

      let data: Record<string, unknown>[] = [];

      switch (jenis) {
        case "kelas":
          data = await eksporDataKelas(praktikumId);
          break;

        case "praktikan":
          data = await eksporDataPraktikan(praktikumId);
          break;

        case "asprak":
          data = await eksporDataAsprak(praktikumId);
          break;

        case "jadwal":
          data = await eksporDataJadwal(praktikumId);
          break;
      }

      if (data.length === 0) {
        Alert.alert(
          "Data Tidak Tersedia",
          "Belum ada data yang dapat diekspor untuk kategori ini.",
        );
        return;
      }

      const pilihan = PILIHAN_EXPORT.find(
        (item) => item.id === jenis,
      );

      if (!pilihan) {
        throw new Error("Jenis ekspor tidak valid.");
      }

      const csv = ubahKeCSV(data, pilihan.kolom);

      const namaPraktikum = praktikumNama.replace(
        /[^a-zA-Z0-9_-]/g,
        "_",
      );

      const namaFile = `${jenis}_${namaPraktikum}_${Date.now()}.csv`;

      const direktori = FileSystem.cacheDirectory;

      if (!direktori) {
        throw new Error("Direktori penyimpanan tidak tersedia.");
      }

      const fileUri = direktori + namaFile;

      await FileSystem.writeAsStringAsync(fileUri, csv, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      const bisaSharing = await Sharing.isAvailableAsync();

      if (!bisaSharing) {
        Alert.alert(
          "Ekspor Berhasil",
          `File ${namaFile} berhasil dibuat, tetapi fitur berbagi tidak tersedia pada perangkat ini.`,
        );
        return;
      }

      await Sharing.shareAsync(fileUri, {
        mimeType: "text/csv",
        dialogTitle: "Ekspor Data CSV",
        UTI: "public.comma-separated-values-text",
      });
    } catch (error) {
      console.error("Gagal mengekspor CSV:", error);

      Alert.alert(
        "Ekspor Gagal",
        "Terjadi kesalahan saat mengambil atau membuat file CSV. Silakan coba kembali.",
      );
    } finally {
      setLoading(false);
    }
  }

  const pilihanAktif = PILIHAN_EXPORT.find(
    (item) => item.id === jenis,
  );

  const tombolKembali = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Kembali"
      onPress={() => router.back()}
      style={({ pressed }) => [
        styles.backButton,
        pressed && globalStyles.buttonPressed,
      ]}
    >
      <Text style={styles.backArrow}>‹</Text>
      <Text style={styles.backLabel}>Kembali</Text>
    </Pressable>
  );

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={styles.safeArea}
    >
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        {tombolKembali}

        <View style={styles.heading}>
          <Text style={styles.eyebrow}>MANAJEMEN DATA</Text>
          <Text style={styles.title}>Ekspor Data</Text>
          <Text style={styles.subtitle}>
            Pilih data praktikum yang ingin diunduh dalam format CSV.
          </Text>
        </View>

        <View style={styles.praktikumCard}>
          <Text style={styles.praktikumLabel}>PRAKTIKUM TERPILIH</Text>
          <Text style={styles.praktikumName}>
            {praktikumNama}
          </Text>
          <View style={styles.praktikumDivider} />
          <Text style={styles.praktikumHint}>
            Data yang diekspor hanya mencakup praktikum ini.
          </Text>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>
            Pilih Jenis Data
          </Text>
          <Text style={styles.sectionHint}>
            Pilih salah satu kategori.
          </Text>
        </View>

        <View style={styles.optionList}>
          {PILIHAN_EXPORT.map((item) => (
            <PilihanCard
              key={item.id}
              item={item}
              selected={jenis === item.id}
              onPress={() => setJenis(item.id)}
            />
          ))}
        </View>

        <View style={styles.infoCard}>
          <View style={styles.infoIcon}>
            <Text style={styles.infoIconText}>i</Text>
          </View>
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>
              Informasi Ekspor
            </Text>
            <Text style={styles.infoDescription}>
              Data akan diambil langsung dari Cloud Firestore,
              kemudian dikonversi menjadi file CSV yang dapat
              disimpan atau dibagikan.
            </Text>
          </View>
        </View>

        <View style={styles.exportSummary}>
          <Text style={styles.summaryLabel}>
            KATEGORI TERPILIH
          </Text>
          <Text style={styles.summaryValue}>
            {pilihanAktif?.judul ?? "-"}
          </Text>
          <Text style={styles.summaryHint}>
            Format file: .csv
          </Text>
        </View>

        <View style={styles.actions}>
          <Tombol
            label={loading ? "Memproses Ekspor..." : "Ekspor Data CSV"}
            onPress={handleExport}
            disabled={loading}
          />

          {loading && (
            <View style={styles.loadingContainer}>
              <ActivityIndicator
                size="small"
                color={WARNA.primary}
              />
              <Text style={styles.loadingText}>
                Mengambil dan menyiapkan data...
              </Text>
            </View>
          )}

          <Tombol
            label="Batal"
            variant="outline"
            onPress={() => router.back()}
            disabled={loading}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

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
    gap: 5,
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
    lineHeight: 21,
  },
  praktikumCard: {
    backgroundColor: WARNA.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 18,
    gap: 7,
  },
  praktikumLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.2,
    color: WARNA.textMuted,
  },
  praktikumName: {
    fontSize: 19,
    fontWeight: "700",
    color: WARNA.text,
  },
  praktikumDivider: {
    height: 1,
    backgroundColor: WARNA.border,
    marginVertical: 5,
  },
  praktikumHint: {
    fontSize: 12,
    color: WARNA.textMuted,
  },
  sectionHeading: {
    gap: 4,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: WARNA.text,
  },
  sectionHint: {
    fontSize: 13,
    color: WARNA.textMuted,
  },
  optionList: {
    gap: 10,
  },
  optionCard: {
    backgroundColor: WARNA.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  optionCardActive: {
    borderColor: WARNA.primary,
    backgroundColor: WARNA.soft,
  },
  optionPressed: {
    opacity: 0.8,
  },
  optionNumber: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: WARNA.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  optionNumberActive: {
    backgroundColor: WARNA.primary,
  },
  optionNumberText: {
    fontSize: 13,
    fontWeight: "700",
    color: WARNA.textMuted,
  },
  optionNumberTextActive: {
    color: WARNA.bg,
  },
  optionContent: {
    flex: 1,
    gap: 4,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: WARNA.text,
  },
  optionDescription: {
    fontSize: 12,
    lineHeight: 17,
    color: WARNA.textMuted,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: WARNA.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioActive: {
    borderColor: WARNA.primary,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: WARNA.primary,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: WARNA.soft,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 13,
    padding: 16,
  },
  infoIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: WARNA.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  infoIconText: {
    color: WARNA.bg,
    fontSize: 13,
    fontWeight: "700",
  },
  infoContent: {
    flex: 1,
    gap: 4,
  },
  infoTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: WARNA.text,
  },
  infoDescription: {
    fontSize: 12,
    lineHeight: 19,
    color: WARNA.textMuted,
  },
  exportSummary: {
    backgroundColor: WARNA.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 16,
    gap: 5,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    color: WARNA.textMuted,
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: "700",
    color: WARNA.text,
  },
  summaryHint: {
    fontSize: 12,
    color: WARNA.textMuted,
  },
  actions: {
    gap: 10,
    marginTop: 4,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  loadingContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  loadingText: {
    fontSize: 12,
    color: WARNA.textMuted,
  },
});
