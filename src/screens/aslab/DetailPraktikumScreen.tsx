import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";

import {
  ActivityIndicator,
  Alert,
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

import type { KelasDoc, WithId } from "../../data/firestoreType";
import type { LaboratoriumDoc } from "../../data/lokasi";
import type { UserProfile } from "../../data/types";

import { LABORATORIUM_TETAP } from "../../data/lokasi";

import {
  pantauDaftarAsprak,
  pantauKelasPraktikum,
  tambahKelas,
  ubahKelas,
  ubahStatusKelas,
} from "../../services/aslab/kelasService";
import {
  firestoreRefs,
  pantauLaboratorium,
  serverTimestamp,
  updateDocument,
} from "../../services/firebase/firestore";

import { WARNA as BASE_WARNA, globalStyles } from "../../styles/global";

type Props = {
  praktikumId: string;
  praktikumNama: string;
  praktikumDeskripsi?: string;
  praktikumAktif?: boolean;
  graceMenit?: number;
  dendaNominal?: number;
};

type FilterStatus = "semua" | "aktif" | "nonaktif";

const WARNA = {
  ...BASE_WARNA,
  soft: "#F5F8F6",
  success: "#25845B",
  successSoft: "#E8F5EE",
  danger: "#B5185F",
  dangerSoft: "#FCEEF3",
  disabled: "#AAB8B8",
};

export default function DetailPraktikumScreen({
  praktikumId,
  praktikumNama,
  praktikumDeskripsi,
  praktikumAktif: praktikumAktifAwal = true,
  graceMenit = 0,
  dendaNominal = 0,
}: Props) {
  const [namaPraktikum, setNamaPraktikum] = useState(praktikumNama);
  const [deskripsiPraktikum, setDeskripsiPraktikum] = useState(
    praktikumDeskripsi || "",
  );
  const [praktikumAktif, setPraktikumAktif] = useState(praktikumAktifAwal);
  const [graceMenitPraktikum, setGraceMenitPraktikum] = useState(graceMenit);
  const [dendaPraktikum, setDendaPraktikum] = useState(dendaNominal);
  const [modalUbahPraktikumVisible, setModalUbahPraktikumVisible] =
    useState(false);
  const [sedangMenyimpanPraktikum, setSedangMenyimpanPraktikum] =
    useState(false);
  const [errorUbahPraktikum, setErrorUbahPraktikum] = useState("");
  const [namaPraktikumDraft, setNamaPraktikumDraft] = useState(praktikumNama);
  const [deskripsiPraktikumDraft, setDeskripsiPraktikumDraft] = useState(
    praktikumDeskripsi || "",
  );
  const [graceMenitDraft, setGraceMenitDraft] = useState(String(graceMenit));
  const [dendaDraft, setDendaDraft] = useState(String(dendaNominal));
  const [statusMenunggu, setStatusMenunggu] = useState<
    "aktifkan" | "nonaktifkan" | null
  >(null);
  const [sedangMemprosesStatus, setSedangMemprosesStatus] = useState(false);
  const [errorStatusPraktikum, setErrorStatusPraktikum] = useState("");

  // =========================
  // STATE DATA
  // =========================

  const [kelasList, setKelasList] = useState<WithId<KelasDoc>[]>([]);
  const [daftarAsprak, setDaftarAsprak] = useState<WithId<UserProfile>[]>([]);
  const [daftarLaboratorium, setDaftarLaboratorium] = useState<
    WithId<LaboratoriumDoc>[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // =========================
  // STATE FILTER
  // =========================

  const [filterStatus, setFilterStatus] = useState<FilterStatus>("semua");

  const [kataKunci, setKataKunci] = useState("");

  // =========================
  // STATE MODAL FORM
  // =========================

  const [modalVisible, setModalVisible] = useState(false);
  const [sedangMenyimpan, setSedangMenyimpan] = useState(false);

  const [kelasTerpilih, setKelasTerpilih] = useState<WithId<KelasDoc> | null>(
    null,
  );

  const [namaKelas, setNamaKelas] = useState("");
  const [labId, setLabId] = useState("");
  const [asistenUids, setAsistenUids] = useState<string[]>([]);
  const [pencarianAsprak, setPencarianAsprak] = useState("");

  // =========================
  // FIRESTORE LISTENER
  // =========================

  useEffect(() => {
    if (!praktikumId) {
      setError("ID praktikum tidak ditemukan.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    const unsubscribeKelas = pantauKelasPraktikum(
      praktikumId,
      (data) => {
        setKelasList(data);
        setLoading(false);
      },
      (err) => {
        console.error("[ERROR KELAS]", err);
        setError(err.message || "Gagal mengambil data kelas.");
        setLoading(false);
      },
    );

    const unsubscribeAsprak = pantauDaftarAsprak(
      (data) => {
        setDaftarAsprak(data);
      },
      (err) => {
        console.error("[ERROR ASPRAK]", err);
        setError(err.message || "Gagal mengambil data Asprak.");
      },
    );

    const unsubscribeLaboratorium = pantauLaboratorium(
      setDaftarLaboratorium,
      (err) => {
        console.error("[ERROR LABORATORIUM]", err);
        setError(err.message || "Gagal mengambil data laboratorium.");
      },
    );

    return () => {
      unsubscribeKelas();
      unsubscribeAsprak();
      unsubscribeLaboratorium();
    };
  }, [praktikumId]);

  // =========================
  // FILTER DATA KELAS
  // =========================

  const kelasTersaring = useMemo(() => {
    return kelasList.filter((kelas) => {
      const cocokStatus =
        filterStatus === "semua" ||
        (filterStatus === "aktif" && kelas.aktif) ||
        (filterStatus === "nonaktif" && !kelas.aktif);

      const cocokNama = kelas.nama
        .toLowerCase()
        .includes(kataKunci.toLowerCase());

      return cocokStatus && cocokNama;
    });
  }, [kelasList, filterStatus, kataKunci]);

  const jumlahAktif = kelasList.filter((kelas) => kelas.aktif).length;

  const jumlahNonaktif = kelasList.filter((kelas) => !kelas.aktif).length;

  const laboratoriumTersedia = useMemo(() => {
    const pilihan = new Map<
      string,
      { id: string; nama: string; deskripsi?: string }
    >(
      LABORATORIUM_TETAP.map((lab) => [
        lab.id,
        { id: lab.id, nama: lab.nama, deskripsi: lab.deskripsi },
      ]),
    );

    daftarLaboratorium
      .filter(
        (lab) =>
          lab.aktif && (!lab.praktikumId || lab.praktikumId === praktikumId),
      )
      .forEach((lab) => pilihan.set(lab.id, lab));

    return Array.from(pilihan.values());
  }, [daftarLaboratorium, praktikumId]);

  const asprakTersaring = useMemo(() => {
    const keyword = pencarianAsprak.trim().toLowerCase();
    if (!keyword) return daftarAsprak;

    return daftarAsprak.filter(
      (asprak) =>
        asprak.nama.toLowerCase().includes(keyword) ||
        (asprak.email || "").toLowerCase().includes(keyword) ||
        (asprak.nim || "").toLowerCase().includes(keyword),
    );
  }, [daftarAsprak, pencarianAsprak]);

  // =========================
  // BUKA FORM TAMBAH
  // =========================

  function bukaFormTambah() {
    setKelasTerpilih(null);
    setNamaKelas("");
    setLabId("");
    setAsistenUids([]);
    setPencarianAsprak("");
    setModalVisible(true);
  }

  // =========================
  // BUKA FORM EDIT
  // =========================

  function bukaFormEdit(kelas: WithId<KelasDoc>) {
    setKelasTerpilih(kelas);
    setNamaKelas(kelas.nama);
    setLabId(kelas.labId || "");
    setAsistenUids(kelas.asistenUids || []);
    setPencarianAsprak("");
    setModalVisible(true);
  }

  // =========================
  // TUTUP FORM
  // =========================

  function tutupForm() {
    if (sedangMenyimpan) return;

    setModalVisible(false);
    setKelasTerpilih(null);
  }

  // =========================
  // PILIH / BATAL PILIH ASPRAK
  // =========================

  function toggleAsprak(uid: string) {
    setAsistenUids((sebelumnya) => {
      if (sebelumnya.includes(uid)) {
        return sebelumnya.filter((item) => item !== uid);
      }

      return [...sebelumnya, uid];
    });
  }

  // =========================
  // SIMPAN KELAS
  // =========================

  async function handleSimpanKelas() {
    if (!namaKelas.trim()) {
      Alert.alert("Validasi", "Nama kelas wajib diisi.");
      return;
    }

    if (!labId) {
      Alert.alert("Validasi", "Pilih laboratorium terlebih dahulu.");
      return;
    }

    if (asistenUids.length === 0) {
      Alert.alert("Validasi", "Pilih minimal satu Asprak.");
      return;
    }

    setSedangMenyimpan(true);

    try {
      if (kelasTerpilih) {
        await ubahKelas(kelasTerpilih.id, {
          nama: namaKelas.trim(),
          labId,
          asistenUids,
        });

        Alert.alert("Berhasil", "Data kelas berhasil diperbarui.");
      } else {
        await tambahKelas({
          praktikumId,
          nama: namaKelas.trim(),
          labId,
          asistenUids,
        });

        Alert.alert("Berhasil", "Kelas baru berhasil ditambahkan.");
      }

      setModalVisible(false);
      setKelasTerpilih(null);
    } catch (err) {
      console.error("[ERROR SIMPAN KELAS]", err);

      Alert.alert("Gagal", "Terjadi kesalahan saat menyimpan data kelas.");
    } finally {
      setSedangMenyimpan(false);
    }
  }

  // =========================
  // UBAH STATUS KELAS
  // =========================

  function handleUbahStatus(kelas: WithId<KelasDoc>) {
    const statusBaru = !kelas.aktif;

    Alert.alert(
      statusBaru ? "Aktifkan Kelas" : "Nonaktifkan Kelas",
      statusBaru
        ? `Aktifkan kembali kelas ${kelas.nama}?`
        : `Nonaktifkan kelas ${kelas.nama}?`,
      [
        {
          text: "Batal",
          style: "cancel",
        },
        {
          text: "Ya",
          onPress: async () => {
            try {
              await ubahStatusKelas(kelas.id, statusBaru);
            } catch (err) {
              console.error("[ERROR STATUS KELAS]", err);

              Alert.alert("Gagal", "Status kelas gagal diperbarui.");
            }
          },
        },
      ],
    );
  }

  // =========================
  // HELPER NAMA LAB
  // =========================

  function getNamaLab(id?: string) {
    if (!id) return "Laboratorium belum dipilih";

    const lab = laboratoriumTersedia.find((item) => item.id === id);

    return lab?.nama || "Laboratorium tidak ditemukan";
  }

  // =========================
  // HELPER NAMA ASPRAK
  // =========================

  function getNamaAsprak(uid: string) {
    const asprak = daftarAsprak.find((item) => item.uid === uid);

    return asprak?.nama || "Asprak tidak ditemukan";
  }

  function bukaModalUbahPraktikum() {
    setNamaPraktikumDraft(namaPraktikum);
    setDeskripsiPraktikumDraft(deskripsiPraktikum);
    setGraceMenitDraft(String(graceMenitPraktikum));
    setDendaDraft(String(dendaPraktikum));
    setErrorUbahPraktikum("");
    setModalUbahPraktikumVisible(true);
  }

  function tutupModalUbahPraktikum() {
    if (sedangMenyimpanPraktikum) return;

    setModalUbahPraktikumVisible(false);
  }

  async function simpanUbahPraktikum() {
    const nama = namaPraktikumDraft.trim();
    const graceMenitBaru = Number(graceMenitDraft);
    const dendaBaru = Number(dendaDraft);

    if (!nama) {
      setErrorUbahPraktikum("Nama praktikum wajib diisi.");
      return;
    }

    if (
      !graceMenitDraft.trim() ||
      !Number.isInteger(graceMenitBaru) ||
      graceMenitBaru < 0
    ) {
      setErrorUbahPraktikum(
        "Grace period harus berupa bilangan bulat minimal 0.",
      );
      return;
    }

    if (!dendaDraft.trim() || !Number.isInteger(dendaBaru) || dendaBaru < 0) {
      setErrorUbahPraktikum(
        "Nominal denda harus berupa bilangan bulat minimal 0.",
      );
      return;
    }

    setSedangMenyimpanPraktikum(true);
    setErrorUbahPraktikum("");

    try {
      const deskripsi = deskripsiPraktikumDraft.trim();

      await updateDocument(firestoreRefs.praktikumDoc(praktikumId), {
        nama,
        deskripsi,
        graceMenit: graceMenitBaru,
        dendaNominal: dendaBaru,
        updatedAt: serverTimestamp(),
      });

      setNamaPraktikum(nama);
      setDeskripsiPraktikum(deskripsi);
      setGraceMenitPraktikum(graceMenitBaru);
      setDendaPraktikum(dendaBaru);
      setModalUbahPraktikumVisible(false);
      Alert.alert("Berhasil", "Data praktikum berhasil diperbarui.");
    } catch (reason) {
      setErrorUbahPraktikum(
        reason instanceof Error
          ? reason.message
          : "Terjadi kesalahan saat menyimpan data praktikum.",
      );
    } finally {
      setSedangMenyimpanPraktikum(false);
    }
  }

  function bukaKonfirmasiStatusPraktikum() {
    setErrorStatusPraktikum("");
    setStatusMenunggu(praktikumAktif ? "nonaktifkan" : "aktifkan");
  }

  async function simpanStatusPraktikum() {
    if (!statusMenunggu) return;

    const aktif = statusMenunggu === "aktifkan";
    setSedangMemprosesStatus(true);
    setErrorStatusPraktikum("");

    try {
      await updateDocument(firestoreRefs.praktikumDoc(praktikumId), {
        aktif,
        updatedAt: serverTimestamp(),
      });

      setPraktikumAktif(aktif);
      setStatusMenunggu(null);
      Alert.alert(
        "Berhasil",
        `Praktikum berhasil ${aktif ? "diaktifkan" : "dinonaktifkan"}.`,
      );
    } catch (reason) {
      setErrorStatusPraktikum(
        reason instanceof Error
          ? reason.message
          : "Terjadi kesalahan saat mengubah status praktikum.",
      );
    } finally {
      setSedangMemprosesStatus(false);
    }
  }

  function kembaliKePraktikum() {
    router.replace("/aslab/praktikum");
  }

  // =========================
  // RENDER SCREEN
  // =========================

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <HeaderPages
          title="Detail Praktikum"
          onBackPress={kembaliKePraktikum}
        />
        {/* RINGKASAN */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryHeading}>
            {/* <View style={styles.summaryIcon}>
              <Text style={styles.summaryIconText}>
                {(namaPraktikum || "P").charAt(0).toUpperCase()}
              </Text>
            </View> */}

            <View style={styles.summaryHeadingText}>
              <Text style={styles.summaryTitle}>{namaPraktikum}</Text>
              <Text style={styles.summaryDescription}>
                {deskripsiPraktikum || "Tanpa deskripsi"}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ubah praktikum"
              hitSlop={8}
              onPress={bukaModalUbahPraktikum}
              style={({ pressed }) => [
                styles.summaryEditButton,
                pressed && globalStyles.buttonPressed,
              ]}
            >
              <Text style={styles.summaryEditButtonText}>Ubah</Text>
            </Pressable>
          </View>

          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>KELAS AKTIF</Text>
              <Text style={styles.summaryValue}>{jumlahAktif}</Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>GRACE PERIOD</Text>
              <Text style={styles.summaryValue}>
                {graceMenitPraktikum} menit
              </Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>DENDA</Text>
              <Text style={styles.summaryValue}>
                Rp {dendaPraktikum.toLocaleString("id-ID")}
              </Text>
            </View>
          </View>
        </View>

        {/* TOMBOL TAMBAH */}
        <Pressable
          style={({ pressed }) => [
            styles.addButton,
            pressed && globalStyles.buttonPressed,
          ]}
          onPress={bukaFormTambah}
        >
          <Text style={styles.addButtonText}>+ Tambah Kelas</Text>
        </Pressable>

        {/* PENCARIAN */}
        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="Cari nama kelas..."
            placeholderTextColor={WARNA.textMuted}
            value={kataKunci}
            onChangeText={setKataKunci}
          />
        </View>

        {/* FILTER */}
        <FilterChips
          options={
            [
              { id: "semua", label: `Semua (${kelasList.length})` },
              { id: "aktif", label: `Aktif (${jumlahAktif})` },
              { id: "nonaktif", label: `Nonaktif (${jumlahNonaktif})` },
            ] as const
          }
          selected={filterStatus}
          onSelect={setFilterStatus}
        />

        {loading ? (
          <View style={styles.centerContent}>
            <ActivityIndicator size="large" color={WARNA.primary} />
            <Text style={styles.loadingText}>Memuat data kelas...</Text>
          </View>
        ) : error ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>!</Text>
            <Text style={styles.emptyTitle}>Gagal memuat data</Text>
            <Text style={styles.emptyDescription}>{error}</Text>
          </View>
        ) : kelasTersaring.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>K</Text>
            <Text style={styles.emptyTitle}>
              {kataKunci ? "Kelas tidak ditemukan" : "Belum ada kelas"}
            </Text>
            <Text style={styles.emptyDescription}>
              {kataKunci
                ? "Coba gunakan kata kunci pencarian yang berbeda."
                : "Tambahkan kelas untuk mulai mengelola praktikum ini."}
            </Text>
          </View>
        ) : (
          kelasTersaring.map((kelas) => (
            <View key={kelas.id} style={styles.kelasCard}>
              <View style={styles.kelasHeader}>
                <View style={styles.kelasTitleContainer}>
                  <Text style={styles.kelasNama}>{kelas.nama}</Text>

                  <View
                    style={[
                      styles.statusBadge,
                      kelas.aktif ? styles.statusAktif : styles.statusNonaktif,
                    ]}
                  >
                    <View
                      style={[
                        styles.statusDot,
                        {
                          backgroundColor: kelas.aktif
                            ? WARNA.success
                            : WARNA.danger,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color: kelas.aktif ? WARNA.success : WARNA.danger,
                        },
                      ]}
                    >
                      {kelas.aktif ? "Aktif" : "Nonaktif"}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Laboratorium</Text>
                <Text style={styles.infoValue}>{getNamaLab(kelas.labId)}</Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Jumlah Asprak</Text>
                <Text style={styles.infoValue}>
                  {kelas.asistenUids?.length || 0} orang
                </Text>
              </View>

              <View style={styles.asprakContainer}>
                <Text style={styles.infoLabel}>Asprak</Text>

                {kelas.asistenUids?.length > 0 ? (
                  <View style={styles.asprakList}>
                    {kelas.asistenUids.map((uid) => (
                      <View key={uid} style={styles.asprakItem}>
                        <View style={styles.asprakBullet} />
                        <Text style={styles.asprakName}>
                          {getNamaAsprak(uid)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.emptyAsprak}>Belum ada Asprak</Text>
                )}
              </View>

              <View style={styles.cardActions}>
                <Pressable
                  style={({ pressed }) => [
                    styles.editButton,
                    pressed && globalStyles.buttonPressed,
                  ]}
                  onPress={() => bukaFormEdit(kelas)}
                >
                  <Text style={styles.editButtonText}>Edit Kelas</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.statusButton,
                    kelas.aktif
                      ? styles.deactivateButton
                      : styles.activateButton,
                    pressed && globalStyles.buttonPressed,
                  ]}
                  onPress={() => handleUbahStatus(kelas)}
                >
                  <Text
                    style={[
                      styles.statusButtonText,
                      {
                        color: kelas.aktif ? WARNA.danger : WARNA.success,
                      },
                    ]}
                  >
                    {kelas.aktif ? "Nonaktifkan" : "Aktifkan"}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.addButton,
                  pressed && globalStyles.buttonPressed,
                ]}
                onPress={() =>
                  router.push({
                    pathname: "/aslab/detail-kelas",
                    params: {
                      kelasId: kelas.id,
                      praktikumId,
                      praktikumNama: namaPraktikum,
                      kelasNama: kelas.nama,
                    },
                  })
                }
              >
                <Text style={styles.addButtonText}>
                  Kelola Peserta & Jadwal
                </Text>
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>

      {/* MODAL FORM TAMBAH KELAS */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={tutupForm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View style={styles.modalHeadingText}>
                <Text style={styles.modalEyebrow}>MANAJEMEN KELAS</Text>
                <Text style={styles.modalTitle}>
                  {kelasTerpilih ? "Edit Kelas" : "Tambah Kelas"}
                </Text>
                <Text style={styles.modalSubtitle}>
                  Lengkapi informasi kelas praktikum di bawah ini.
                </Text>
              </View>

              <Pressable
                style={styles.closeButtonContainer}
                onPress={tutupForm}
                disabled={sedangMenyimpan}
              >
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* NAMA KELAS */}
              <Text style={styles.fieldLabel}>Nama Kelas</Text>

              <TextInput
                style={styles.input}
                placeholder="Contoh: Kelas A"
                placeholderTextColor={WARNA.textMuted}
                value={namaKelas}
                onChangeText={setNamaKelas}
              />

              {/* LABORATORIUM */}
              <Text style={styles.fieldLabel}>Laboratorium</Text>

              <Text style={styles.fieldDescription}>
                Pilih laboratorium untuk kelas ini.
              </Text>

              {laboratoriumTersedia.map((lab) => {
                const selected = labId === lab.id;

                return (
                  <Pressable
                    key={lab.id}
                    style={({ pressed }) => [
                      styles.optionCard,
                      selected && styles.optionCardSelected,
                      pressed && globalStyles.buttonPressed,
                    ]}
                    onPress={() => setLabId(lab.id)}
                  >
                    <View style={styles.optionTextContainer}>
                      <Text
                        style={[
                          styles.optionTitle,
                          selected && styles.optionTitleSelected,
                        ]}
                      >
                        {lab.nama}
                      </Text>

                      <Text style={styles.optionDescription}>
                        {lab.deskripsi}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.radioOuter,
                        selected && styles.radioOuterSelected,
                      ]}
                    >
                      {selected && <View style={styles.radioInner} />}
                    </View>
                  </Pressable>
                );
              })}

              {/* PILIH ASPRAK */}
              <View style={styles.asprakFieldHeading}>
                <Text style={styles.fieldLabel}>
                  Asisten Praktikum (Asprak)
                </Text>
                <Text style={styles.selectedCount}>
                  {asistenUids.length} dipilih
                </Text>
              </View>

              <Text style={styles.fieldDescription}>
                Pilih satu atau beberapa Asprak untuk kelas ini.
              </Text>

              <TextInput
                style={[styles.searchInput, { marginBottom: 10 }]}
                placeholder="Cari nama, NIM, atau email Asprak..."
                placeholderTextColor={WARNA.textMuted}
                value={pencarianAsprak}
                onChangeText={setPencarianAsprak}
              />

              {asprakTersaring.length === 0 ? (
                <View style={styles.emptyAsprakCard}>
                  <Text style={styles.emptyDescription}>
                    {daftarAsprak.length === 0
                      ? "Belum ada akun Asprak yang ditemukan."
                      : "Tidak ada Asprak yang sesuai pencarian."}
                  </Text>
                </View>
              ) : (
                asprakTersaring.map((asprak) => {
                  const selected = asistenUids.includes(asprak.uid);

                  return (
                    <Pressable
                      key={asprak.uid}
                      style={({ pressed }) => [
                        styles.optionCard,
                        selected && styles.optionCardSelected,
                        pressed && globalStyles.buttonPressed,
                      ]}
                      onPress={() => toggleAsprak(asprak.uid)}
                    >
                      <View style={styles.optionTextContainer}>
                        <Text
                          style={[
                            styles.optionTitle,
                            selected && styles.optionTitleSelected,
                          ]}
                        >
                          {asprak.nama}
                        </Text>

                        <Text style={styles.optionDescription}>
                          {asprak.nim || asprak.email || asprak.uid}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.checkbox,
                          selected && styles.checkboxSelected,
                        ]}
                      >
                        {selected && (
                          <Text style={styles.checkboxCheck}>✓</Text>
                        )}
                      </View>
                    </Pressable>
                  );
                })
              )}

              {/* TOMBOL SIMPAN */}
              <Pressable
                style={({ pressed }) => [
                  styles.saveButton,
                  sedangMenyimpan && styles.buttonDisabled,
                  pressed && !sedangMenyimpan && globalStyles.buttonPressed,
                ]}
                onPress={handleSimpanKelas}
                disabled={sedangMenyimpan}
              >
                {sedangMenyimpan ? (
                  <ActivityIndicator color={WARNA.surface} />
                ) : (
                  <Text style={styles.saveButtonText}>
                    {kelasTerpilih ? "Simpan Perubahan" : "Tambah Kelas"}
                  </Text>
                )}
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.cancelButton,
                  pressed && globalStyles.buttonPressed,
                ]}
                onPress={tutupForm}
                disabled={sedangMenyimpan}
              >
                <Text style={styles.cancelButtonText}>Batal</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL UBAH PRAKTIKUMA */}
      <Modal
        visible={modalUbahPraktikumVisible}
        transparent
        animationType="slide"
        onRequestClose={tutupModalUbahPraktikum}
      >
        <View style={styles.editPraktikumOverlay}>
          <View style={styles.editPraktikumModalContent}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View style={styles.modalHeadingText}>
                <Text style={styles.modalEyebrow}>DATA PRAKTIKUM</Text>
                <Text style={styles.modalTitle}>Ubah Praktikum</Text>
                <Text style={styles.modalSubtitle}>
                  Perbarui informasi praktikum di bawah ini.
                </Text>
              </View>

              <Pressable
                style={styles.closeButtonContainer}
                onPress={tutupModalUbahPraktikum}
                disabled={sedangMenyimpanPraktikum}
              >
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            <ScrollView
              style={styles.editPraktikumFormScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.fieldLabel}>Nama praktikum</Text>
              <TextInput
                style={styles.input}
                value={namaPraktikumDraft}
                onChangeText={setNamaPraktikumDraft}
                placeholder="Nama praktikum"
                placeholderTextColor={WARNA.textMuted}
                editable={!sedangMenyimpanPraktikum}
              />

              <Text style={styles.fieldLabel}>Deskripsi</Text>
              <TextInput
                style={[styles.input, styles.inputMultiline]}
                value={deskripsiPraktikumDraft}
                onChangeText={setDeskripsiPraktikumDraft}
                placeholder="Deskripsi praktikum"
                placeholderTextColor={WARNA.textMuted}
                multiline
                editable={!sedangMenyimpanPraktikum}
              />

              <Text style={styles.fieldLabel}>Grace period (menit)</Text>
              <TextInput
                style={styles.input}
                value={graceMenitDraft}
                onChangeText={setGraceMenitDraft}
                placeholder="0"
                placeholderTextColor={WARNA.textMuted}
                keyboardType="numeric"
                editable={!sedangMenyimpanPraktikum}
              />

              <Text style={styles.fieldLabel}>Nominal denda (Rp)</Text>
              <TextInput
                style={styles.input}
                value={dendaDraft}
                onChangeText={setDendaDraft}
                placeholder="0"
                placeholderTextColor={WARNA.textMuted}
                keyboardType="numeric"
                editable={!sedangMenyimpanPraktikum}
              />
            </ScrollView>

            {errorUbahPraktikum ? (
              <Text style={styles.editError}>{errorUbahPraktikum}</Text>
            ) : null}

            <View style={styles.modalStatusAction}>
              <Pressable
                style={({ pressed }) => [
                  styles.praktikumStatusButton,
                  praktikumAktif
                    ? styles.deactivateButton
                    : styles.activateButton,
                  pressed &&
                    !sedangMemprosesStatus &&
                    globalStyles.buttonPressed,
                  (sedangMenyimpanPraktikum || sedangMemprosesStatus) &&
                    styles.buttonDisabled,
                ]}
                onPress={bukaKonfirmasiStatusPraktikum}
                disabled={sedangMenyimpanPraktikum || sedangMemprosesStatus}
              >
                <Text
                  style={[
                    styles.statusButtonText,
                    {
                      color: praktikumAktif ? WARNA.danger : WARNA.success,
                    },
                  ]}
                >
                  {praktikumAktif
                    ? "Nonaktifkan Praktikum"
                    : "Aktifkan Praktikum"}
                </Text>
              </Pressable>
            </View>

            <View style={styles.editPraktikumActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.cancelButton,
                  styles.editPraktikumActionButton,
                  pressed && globalStyles.buttonPressed,
                ]}
                onPress={tutupModalUbahPraktikum}
                disabled={sedangMenyimpanPraktikum}
              >
                <Text style={styles.cancelButtonText}>Batal</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.saveButton,
                  styles.editPraktikumActionButton,
                  sedangMenyimpanPraktikum && styles.buttonDisabled,
                  pressed &&
                    !sedangMenyimpanPraktikum &&
                    globalStyles.buttonPressed,
                ]}
                onPress={simpanUbahPraktikum}
                disabled={sedangMenyimpanPraktikum}
              >
                {sedangMenyimpanPraktikum ? (
                  <ActivityIndicator color={WARNA.surface} />
                ) : (
                  <Text style={styles.saveButtonText}>Simpan</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={statusMenunggu !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!sedangMemprosesStatus) setStatusMenunggu(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalEyebrow}>KONFIRMASI</Text>
            <Text style={styles.modalTitle}>
              {statusMenunggu === "aktifkan"
                ? "Aktifkan Praktikum?"
                : "Nonaktifkan Praktikum?"}
            </Text>
            <Text style={styles.confirmText}>
              {statusMenunggu === "aktifkan"
                ? `Praktikum "${namaPraktikum}" akan diaktifkan kembali.`
                : `Praktikum "${namaPraktikum}" akan dinonaktifkan. Data dan riwayat tetap tersimpan.`}
            </Text>

            {errorStatusPraktikum ? (
              <Text style={styles.editError}>{errorStatusPraktikum}</Text>
            ) : null}

            <View style={styles.confirmationActions}>
              <View style={styles.confirmationAction}>
                <Pressable
                  style={styles.cancelButton}
                  onPress={() => setStatusMenunggu(null)}
                  disabled={sedangMemprosesStatus}
                >
                  <Text style={styles.cancelButtonText}>Batal</Text>
                </Pressable>
              </View>
              <View style={styles.confirmationAction}>
                <Pressable
                  style={[
                    styles.praktikumStatusButton,
                    statusMenunggu === "aktifkan"
                      ? styles.activateButton
                      : styles.deactivateButton,
                    sedangMemprosesStatus && styles.buttonDisabled,
                  ]}
                  onPress={simpanStatusPraktikum}
                  disabled={sedangMemprosesStatus}
                >
                  <Text
                    style={[
                      styles.statusButtonText,
                      {
                        color:
                          statusMenunggu === "aktifkan"
                            ? WARNA.success
                            : WARNA.danger,
                      },
                    ]}
                  >
                    {sedangMemprosesStatus
                      ? "Memproses..."
                      : statusMenunggu === "aktifkan"
                        ? "Aktifkan"
                        : "Nonaktifkan"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// =====================================
// STYLES
// =====================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: WARNA.bg,
  },

  headerSubtitle: {
    fontSize: 12,
    color: WARNA.textMuted,
    marginTop: 3,
  },

  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
    gap: 18,
  },

  // RINGKASAN
  summaryCard: {
    backgroundColor: WARNA.bg,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: WARNA.border,
  },

  summaryHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  summaryIcon: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 50,
    backgroundColor: WARNA.highlight,
    alignItems: "center",
    justifyContent: "center",
  },

  summaryIconText: {
    fontSize: 18,
    fontWeight: "900",
    color: WARNA.text,
  },

  summaryHeadingText: {
    flex: 1,
    minWidth: 0,
  },

  summaryEditButton: {
    width: 64,
    minHeight: 36,
    flexShrink: 0,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: WARNA.primary,
    borderRadius: 10,
    backgroundColor: WARNA.bg,
    zIndex: 1,
    elevation: 2,
  },

  summaryEditButtonText: {
    color: WARNA.primary,
    fontSize: 12,
    fontWeight: "800",
  },

  summaryTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: WARNA.text,
  },

  summaryDescription: {
    fontSize: 12,
    color: WARNA.textMuted,
    marginTop: 4,
    lineHeight: 18,
  },

  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    marginTop: 22,
    paddingTop: 17,
    borderTopWidth: 1,
    borderTopColor: WARNA.border,
  },

  summaryItem: {
    alignItems: "center",
    flex: 1,
  },

  summaryLabel: {
    fontSize: 11,
    color: WARNA.textMuted,
    marginTop: 4,
    fontWeight: "600",
  },

  summaryValue: {
    color: WARNA.text,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 5,
  },

  summaryDivider: {
    width: 1,
    height: 34,
    backgroundColor: WARNA.border,
  },

  // TOMBOL TAMBAH
  addButton: {
    minHeight: 49,
    backgroundColor: WARNA.primary,
    borderRadius: 14,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  addButtonText: {
    color: WARNA.surface,
    fontWeight: "800",
    fontSize: 14,
  },
  // SEARCH
  searchContainer: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 11,
    paddingHorizontal: 13,
    color: WARNA.text,
    fontSize: 13,
    backgroundColor: WARNA.bg,
  },

  searchInput: {
    flex: 1,
    minHeight: 46,
    fontSize: 13,
    color: WARNA.text,
  },

  // SECTION
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 3,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: WARNA.text,
  },

  sectionSubtitle: {
    fontSize: 11,
    color: WARNA.textMuted,
    marginTop: 3,
  },

  sectionCountBadge: {
    backgroundColor: WARNA.soft,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },

  sectionCount: {
    fontSize: 11,
    color: WARNA.text,
    fontWeight: "700",
  },

  // LOADING & EMPTY STATE
  centerContent: {
    paddingVertical: 45,
    alignItems: "center",
  },

  loadingText: {
    color: WARNA.textMuted,
    marginTop: 12,
    fontSize: 12,
  },

  emptyCard: {
    backgroundColor: WARNA.bg,
    padding: 25,
    borderRadius: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: WARNA.border,
  },

  emptyIcon: {
    width: 42,
    height: 42,
    lineHeight: 42,
    textAlign: "center",
    overflow: "hidden",
    borderRadius: 14,
    backgroundColor: WARNA.soft,
    color: WARNA.primary,
    fontSize: 19,
    fontWeight: "900",
    marginBottom: 12,
  },

  emptyTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: WARNA.text,
    marginBottom: 6,
  },

  emptyDescription: {
    fontSize: 12,
    color: WARNA.textMuted,
    textAlign: "center",
    lineHeight: 19,
  },

  // KARTU KELAS
  kelasCard: {
    backgroundColor: WARNA.bg,
    padding: 18,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: WARNA.border,
    gap: 12,
  },

  kelasHeader: {
    marginBottom: 2,
  },

  kelasTitleContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },

  kelasNama: {
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
    color: WARNA.text,
  },

  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },

  statusAktif: {
    backgroundColor: WARNA.successSoft,
  },

  statusNonaktif: {
    backgroundColor: WARNA.dangerSoft,
  },

  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },

  statusText: {
    fontSize: 10,
    fontWeight: "800",
  },

  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },

  infoLabel: {
    color: WARNA.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },

  infoValue: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "right",
  },

  asprakContainer: {
    gap: 8,
    marginTop: 2,
  },

  asprakList: {
    gap: 7,
  },

  asprakItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },

  asprakBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: WARNA.accent,
  },

  asprakName: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "600",
  },

  emptyAsprak: {
    color: WARNA.textMuted,
    fontSize: 12,
    marginTop: 2,
  },

  // AKSI KARTU
  cardActions: {
    flexDirection: "row",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: WARNA.border,
    paddingTop: 13,
    marginTop: 3,
  },

  editButton: {
    flex: 1,
    minHeight: 42,
    backgroundColor: WARNA.soft,
    borderWidth: 1,
    borderColor: WARNA.border,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },

  editButtonText: {
    color: WARNA.text,
    fontWeight: "800",
    fontSize: 12,
  },

  statusButton: {
    flex: 1,
    minHeight: 42,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },

  deactivateButton: {
    backgroundColor: WARNA.dangerSoft,
  },

  activateButton: {
    backgroundColor: WARNA.successSoft,
  },

  statusButtonText: {
    fontWeight: "800",
    fontSize: 12,
  },

  // MODAL
  modalOverlay: {
    flex: 1,
    backgroundColor: WARNA.scrim,
    justifyContent: "flex-end",
  },

  editPraktikumOverlay: {
    flex: 1,
    backgroundColor: WARNA.scrim,
    justifyContent: "flex-end",
    paddingBottom: 100,
  },

  editPraktikumModalContent: {
    backgroundColor: WARNA.bg,
    borderRadius: 24,
    marginHorizontal: 10,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 28,
    maxHeight: "92%",
  },

  editPraktikumFormScroll: {
    flexShrink: 1,
  },

  modalContent: {
    backgroundColor: WARNA.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 28,
    maxHeight: "92%",
  },

  modalHandle: {
    width: 42,
    height: 5,
    borderRadius: 5,
    backgroundColor: WARNA.border,
    alignSelf: "center",
    marginBottom: 18,
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 18,
  },

  modalHeadingText: {
    flex: 1,
  },

  modalEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    color: WARNA.primary,
    marginBottom: 5,
  },

  modalTitle: {
    fontSize: 19,
    fontWeight: "900",
    color: WARNA.text,
  },

  modalSubtitle: {
    fontSize: 12,
    color: WARNA.textMuted,
    marginTop: 5,
    lineHeight: 18,
  },

  closeButtonContainer: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: WARNA.soft,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },

  closeButton: {
    fontSize: 16,
    color: WARNA.text,
    fontWeight: "700",
  },

  // FORM
  fieldLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: WARNA.text,
    marginTop: 15,
    marginBottom: 8,
  },

  fieldDescription: {
    fontSize: 11,
    color: WARNA.textMuted,
    marginBottom: 10,
    lineHeight: 18,
  },

  input: {
    minHeight: 47,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13,
    color: WARNA.text,
    backgroundColor: WARNA.bg,
  },

  inputMultiline: {
    minHeight: 80,
    textAlignVertical: "top",
  },

  editError: {
    color: WARNA.danger,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },

  modalStatusAction: {
    marginTop: 18,
  },

  editPraktikumActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 9,
  },

  editPraktikumActionButton: {
    flex: 1,
    marginTop: 0,
  },

  praktikumStatusButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
  },

  confirmCard: {
    backgroundColor: WARNA.bg,
    borderRadius: 18,
    padding: 20,
    gap: 10,
  },

  confirmText: {
    color: WARNA.textMuted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 8,
  },

  confirmationActions: {
    flexDirection: "row",
    gap: 9,
    marginTop: 8,
  },

  confirmationAction: {
    flex: 1,
  },

  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 13,
    marginBottom: 9,
    backgroundColor: WARNA.bg,
  },

  optionCardSelected: {
    borderColor: WARNA.primary,
    backgroundColor: WARNA.soft,
  },

  optionTextContainer: {
    flex: 1,
    marginRight: 12,
  },

  optionTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: WARNA.text,
  },

  optionTitleSelected: {
    color: WARNA.primary,
  },

  optionDescription: {
    fontSize: 10,
    color: WARNA.textMuted,
    marginTop: 5,
    lineHeight: 15,
  },

  // RADIO LAB
  radioOuter: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: WARNA.disabled,
    alignItems: "center",
    justifyContent: "center",
  },

  radioOuterSelected: {
    borderColor: WARNA.primary,
  },

  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: WARNA.primary,
  },

  // CHECKBOX ASPRAK
  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 1.5,
    borderColor: WARNA.disabled,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },

  checkboxSelected: {
    backgroundColor: WARNA.primary,
    borderColor: WARNA.primary,
  },

  checkboxCheck: {
    color: WARNA.surface,
    fontWeight: "900",
    fontSize: 13,
  },

  asprakFieldHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  selectedCount: {
    fontSize: 11,
    color: WARNA.primary,
    fontWeight: "800",
    marginTop: 15,
  },

  emptyAsprakCard: {
    backgroundColor: WARNA.soft,
    padding: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WARNA.border,
  },

  // TOMBOL MODAL
  saveButton: {
    minHeight: 48,
    backgroundColor: WARNA.primary,
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },

  saveButtonText: {
    color: WARNA.surface,
    fontSize: 13,
    fontWeight: "800",
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  cancelButton: {
    minHeight: 46,
    backgroundColor: WARNA.soft,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 9,
  },

  cancelButtonText: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "700",
  },
});
