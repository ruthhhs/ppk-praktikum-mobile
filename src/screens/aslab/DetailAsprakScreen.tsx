import { router } from "expo-router";
import { useContext, useEffect, useState } from "react";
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

import HeaderPages from "@/components/ui/HeaderPages";

import { colors, palette } from "@/constants/theme";
import { AuthContext } from "@/context/Auth.Context";
import type { KelasDoc } from "@/data/firestoreType";
import type { UserProfile } from "@/data/types";
import {
  ambilDetailAsprak,
  ambilPraktikumDanKelasKelolaanAslab,
  simpanPenugasanAsprak,
} from "@/services/aslab/asprakService";
import type { WithId } from "@/services/firebase/firestore";
import { WARNA as BASE_WARNA, globalStyles } from "@/styles/global";

const WARNA = {
  ...BASE_WARNA,
};

type Props = {
  asprakUid: string;
  asprakNama: string;
};

type DataKelasAsprak = WithId<KelasDoc> & {
  praktikumNama: string;
  partnerNama: string[];
};

export default function DetailAsprakScreen({ asprakUid, asprakNama }: Props) {
  const auth = useContext(AuthContext);
  const aslabUid = auth?.user?.uid;

  const [asprak, setAsprak] = useState<UserProfile | null>(null);
  const [daftarKelas, setDaftarKelas] = useState<DataKelasAsprak[]>([]);
  const [kelasTerpilih, setKelasTerpilih] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let aktif = true;

    async function muatData() {
      if (!aslabUid || !asprakUid) {
        setError("Informasi akun tidak lengkap.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const [detail, dataKelolaan] = await Promise.all([
          ambilDetailAsprak(asprakUid),
          ambilPraktikumDanKelasKelolaanAslab(aslabUid),
        ]);

        if (!aktif) return;

        const praktikumNamaById = new Map(
          dataKelolaan.praktikum.map((item) => [item.id, item.nama]),
        );
        const partnerUids = [
          ...new Set(
            dataKelolaan.kelas
              .flatMap((item) => item.asistenUids ?? [])
              .filter((uid) => uid !== asprakUid),
          ),
        ];
        const partnerProfiles = await Promise.all(
          partnerUids.map(
            async (uid) => [uid, await ambilDetailAsprak(uid)] as const,
          ),
        );

        if (!aktif) return;

        const partnerNamaByUid = new Map(
          partnerProfiles.map(([uid, profile]) => [
            uid,
            profile?.nama || "Nama tidak tersedia",
          ]),
        );
        const kelasDenganNama = dataKelolaan.kelas.map((item) => ({
          ...item,
          praktikumNama:
            praktikumNamaById.get(item.praktikumId) ??
            "Praktikum tidak ditemukan",
          partnerNama: (item.asistenUids ?? []).includes(asprakUid)
            ? (item.asistenUids ?? [])
                .filter((uid) => uid !== asprakUid)
                .map(
                  (uid) => partnerNamaByUid.get(uid) ?? "Nama tidak tersedia",
                )
            : [],
        }));

        setAsprak(detail);
        setDaftarKelas(kelasDenganNama);

        setKelasTerpilih(
          dataKelolaan.kelas
            .filter((item) => (item.asistenUids ?? []).includes(asprakUid))
            .map((item) => item.id),
        );
      } catch (err) {
        console.error("[ERROR DETAIL ASPRAK]", err);
        if (aktif) setError("Gagal mengambil detail Asprak.");
      } finally {
        if (aktif) setLoading(false);
      }
    }

    muatData();

    return () => {
      aktif = false;
    };
  }, [aslabUid, asprakUid]);

  function toggleKelas(kelasId: string) {
    setKelasTerpilih((sebelumnya) =>
      sebelumnya.includes(kelasId)
        ? sebelumnya.filter((id) => id !== kelasId)
        : [...sebelumnya, kelasId],
    );
  }

  function kembaliKeDaftarAsprak() {
    router.navigate("/aslab/asprak");
  }

  async function handleSimpan() {
    if (!aslabUid) {
      Alert.alert("Gagal", "Akun Aslab tidak ditemukan.");
      return;
    }

    try {
      setSaving(true);

      await simpanPenugasanAsprak(aslabUid, asprakUid, kelasTerpilih);

      Alert.alert("Berhasil", "Penugasan Asprak berhasil diperbarui.");
      kembaliKeDaftarAsprak();
    } catch (err) {
      console.error("[ERROR SIMPAN PENUGASAN]", err);
      Alert.alert(
        "Gagal",
        err instanceof Error ? err.message : "Penugasan Asprak gagal disimpan.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
        <View style={styles.loadingScreen}>
          <HeaderPages
            title="Detail Asprak"
            onBackPress={kembaliKeDaftarAsprak}
          />
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={WARNA.primary} />
            <Text style={styles.loadingText}>Memuat detail Asprak...</Text>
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
        <HeaderPages
          title="Detail Asprak"
          onBackPress={kembaliKeDaftarAsprak}
        />

        <Text style={styles.sectionTitle}>Identitas Asisten</Text>
        <View style={styles.profileCard}>
          <View style={styles.profileInfo}>
            <View style={styles.profileRow}>
              <Text style={styles.profileLabel}>NAMA</Text>
              <Text style={styles.profileValue}>
                {asprak?.nama || asprakNama || "Nama tidak tersedia"}
              </Text>
            </View>
            <View style={styles.profileRow}>
              <Text style={styles.profileLabel}>NIM</Text>
              <Text style={styles.profileValue}>{asprak?.nim || "-"}</Text>
            </View>
            <View style={styles.profileRow}>
              <Text style={styles.profileLabel}>EMAIL</Text>
              <Text style={styles.profileValue}>{asprak?.email || "-"}</Text>
            </View>
          </View>
        </View>

        {!!error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Penugasan Kelas</Text>
            <Text style={styles.sectionCount}>
              {kelasTerpilih.length} dipilih
            </Text>
          </View>

          {daftarKelas.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                Belum ada kelas dalam praktikum yang kamu kelola.
              </Text>
            </View>
          ) : (
            daftarKelas.map((kelas) => {
              const terpilih = kelasTerpilih.includes(kelas.id);

              return (
                <Pressable
                  key={kelas.id}
                  onPress={() => toggleKelas(kelas.id)}
                  style={({ pressed }) => [
                    styles.classCard,
                    terpilih && styles.classCardSelected,
                    pressed && globalStyles.buttonPressed,
                  ]}
                >
                  <View
                    style={[
                      styles.checkbox,
                      terpilih && styles.checkboxSelected,
                    ]}
                  >
                    {terpilih && <Text style={styles.checkmark}>✓</Text>}
                  </View>

                  <View style={styles.classInfo}>
                    <Text style={styles.className}>
                      {kelas.praktikumNama} - {kelas.nama}
                    </Text>
                    <Text style={styles.classDetail}>
                      Partner:{" "}
                      {kelas.partnerNama.length > 0
                        ? kelas.partnerNama.join(", ")
                        : "-"}
                    </Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>

        <Pressable
          disabled={saving || !!error}
          onPress={handleSimpan}
          style={({ pressed }) => [
            styles.saveButton,
            (saving || !!error) && styles.disabledButton,
            pressed && !saving && globalStyles.buttonPressed,
          ]}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveButtonText}>Simpan Penugasan</Text>
          )}
        </Pressable>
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
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
    gap: 22,
  },
  loadingScreen: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 22,
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    backgroundColor: colors.soft,
    marginTop: -10,
  },
  profileInfo: {
    flex: 1,
    gap: 12,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  profileLabel: {
    width: 68,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    color: colors.textMuted,
  },
  profileValue: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
    textAlign: "right",
  },
  section: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: WARNA.text,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: "700",
    color: WARNA.primary,
  },
  classCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WARNA.border,
    backgroundColor: WARNA.bg,
  },
  classCardSelected: {
    borderColor: WARNA.primary,
    backgroundColor: "rgba(181, 24, 95, 0.04)",
  },
  checkbox: {
    width: 23,
    height: 23,
    borderWidth: 1.5,
    borderColor: WARNA.border,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxSelected: {
    backgroundColor: WARNA.primary,
    borderColor: WARNA.primary,
  },
  checkmark: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  classInfo: {
    flex: 1,
    gap: 4,
  },
  className: {
    fontSize: 14,
    fontWeight: "700",
    color: WARNA.text,
  },
  classDetail: {
    fontSize: 11,
    color: WARNA.textMuted,
  },
  emptyContainer: {
    padding: 24,
    borderRadius: 14,
    backgroundColor: colors.soft,
  },
  emptyText: {
    fontSize: 13,
    textAlign: "center",
    color: WARNA.textMuted,
  },
  saveButton: {
    backgroundColor: WARNA.primary,
    paddingVertical: 16,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  disabledButton: {
    opacity: 0.5,
  },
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
});
