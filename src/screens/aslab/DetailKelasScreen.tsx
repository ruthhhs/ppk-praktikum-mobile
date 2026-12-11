import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import FilterChips from "../../components/ui/FilterChips";
import HeaderDaftar from "../../components/ui/HeaderDaftar";
import HeaderPages from "../../components/ui/HeaderPages";

import { query, where } from "@react-native-firebase/firestore";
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

import type {
  JadwalDoc,
  KelasDoc,
  PesertaDoc,
  SesiDoc,
  WithId,
} from "../../data/firestoreType";

import type { LaboratoriumDoc } from "../../data/lokasi";
import { LABORATORIUM_TETAP } from "../../data/lokasi";
import type { UserProfile } from "../../data/types";

import { pantauJadwalKelas } from "../../services/aslab/jadwalService";
import {
  ambilDetailKelas,
  ambilKelasTujuan,
  ambilSemuaAsprak,
  ambilSemuaPraktikan,
  keluarkanPraktikan,
  pantauDaftarPeserta,
  pindahkanPraktikan,
  simpanAsprakKelas,
  tambahBanyakPraktikan,
} from "../../services/aslab/pesertaService";
import {
  firestoreRefs,
  listenCollection,
  pantauLaboratorium,
} from "../../services/firebase/firestore";

import { WARNA as BASE_WARNA, globalStyles } from "../../styles/global";

const WARNA = {
  ...BASE_WARNA,
  soft: "#F5F8F6",
  success: "#287A57",
  successSoft: "#E8F4EC",
  danger: "#B83B52",
  dangerSoft: "#FBECEF",
  disabled: "#B7C0BE",
};

type Tab = "praktikan" | "asprak";

type Props = {
  kelasId: string;
  praktikumId: string;
  praktikumNama: string;
  kelasNama: string;
};

export default function DetailKelasScreen({
  kelasId,
  praktikumId,
  praktikumNama,
  kelasNama,
}: Props) {
  // =========================
  // STATE UTAMA
  // =========================

  const [tabAktif, setTabAktif] = useState<Tab>("praktikan");

  const [pesertaList, setPesertaList] = useState<WithId<PesertaDoc>[]>([]);

  const [daftarPraktikan, setDaftarPraktikan] = useState<WithId<UserProfile>[]>(
    [],
  );

  const [daftarAsprak, setDaftarAsprak] = useState<WithId<UserProfile>[]>([]);

  const [kelasTujuan, setKelasTujuan] = useState<WithId<KelasDoc>[]>([]);

  const [asistenUids, setAsistenUids] = useState<string[]>([]);
  const [jadwalList, setJadwalList] = useState<WithId<JadwalDoc>[]>([]);
  const [sesiList, setSesiList] = useState<WithId<SesiDoc>[]>([]);
  const [daftarLaboratorium, setDaftarLaboratorium] = useState<
    WithId<LaboratoriumDoc>[]
  >([]);
  const [labId, setLabId] = useState("");

  const [loading, setLoading] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [error, setError] = useState("");

  // =========================
  // STATE MODAL
  // =========================

  const [modalTambah, setModalTambah] = useState(false);
  const [modalTambahAsprak, setModalTambahAsprak] = useState(false);
  const [modalPindah, setModalPindah] = useState(false);

  const [praktikanTerpilih, setPraktikanTerpilih] = useState<string[]>([]);
  const [asistenUidsDraft, setAsistenUidsDraft] = useState<string[]>([]);

  const [pesertaDipindahkan, setPesertaDipindahkan] =
    useState<WithId<PesertaDoc> | null>(null);

  const [kelasTujuanId, setKelasTujuanId] = useState("");

  const [pencarian, setPencarian] = useState("");
  const [pencarianPraktikan, setPencarianPraktikan] = useState("");
  const [pencarianAsprak, setPencarianAsprak] = useState("");
  const [pencarianAsprakTerpilih, setPencarianAsprakTerpilih] = useState("");

  // =========================
  // LOAD DATA
  // =========================

  useEffect(() => {
    let masihAktif = true;

    async function loadData() {
      try {
        setLoadingData(true);
        setError("");

        const [praktikan, asprak, kelas, kelasTujuanData] = await Promise.all([
          ambilSemuaPraktikan(),
          ambilSemuaAsprak(),
          ambilDetailKelas(kelasId),
          ambilKelasTujuan(praktikumId),
        ]);

        if (!masihAktif) return;

        setDaftarPraktikan(praktikan);
        setDaftarAsprak(asprak);
        setAsistenUids(kelas?.asistenUids || []);
        setLabId(kelas?.labId || "");

        setKelasTujuan(kelasTujuanData.filter((item) => item.id !== kelasId));
      } catch (err) {
        console.error("[ERROR LOAD B3]", err);

        if (masihAktif) {
          setError("Gagal mengambil data kelas.");
        }
      } finally {
        if (masihAktif) {
          setLoadingData(false);
        }
      }
    }

    loadData();

    const unsubscribe = pantauDaftarPeserta(
      kelasId,
      (data) => {
        if (!masihAktif) return;

        setPesertaList(data);
        setLoading(false);
      },
      (err) => {
        console.error("[ERROR PESERTA]", err);

        if (masihAktif) {
          setError("Gagal mengambil daftar praktikan.");
          setLoading(false);
        }
      },
    );

    const unsubscribeJadwal = pantauJadwalKelas(
      kelasId,
      setJadwalList,
      (err) => {
        console.error("[ERROR JADWAL KELAS]", err);
        setError("Gagal mengambil jadwal kelas.");
      },
    );

    const unsubscribeSesi = listenCollection(
      query(firestoreRefs.sesi(), where("kelasId", "==", kelasId)),
      setSesiList,
      (err) => {
        console.error("[ERROR SESI KELAS]", err);
        setError("Gagal mengambil sesi kelas.");
      },
    );

    const unsubscribeLaboratorium = pantauLaboratorium(
      setDaftarLaboratorium,
      (err) => {
        console.error("[ERROR LABORATORIUM]", err);
        setError("Gagal mengambil data laboratorium.");
      },
    );

    return () => {
      masihAktif = false;
      unsubscribe();
      unsubscribeJadwal();
      unsubscribeSesi();
      unsubscribeLaboratorium();
    };
  }, [kelasId, praktikumId]);

  // =========================
  // FILTER PESERTA AKTIF
  // =========================

  const pesertaAktif = useMemo(() => {
    return pesertaList.filter((peserta) => peserta.aktif);
  }, [pesertaList]);

  const jumlahJadwalAktif = jadwalList.filter((jadwal) => jadwal.aktif).length;
  const jumlahSesiAktif = sesiList.filter(
    (sesi) => sesi.status === "dibuka",
  ).length;
  const namaLaboratorium =
    daftarLaboratorium.find((laboratorium) => laboratorium.id === labId)
      ?.nama ||
    LABORATORIUM_TETAP.find((laboratorium) => laboratorium.id === labId)
      ?.nama ||
    "Lokasi laboratorium belum tersedia";

  const nimPraktikanByUid = useMemo(
    () =>
      new Map(
        daftarPraktikan.map(
          (praktikan) => [praktikan.uid, praktikan.nim] as const,
        ),
      ),
    [daftarPraktikan],
  );

  const pesertaTersaring = useMemo(() => {
    return pesertaAktif.filter((peserta) => {
      const keyword = pencarian.toLowerCase();
      const nim = peserta.nim || nimPraktikanByUid.get(peserta.uid) || "";

      return (
        peserta.nama.toLowerCase().includes(keyword) ||
        peserta.uid.toLowerCase().includes(keyword) ||
        nim.toLowerCase().includes(keyword)
      );
    });
  }, [pesertaAktif, pencarian, nimPraktikanByUid]);

  const praktikanTersedia = useMemo(() => {
    const anggotaAktif = new Set(pesertaAktif.map((peserta) => peserta.uid));

    return daftarPraktikan.filter((user) => !anggotaAktif.has(user.uid));
  }, [daftarPraktikan, pesertaAktif]);

  const praktikanTersediaTersaring = useMemo(() => {
    const keyword = pencarianPraktikan.trim().toLowerCase();
    if (!keyword) return praktikanTersedia;

    return praktikanTersedia.filter(
      (user) =>
        user.nama.toLowerCase().includes(keyword) ||
        (user.nim || "").toLowerCase().includes(keyword) ||
        (user.email || "").toLowerCase().includes(keyword),
    );
  }, [praktikanTersedia, pencarianPraktikan]);

  const asprakTersaring = useMemo(() => {
    const keyword = pencarianAsprak.trim().toLowerCase();
    if (!keyword) return daftarAsprak;

    return daftarAsprak.filter(
      (asprak) =>
        asprak.nama.toLowerCase().includes(keyword) ||
        (asprak.nim || "").toLowerCase().includes(keyword) ||
        (asprak.email || "").toLowerCase().includes(keyword),
    );
  }, [daftarAsprak, pencarianAsprak]);

  const asistenTerpilihTersaring = useMemo(() => {
    const keyword = pencarianAsprakTerpilih.trim().toLowerCase();

    return daftarAsprak.filter(
      (asprak) =>
        asistenUids.includes(asprak.uid) &&
        (!keyword ||
          asprak.nama.toLowerCase().includes(keyword) ||
          (asprak.nim || "").toLowerCase().includes(keyword) ||
          (asprak.email || "").toLowerCase().includes(keyword)),
    );
  }, [daftarAsprak, asistenUids, pencarianAsprakTerpilih]);

  // =========================
  // PILIH PRAKTIKAN
  // =========================

  function togglePraktikan(uid: string) {
    setPraktikanTerpilih((sebelumnya) => {
      if (sebelumnya.includes(uid)) {
        return sebelumnya.filter((item) => item !== uid);
      }

      return [...sebelumnya, uid];
    });
  }

  function toggleAsprakDraft(uid: string) {
    setAsistenUidsDraft((sebelumnya) => {
      if (sebelumnya.includes(uid)) {
        return sebelumnya.filter((item) => item !== uid);
      }

      return [...sebelumnya, uid];
    });
  }

  // =========================
  // TAMBAH PRAKTIKAN
  // =========================

  async function handleTambahPraktikan() {
    if (praktikanTerpilih.length === 0) {
      Alert.alert("Perhatian", "Pilih minimal satu praktikan.");
      return;
    }

    const dataTerpilih = daftarPraktikan.filter((user) =>
      praktikanTerpilih.includes(user.uid),
    );

    try {
      setMenyimpan(true);

      await tambahBanyakPraktikan(kelasId, dataTerpilih);

      setModalTambah(false);
      setPraktikanTerpilih([]);

      Alert.alert(
        "Berhasil",
        `${dataTerpilih.length} praktikan berhasil ditambahkan.`,
      );
    } catch (err) {
      console.error("[ERROR TAMBAH PESERTA]", err);

      Alert.alert(
        "Gagal",
        err instanceof Error
          ? err.message
          : "Praktikan gagal ditambahkan. Periksa kembali data kelas.",
      );
    } finally {
      setMenyimpan(false);
    }
  }

  // =========================
  // NONAKTIFKAN PRAKTIKAN
  // =========================

  function handleKeluarkanPeserta(peserta: WithId<PesertaDoc>) {
    Alert.alert(
      "Nonaktifkan Praktikan",
      `Nonaktifkan ${peserta.nama} dari kelas ini?`,
      [
        {
          text: "Batal",
          style: "cancel",
        },
        {
          text: "Nonaktifkan",
          style: "destructive",
          onPress: async () => {
            try {
              await keluarkanPraktikan(kelasId, peserta.uid);

              Alert.alert(
                "Berhasil",
                "Keanggotaan praktikan berhasil dinonaktifkan.",
              );
            } catch (err) {
              console.error("[ERROR NONAKTIF PESERTA]", err);

              Alert.alert("Gagal", "Gagal menonaktifkan praktikan.");
            }
          },
        },
      ],
    );
  }

  // =========================
  // BUKA MODAL PINDAH KELAS
  // =========================

  function bukaModalPindah(peserta: WithId<PesertaDoc>) {
    if (kelasTujuan.length === 0) {
      Alert.alert(
        "Tidak Ada Kelas Tujuan",
        "Belum ada kelas aktif lain dalam praktikum ini.",
      );
      return;
    }

    setPesertaDipindahkan(peserta);
    setKelasTujuanId("");
    setModalPindah(true);
  }

  // =========================
  // PINDAH KELAS
  // =========================

  async function handlePindahKelas() {
    if (!pesertaDipindahkan || !kelasTujuanId) {
      Alert.alert("Perhatian", "Pilih kelas tujuan terlebih dahulu.");
      return;
    }

    const tujuan = kelasTujuan.find((kelas) => kelas.id === kelasTujuanId);

    if (!tujuan) return;

    Alert.alert(
      "Konfirmasi Pindah Kelas",
      `Pindahkan ${pesertaDipindahkan.nama} ke ${tujuan.nama}?`,
      [
        {
          text: "Batal",
          style: "cancel",
        },
        {
          text: "Pindahkan",
          onPress: async () => {
            try {
              setMenyimpan(true);

              await pindahkanPraktikan(kelasId, kelasTujuanId, {
                uid: pesertaDipindahkan.uid,
                nama: pesertaDipindahkan.nama,
              });

              setModalPindah(false);
              setPesertaDipindahkan(null);

              Alert.alert("Berhasil", "Praktikan berhasil dipindahkan.");
            } catch (err) {
              console.error("[ERROR PINDAH KELAS]", err);

              Alert.alert(
                "Gagal",
                err instanceof Error
                  ? err.message
                  : "Praktikan gagal dipindahkan. Periksa kembali kelas tujuan.",
              );
            } finally {
              setMenyimpan(false);
            }
          },
        },
      ],
    );
  }

  // =========================
  // PILIH ASPRAK
  // =========================

  function bukaModalTambahAsprak() {
    setAsistenUidsDraft(asistenUids);
    setPencarianAsprak("");
    setModalTambahAsprak(true);
  }

  // =========================
  // SIMPAN ASPRAK
  // =========================

  async function handleSimpanAsprak() {
    try {
      setMenyimpan(true);

      await simpanAsprakKelas(kelasId, asistenUidsDraft);

      setAsistenUids(asistenUidsDraft);
      setModalTambahAsprak(false);
      Alert.alert("Berhasil", "Penugasan Asisten berhasil diperbarui.");
    } catch (err) {
      console.error("[ERROR SIMPAN ASPRAK]", err);

      Alert.alert(
        "Gagal",
        err instanceof Error
          ? err.message
          : "Penugasan Asprak gagal diperbarui.",
      );
    } finally {
      setMenyimpan(false);
    }
  }

  function kembaliKeDetailPraktikum() {
    router.replace({
      pathname: "/aslab/detail-praktikum",
      params: { praktikumId, praktikumNama },
    });
  }

  // =========================
  // RENDER
  // =========================

  if (loadingData && loading) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={styles.container}>
        <HeaderPages
          title="Detail Kelas"
          onBackPress={kembaliKeDetailPraktikum}
        />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={WARNA.primary} />
          <Text style={styles.loadingText}>Memuat detail kelas...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.container}>
      <HeaderPages
        title="Detail Kelas"
        onBackPress={kembaliKeDetailPraktikum}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* RINGKASAN */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>
            {praktikumNama} {kelasNama}
          </Text>
          <Text style={styles.summaryDescription}>{namaLaboratorium}</Text>

          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>PRAKTIKAN AKTIF</Text>
              <Text style={styles.summaryValue}>{pesertaAktif.length}</Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>ASPRAK</Text>
              <Text style={styles.summaryValue}>{asistenUids.length}</Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>SESI AKTIF</Text>
              <Text style={styles.summaryValue}>
                {jumlahSesiAktif}/{jumlahJadwalAktif}
              </Text>
            </View>
          </View>
        </View>

        <Pressable
          style={styles.jadwalButton}
          onPress={() =>
            router.push({
              pathname: "/aslab/jadwal-kelas",
              params: {
                kelasId,
                kelasNama,
                praktikumId,
                praktikumNama,
              },
            })
          }
        >
          <Text style={styles.jadwalButtonText}>Kelola Jadwal Kelas</Text>
        </Pressable>

        {/* TAB FILTER */}
        <FilterChips
          options={
            [
              {
                id: "praktikan",
                label: `Praktikan`,
              },
              { id: "asprak", label: `Asprak` },
            ] as const
          }
          selected={tabAktif}
          onSelect={setTabAktif}
        />

        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* TAB PRAKTIKAN */}
        {tabAktif === "praktikan" && (
          <>
            <HeaderDaftar
              title="Daftar Praktikan"
              resultCount={pesertaTersaring.length}
              searchPlaceholder="Cari nama atau NIM praktikan..."
              searchValue={pencarian}
              onSearchChange={setPencarian}
              onAddPress={() => {
                setPraktikanTerpilih([]);
                setPencarianPraktikan("");
                setModalTambah(true);
              }}
              actionLabel="+ Tambah Praktikan"
            />

            {loading ? (
              <ActivityIndicator color={WARNA.primary} />
            ) : pesertaTersaring.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>○</Text>
                <Text style={styles.emptyTitle}>Belum ada praktikan</Text>
                <Text style={styles.emptyDescription}>
                  Tambahkan praktikan ke kelas ini untuk mulai mengelola
                  anggota.
                </Text>
              </View>
            ) : (
              pesertaTersaring.map((peserta) => (
                <View key={peserta.uid} style={styles.memberCard}>
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>
                      {peserta.nama || "Tanpa nama"}
                    </Text>

                    <Text style={styles.memberSub}>
                      {peserta.nim ||
                        nimPraktikanByUid.get(peserta.uid) ||
                        peserta.uid}
                    </Text>
                  </View>

                  <View style={styles.memberActions}>
                    <Pressable
                      style={({ pressed }) => [
                        styles.moveButton,
                        pressed && globalStyles.buttonPressed,
                      ]}
                      onPress={() => bukaModalPindah(peserta)}
                    >
                      <Text style={styles.moveButtonText}>Pindah</Text>
                    </Pressable>

                    <Pressable
                      style={({ pressed }) => [
                        styles.removeButton,
                        pressed && globalStyles.buttonPressed,
                      ]}
                      onPress={() => handleKeluarkanPeserta(peserta)}
                    >
                      <Text style={styles.removeButtonText}>Nonaktifkan</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {/* TAB ASPRAK */}
        {tabAktif === "asprak" && (
          <>
            <HeaderDaftar
              title="Daftar Asisten"
              resultCount={asistenTerpilihTersaring.length}
              searchPlaceholder="Cari nama, NIM, atau email asisten..."
              searchValue={pencarianAsprakTerpilih}
              onSearchChange={setPencarianAsprakTerpilih}
              onAddPress={bukaModalTambahAsprak}
              actionLabel="+ Tambah Asisten"
            />

            {loadingData ? (
              <ActivityIndicator color={WARNA.primary} />
            ) : asistenTerpilihTersaring.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  {asistenUids.length === 0
                    ? "Belum ada asisten"
                    : "Asisten tidak ditemukan"}
                </Text>
                <Text style={styles.emptyDescription}>
                  {asistenUids.length === 0
                    ? "Tambahkan asisten yang bertugas di kelas ini."
                    : "Coba kata kunci pencarian yang berbeda."}
                </Text>
              </View>
            ) : (
              asistenTerpilihTersaring.map((asprak) => (
                <View key={asprak.uid} style={styles.memberCard}>
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>{asprak.nama}</Text>
                    <Text style={styles.memberSub}>
                      {asprak.nim || asprak.email || asprak.uid}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* MODAL TAMBAH PRAKTIKAN */}
      <Modal
        visible={modalTambah}
        transparent
        animationType="slide"
        onRequestClose={() => setModalTambah(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.eyebrow}>KELOLA ANGGOTA</Text>
                <Text style={styles.modalTitle}>Tambah Praktikan</Text>
              </View>

              <Pressable
                onPress={() => setModalTambah(false)}
                disabled={menyimpan}
                style={styles.closeButton}
              >
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.helperText}>
              Pilih praktikan yang akan dimasukkan ke kelas ini.
            </Text>

            <View style={styles.selectedCountContainer}>
              <Text style={styles.selectedCount}>
                {praktikanTerpilih.length} praktikan dipilih
              </Text>
            </View>

            <TextInput
              style={[styles.searchInput, { marginBottom: 10 }]}
              placeholder="Cari nama, NIM, atau email praktikan..."
              placeholderTextColor={WARNA.textMuted}
              value={pencarianPraktikan}
              onChangeText={setPencarianPraktikan}
            />

            <ScrollView
              style={styles.modalList}
              keyboardShouldPersistTaps="handled"
            >
              {praktikanTersediaTersaring.length === 0 ? (
                <Text style={styles.emptyDescription}>
                  {praktikanTersedia.length === 0
                    ? "Tidak ada praktikan yang tersedia untuk ditambahkan."
                    : "Tidak ada praktikan yang sesuai pencarian."}
                </Text>
              ) : (
                praktikanTersediaTersaring.map((user) => {
                  const selected = praktikanTerpilih.includes(user.uid);

                  return (
                    <Pressable
                      key={user.uid}
                      style={({ pressed }) => [
                        styles.memberCard,
                        selected && styles.memberCardSelected,
                        pressed && globalStyles.buttonPressed,
                      ]}
                      onPress={() => togglePraktikan(user.uid)}
                    >
                      <View style={styles.memberInfo}>
                        <Text style={styles.memberName}>{user.nama}</Text>

                        <Text style={styles.memberSub}>
                          {user.nim || user.email || user.uid}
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
            </ScrollView>

            <Pressable
              style={({ pressed }) => [
                styles.primaryButton,
                menyimpan && styles.disabledButton,
                pressed && !menyimpan && globalStyles.buttonPressed,
              ]}
              onPress={handleTambahPraktikan}
              disabled={menyimpan}
            >
              {menyimpan ? (
                <ActivityIndicator color={WARNA.surface} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Tambahkan Praktikan
                </Text>
              )}
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.cancelButton,
                pressed && globalStyles.buttonPressed,
              ]}
              onPress={() => setModalTambah(false)}
              disabled={menyimpan}
            >
              <Text style={styles.cancelButtonText}>Batal</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* MODAL TAMBAH ASISTEN */}
      <Modal
        visible={modalTambahAsprak}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!menyimpan) setModalTambahAsprak(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.eyebrow}>KELOLA ANGGOTA</Text>
                <Text style={styles.modalTitle}>Tambah Asisten</Text>
              </View>

              <Pressable
                onPress={() => setModalTambahAsprak(false)}
                disabled={menyimpan}
                style={styles.closeButton}
              >
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.helperText}>
              Pilih asisten yang ditugaskan pada kelas ini.
            </Text>

            <View style={styles.selectedCountContainer}>
              <Text style={styles.selectedCount}>
                {asistenUidsDraft.length} asisten dipilih
              </Text>
            </View>

            <TextInput
              style={[styles.searchInput, { marginBottom: 10 }]}
              placeholder="Cari nama, NIM, atau email asisten..."
              placeholderTextColor={WARNA.textMuted}
              value={pencarianAsprak}
              onChangeText={setPencarianAsprak}
            />

            <ScrollView
              style={styles.modalList}
              keyboardShouldPersistTaps="handled"
            >
              {asprakTersaring.length === 0 ? (
                <Text style={styles.emptyDescription}>
                  {daftarAsprak.length === 0
                    ? "Belum ada akun asisten yang ditemukan."
                    : "Tidak ada asisten yang sesuai pencarian."}
                </Text>
              ) : (
                asprakTersaring.map((asprak) => {
                  const selected = asistenUidsDraft.includes(asprak.uid);

                  return (
                    <Pressable
                      key={asprak.uid}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      style={({ pressed }) => [
                        styles.memberCard,
                        selected && styles.memberCardSelected,
                        pressed && globalStyles.buttonPressed,
                      ]}
                      onPress={() => toggleAsprakDraft(asprak.uid)}
                    >
                      <View style={styles.memberInfo}>
                        <Text style={styles.memberName}>{asprak.nama}</Text>
                        <Text style={styles.memberSub}>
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
            </ScrollView>

            <Pressable
              style={({ pressed }) => [
                styles.primaryButton,
                menyimpan && styles.disabledButton,
                pressed && !menyimpan && globalStyles.buttonPressed,
              ]}
              onPress={handleSimpanAsprak}
              disabled={menyimpan}
            >
              {menyimpan ? (
                <ActivityIndicator color={WARNA.surface} />
              ) : (
                <Text style={styles.primaryButtonText}>Simpan Asisten</Text>
              )}
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.cancelButton,
                pressed && globalStyles.buttonPressed,
              ]}
              onPress={() => setModalTambahAsprak(false)}
              disabled={menyimpan}
            >
              <Text style={styles.cancelButtonText}>Batal</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* MODAL PINDAH KELAS */}
      <Modal
        visible={modalPindah}
        transparent
        animationType="slide"
        onRequestClose={() => setModalPindah(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.eyebrow}>KELOLA ANGGOTA</Text>
                <Text style={styles.modalTitle}>Pindahkan Praktikan</Text>
              </View>

              <Pressable
                onPress={() => setModalPindah(false)}
                style={styles.closeButton}
              >
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.helperText}>
              Praktikan: {pesertaDipindahkan?.nama}
            </Text>

            <Text style={styles.fieldLabel}>Pilih Kelas Tujuan</Text>

            <ScrollView style={styles.modalList}>
              {kelasTujuan.map((kelas) => {
                const selected = kelasTujuanId === kelas.id;

                return (
                  <Pressable
                    key={kelas.id}
                    style={({ pressed }) => [
                      styles.memberCard,
                      selected && styles.memberCardSelected,
                      pressed && globalStyles.buttonPressed,
                    ]}
                    onPress={() => setKelasTujuanId(kelas.id)}
                  >
                    <View style={styles.memberInfo}>
                      <Text style={styles.memberName}>{kelas.nama}</Text>
                    </View>

                    <View
                      style={[styles.radio, selected && styles.radioSelected]}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              style={({ pressed }) => [
                styles.primaryButton,
                menyimpan && styles.disabledButton,
                pressed && !menyimpan && globalStyles.buttonPressed,
              ]}
              onPress={handlePindahKelas}
              disabled={menyimpan}
            >
              {menyimpan ? (
                <ActivityIndicator color={WARNA.surface} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Lanjutkan Pindah Kelas
                </Text>
              )}
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.cancelButton,
                pressed && globalStyles.buttonPressed,
              ]}
              onPress={() => setModalPindah(false)}
              disabled={menyimpan}
            >
              <Text style={styles.cancelButtonText}>Batal</Text>
            </Pressable>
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

  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: WARNA.bg,
  },

  loadingText: {
    marginTop: 12,
    color: WARNA.textMuted,
    fontSize: 13,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 16,
    backgroundColor: WARNA.bg,
    borderBottomWidth: 1,
    borderBottomColor: WARNA.border,
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: WARNA.surface,
    borderWidth: 1,
    borderColor: WARNA.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  jadwalButton: {
    backgroundColor: WARNA.highlight,
    padding: 13,
    borderRadius: 10,
    alignItems: "center",
  },
  jadwalButtonText: {
    color: WARNA.text,
    fontWeight: "700",
    fontSize: 14,
  },

  backText: {
    fontSize: 30,
    lineHeight: 34,
    color: WARNA.text,
    marginTop: -3,
  },

  eyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: WARNA.primary,
    marginBottom: 5,
  },

  headerTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: WARNA.text,
  },

  headerSubtitle: {
    fontSize: 12,
    color: WARNA.textMuted,
    marginTop: 3,
  },

  content: {
    padding: 24,
    paddingBottom: 45,
    gap: 12,
  },

  summaryCard: {
    backgroundColor: WARNA.text,
    padding: 20,
    borderRadius: 18,
  },

  summaryTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: WARNA.surface,
  },

  summaryDescription: {
    fontSize: 12,
    color: WARNA.textLight,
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
    borderTopColor: WARNA.bar,
  },

  summaryItem: {
    alignItems: "center",
    flex: 1,
    minWidth: 0,
  },

  summaryDivider: {
    width: 1,
    height: 34,
    backgroundColor: WARNA.bar,
  },

  summaryLabel: {
    fontSize: 9,
    color: WARNA.textLight,
    marginTop: 4,
    fontWeight: "600",
    textAlign: "center",
  },

  summaryValue: {
    color: WARNA.surface,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 6,
    marginBottom: 4,
  },

  tabContainer: {
    flexDirection: "row",
    backgroundColor: WARNA.soft,
    borderRadius: 13,
    padding: 5,
    borderWidth: 1,
    borderColor: WARNA.border,
  },

  tabButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 12,
    borderRadius: 10,
  },

  tabActive: {
    backgroundColor: WARNA.text,
  },

  tabText: {
    fontSize: 13,
    color: WARNA.textMuted,
    fontWeight: "700",
  },

  tabCount: {
    fontSize: 11,
    color: WARNA.textMuted,
    fontWeight: "800",
  },

  tabTextActive: {
    color: WARNA.surface,
  },

  primaryButton: {
    backgroundColor: WARNA.primary,
    borderRadius: 13,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  primaryButtonText: {
    color: WARNA.surface,
    fontSize: 13,
    fontWeight: "800",
  },

  searchInput: {
    backgroundColor: WARNA.bg,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 13,
    paddingHorizontal: 15,
    paddingVertical: 13,
    color: WARNA.text,
    fontSize: 13,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 3,
    marginBottom: 2,
    gap: 8,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: WARNA.text,
  },

  sectionSubtitle: {
    fontSize: 11,
    color: WARNA.textMuted,
    marginTop: 3,
  },

  countBadge: {
    backgroundColor: WARNA.surface,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: WARNA.border,
  },

  countBadgeText: {
    color: WARNA.text,
    fontSize: 10,
    fontWeight: "800",
  },

  memberCard: {
    backgroundColor: WARNA.bg,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 15,
    padding: 15,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  memberCardSelected: {
    backgroundColor: WARNA.surface,
    borderColor: WARNA.accent,
  },

  memberInfo: {
    flex: 1,
    marginRight: 10,
  },

  memberName: {
    color: WARNA.text,
    fontSize: 13,
    fontWeight: "800",
  },

  memberSub: {
    color: WARNA.textMuted,
    fontSize: 11,
    marginTop: 5,
  },

  activeBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: WARNA.successSoft,
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 5,
    marginTop: 9,
  },

  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: WARNA.success,
  },

  activeBadgeText: {
    color: WARNA.success,
    fontSize: 10,
    fontWeight: "800",
  },

  memberActions: {
    alignItems: "flex-end",
    gap: 7,
  },

  moveButton: {
    backgroundColor: WARNA.surface,
    borderWidth: 1,
    borderColor: WARNA.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },

  moveButtonText: {
    color: WARNA.text,
    fontSize: 10,
    fontWeight: "800",
  },

  removeButton: {
    backgroundColor: WARNA.dangerSoft,
    borderWidth: 1,
    borderColor: WARNA.dangerSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },

  removeButtonText: {
    color: WARNA.danger,
    fontSize: 10,
    fontWeight: "800",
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

  checkboxCheck: {
    color: WARNA.surface,
    fontWeight: "800",
    fontSize: 14,
  },

  selectedLabel: {
    color: WARNA.success,
    fontSize: 10,
    fontWeight: "700",
    marginTop: 6,
  },

  helperText: {
    color: WARNA.textMuted,
    fontSize: 12,
    lineHeight: 19,
    marginBottom: 10,
  },

  selectedCountContainer: {
    backgroundColor: WARNA.surface,
    padding: 11,
    borderRadius: 10,
    marginBottom: 12,
  },

  selectedCount: {
    color: WARNA.primary,
    fontWeight: "800",
    fontSize: 12,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: WARNA.scrim,
    justifyContent: "flex-end",
  },

  modalContent: {
    backgroundColor: WARNA.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 28,
    maxHeight: "88%",
  },

  modalHandle: {
    width: 42,
    height: 4,
    borderRadius: 5,
    backgroundColor: WARNA.border,
    alignSelf: "center",
    marginBottom: 18,
  },

  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },

  modalTitle: {
    color: WARNA.text,
    fontSize: 18,
    fontWeight: "800",
  },

  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: WARNA.soft,
    alignItems: "center",
    justifyContent: "center",
  },

  closeText: {
    fontSize: 15,
    color: WARNA.textMuted,
    fontWeight: "700",
  },

  modalList: {
    maxHeight: 350,
  },

  cancelButton: {
    backgroundColor: WARNA.soft,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 8,
  },

  cancelButtonText: {
    color: WARNA.text,
    fontSize: 13,
    fontWeight: "800",
  },

  fieldLabel: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 10,
  },

  radio: {
    width: 21,
    height: 21,
    borderWidth: 1.5,
    borderColor: WARNA.border,
    borderRadius: 11,
  },

  radioSelected: {
    borderWidth: 6,
    borderColor: WARNA.primary,
  },

  emptyCard: {
    backgroundColor: WARNA.bg,
    borderRadius: 15,
    padding: 25,
    alignItems: "center",
    borderWidth: 1,
    borderColor: WARNA.border,
    borderStyle: "dashed",
  },

  emptyIcon: {
    fontSize: 28,
    color: WARNA.accent,
    marginBottom: 8,
  },

  emptyTitle: {
    fontSize: 14,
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

  errorCard: {
    backgroundColor: WARNA.dangerSoft,
    padding: 13,
    borderRadius: 12,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: WARNA.dangerSoft,
  },

  errorText: {
    color: WARNA.danger,
    fontSize: 12,
    fontWeight: "600",
  },

  disabledButton: {
    opacity: 0.6,
  },
});
