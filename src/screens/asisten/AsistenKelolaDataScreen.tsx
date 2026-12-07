import HeaderPages from "@/components/ui/HeaderPages";
import {
  Timestamp,
  query as firestoreQuery,
  where,
} from "@react-native-firebase/firestore";
import { router, useLocalSearchParams } from "expo-router";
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
import HeaderPages from '@/components/ui/HeaderPages';
import FilterChips from '@/components/ui/FilterChips';
import { colors, palette } from "../../constants/theme";
import { LABORATORIUM_TETAP } from "../../data/lokasi";
import {
  JadwalDateTimeField,
  JadwalDateTimePicker,
} from "../../components/jadwal/JadwalDateTimePicker";
import SesiCard from "../../components/sesi/SesiCard";
import FilterChips from "../../components/ui/FilterChips";
import type { DataSesi, FilterSesi } from "../../components/sesi/types";
import { colors, palette } from "../../constants/theme";
import type {
  JadwalDoc,
  KelasDoc,
  PraktikumDoc,
} from "../../data/firestoreType";
import { LABORATORIUM_TETAP } from "../../data/lokasi";
import { useAuth } from "../../hooks/useAuth";
import { kirimNotifikasi } from "../../services/backend";
import {
  firestoreRefs,
  listenCollection,
  readCollection,
  updateDocument,
} from "../../services/firebase/firestore";
import { validasiJadwal } from "../../services/validasi/jadwal";
import { rentangJadwalJakarta } from "../../services/validasi/sesi";
import { useAsistenWorkflowStore } from "./AsistenWorkflowStore";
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

type JadwalDraft = {
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
};

type PickerType = "tanggal" | "jamMulai" | "jamSelesai" | "lokasi" | null;

const OPSI_FILTER_JADWAL = [
  { id: "belum_dibuka", label: "Belum dibuka" },
  { id: "ditutup", label: "Ditutup" },
] as const;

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
  if (code === "unknown" && error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return `Operasi Firestore gagal (${code}).`;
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
  const { jadwalKelasId: jadwalKelasIdParam } = useLocalSearchParams<{
    jadwalKelasId?: string | string[];
  }>();
  const requestedJadwalKelasId = Array.isArray(jadwalKelasIdParam)
    ? jadwalKelasIdParam[0]
    : jadwalKelasIdParam;
  const { sesi: sesiAsisten, jadwalSiap } = useAsistenWorkflowStore();
  const uid = user?.uid;

  // Asprak tidak memiliki izin list /users; data peserta kelas sudah menyimpan nama & nim.
  const {
    petaByUid,
    loading: loadingPraktikan,
    error: errorPraktikan,
  } = useDaftarPraktikan(false);

  const praktikum: PraktikumData[] = [];
  const [kelas, setKelas] = useState<KelasData[]>([]);
  const [jadwal, setJadwal] = useState<JadwalData[]>([]);
  const [pesertaByKelas, setPesertaByKelas] = useState<
    Record<string, PesertaData[]>
  >({});

  const [loading, setLoading] = useState(true);
  const memuatData = role === "asprak" && Boolean(uid) && loading;
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const [selectedKelasId, setSelectedKelasId] = useState<string | null>(null);
  const [pesertaOpen, setPesertaOpen] = useState(false);
  const [selectedJadwalKelasIdState, setSelectedJadwalKelasId] = useState<
    string | null
  >(requestedJadwalKelasId ?? null);
  const selectedJadwalKelasId =
    requestedJadwalKelasId ?? selectedJadwalKelasIdState;
  const [filterJadwal, setFilterJadwal] = useState<FilterSesi>("belum_dibuka");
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

  // Asprak hanya membaca kelas yang ditugaskan kepadanya.
  useEffect(() => {
    if (role !== "asprak" || !uid) {
      return undefined;
    }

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
              Array.isArray(item.asistenUids) && item.asistenUids.includes(uid),
          )
        : [],
    [kelas, uid],
  );

  const kelasSayaIds = useMemo(
    () => new Set(kelasSaya.map((item) => item.id)),
    [kelasSaya],
  );

  const kelasSayaIdKey = useMemo(
    () =>
      kelasSaya
        .map((item) => item.id)
        .sort()
        .join(","),
    [kelasSaya],
  );
  useEffect(() => {
    if (!kelasSayaIdKey) {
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
  const selectedJadwalKelas =
    kelasSaya.find((item) => item.id === selectedJadwalKelasId) ?? null;
  const jadwalKelasTerpilih = jadwalSaya.filter(
    (item) => item.kelasId === selectedJadwalKelasId,
  );
  const sesiDitutup = sesiAsisten
    .filter(
      (item) =>
        item.status === "ditutup" && item.kelasId === selectedJadwalKelasId,
    )
    .sort(
      (a, b) =>
        b.tanggal.localeCompare(a.tanggal) ||
        b.jamMulai.localeCompare(a.jamMulai),
    );
  const jadwalBelumDibuka = jadwalKelasTerpilih.filter((item) => {
    const sesiTerkait = sesiAsisten.find((sesi) => sesi.jadwalId === item.id);
    return sesiTerkait ? sesiTerkait.status === "belum_dibuka" : item.aktif;
  });

  const pesertaTerpilih = useMemo(
    () =>
      [
        ...(selectedKelasId ? (pesertaByKelas[selectedKelasId] ?? []) : []),
      ].sort((a, b) => {
        const namaA = petaByUid.get(a.uid)?.nama ?? a.nama;
        const namaB = petaByUid.get(b.uid)?.nama ?? b.nama;
        return namaA.localeCompare(namaB, "id-ID");
      }),
    [pesertaByKelas, selectedKelasId, petaByUid],
  );

  const query = search.trim().toLocaleLowerCase("id-ID");

  function namaPraktikum(praktikumId: string) {
    return (
      praktikum.find((item) => item.id === praktikumId)?.nama ?? "Praktikum"
    );
  }

  function jumlahPeserta(kelasId: string) {
    return (pesertaByKelas[kelasId] ?? []).filter((item) => item.aktif).length;
  }

  const kelasFiltered = kelasSaya.filter((item) =>
    `${item.nama} ${namaPraktikum(item.praktikumId)}`
      .toLocaleLowerCase("id-ID")
      .includes(query),
  );

  const jadwalFiltered = jadwalBelumDibuka.filter((item) =>
    `${item.tanggal} ${item.lokasi} ${item.pertemuanKe}`
      .toLocaleLowerCase("id-ID")
      .includes(query),
  );
  const sesiDitutupFiltered = sesiDitutup.filter((item) =>
    `${item.praktikum} ${item.pertemuanKe} ${item.kelas} ${item.tanggal} ${item.lab}`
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

  function bukaJadwalKelas(kelasId: string) {
    setSearch("");
    setFeedback("");
    setSelectedJadwalKelasId(kelasId);
    router.setParams({ jadwalKelasId: kelasId });
  }

  function kembaliDariJadwal() {
    setSearch("");
    setFeedback("");
    setSelectedJadwalKelasId(null);
    router.setParams({ jadwalKelasId: undefined });
  }

  function bukaRekapSesi(sesiId: string) {
    if (!selectedJadwalKelasId) return;
    router.push({
      pathname: "/asisten/rekap-sesi",
      params: {
        sesiId,
        returnTo: "kelola-jadwal",
        returnKelasId: selectedJadwalKelasId,
      },
    });
  }

  function bukaEditJadwal(item: JadwalData) {
    setEditingJadwal(item);
    setPicker(null);
    setDraft({
      tanggal: item.tanggal,
      jamMulai: item.jamMulai,
      jamSelesai: item.jamSelesai,
      lokasi: item.lokasi,
    });
    setFormError("");
  }

  function tutupEditJadwal() {
    setPicker(null);
    setEditingJadwal(null);
  }

  function ubahDraft(field: keyof JadwalDraft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
  }

  function konfirmasiPemilihTanggalWaktu(value: string) {
    if (
      picker === "tanggal" ||
      picker === "jamMulai" ||
      picker === "jamSelesai"
    ) {
      ubahDraft(picker, value);
    }
    setPicker(null);
  }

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
      setFormError("Periksa kembali tanggal, rentang jam, dan laboratorium.");
      return;
    }

    try {
      setBusy(true);
      setFormError("");
      const waktuMulaiSaatIni = editingJadwal.mulaiAt?.toDate();
      if (!waktuMulaiSaatIni)
        throw new Error(
          "Waktu jadwal belum tersinkron. Muat ulang atau hubungi Aslab.",
        );
      if (waktuMulaiSaatIni.getTime() <= Date.now())
        throw new Error("Jadwal yang sudah dimulai tidak dapat diubah.");

      const kelasUntukValidasi = await Promise.all(
        kelasSaya.map(async (kelasItem) => {
          const peserta = await readCollection(
            firestoreRefs.peserta(kelasItem.id),
          );
          return {
            id: kelasItem.id,
            praktikumId: kelasItem.praktikumId,
            labId: kelasItem.labId,
            asistenUids: kelasItem.asistenUids,
            praktikanUidsAktif: peserta
              .filter((item) => item.aktif)
              .map((item) => item.uid),
            aktif: kelasItem.aktif,
          };
        }),
      );
      const jadwalUntukValidasi = (
        await Promise.all(
          kelasSaya.map((kelasItem) =>
            readCollection(
              firestoreQuery(
                firestoreRefs.jadwal(),
                where("kelasId", "==", kelasItem.id),
              ),
            ),
          ),
        )
      ).flat();
      const kelasTarget = kelasUntukValidasi.find(
        (item) => item.id === editingJadwal.kelasId,
      );
      if (!kelasTarget)
        throw new Error("Kelas jadwal tidak dapat diverifikasi.");
      if (!kelasTarget.aktif)
        throw new Error("Jadwal tidak dapat diubah pada kelas nonaktif.");

      validasiJadwal({
        jadwal: {
          id: editingJadwal.id,
          kelasId: editingJadwal.kelasId,
          pertemuanKe: editingJadwal.pertemuanKe,
          tanggal,
          jamMulai,
          jamSelesai,
        },
        kelas: kelasTarget,
        jadwalAktif: jadwalUntukValidasi,
        kelasTerkait: kelasUntukValidasi,
        sekarang: new Date(),
      });
      const rentang = rentangJadwalJakarta({ tanggal, jamMulai, jamSelesai });
      if (!rentang)
        throw new Error("Tanggal atau rentang jam jadwal tidak valid.");

      await updateDocument(firestoreRefs.jadwalDoc(editingJadwal.id), {
        tanggal,
        jamMulai,
        jamSelesai,
        mulaiAt: Timestamp.fromDate(rentang.mulai),
        selesaiAt: Timestamp.fromDate(rentang.selesai),
        lokasi: lokasi.trim(),
      });
      await kirimNotifikasi("jadwal_berubah", editingJadwal.id);
      setPicker(null);
      setEditingJadwal(null);
      setFeedback("Jadwal berhasil diperbarui.");
    } catch (reason) {
      setFormError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  function kembali() {
    if (selectedJadwalKelasId) {
      kembaliDariJadwal();
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/asisten/beranda");
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.pageHeader}>
          <HeaderPages
            title={
              selectedJadwalKelas
                ? `Jadwal ${namaPraktikum(selectedJadwalKelas.praktikumId)} ${selectedJadwalKelas.nama}`
                : "Kelas yang Diampu"
            }
            onBackPress={kembali}
          />
        </View>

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

        <TextInput
          accessibilityLabel={
            selectedJadwalKelas ? "Cari jadwal" : "Cari kelas"
          }
          value={search}
          onChangeText={setSearch}
          placeholder={selectedJadwalKelas ? "Cari jadwal..." : "Cari kelas..."}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        {memuatData ? (
          <View style={styles.state}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.helper}>Memuat data...</Text>
          </View>
        ) : selectedJadwalKelas ? (
          <>
            <View style={styles.filterContainer}>
              <FilterChips
                options={OPSI_FILTER_JADWAL}
                selected={filterJadwal}
                onSelect={setFilterJadwal}
              />
            </View>
            <View style={styles.scheduleList}>
              {filterJadwal === "belum_dibuka" ? (
                jadwalFiltered.length ? (
                  jadwalFiltered.map((item) => {
                    const sesiTerkait = sesiAsisten.find(
                      (sesi) => sesi.jadwalId === item.id,
                    );
                    const dataSesi: DataSesi = sesiTerkait ?? {
                      id: item.id,
                      pertemuanKe: item.pertemuanKe,
                      kelas: selectedJadwalKelas.nama,
                      lab: item.lokasi,
                      tanggal: item.tanggal,
                      jamMulai: item.jamMulai,
                      jamSelesai: item.jamSelesai,
                      status: "belum_dibuka",
                    };
                    const jadwalContext = jadwalSiap.find(
                      (jadwalItem) => jadwalItem.id === item.id,
                    );

                    return (
                      <SesiCard
                        key={item.id}
                        variant="asprak"
                        sesi={dataSesi}
                        namaPraktikum={
                          sesiTerkait?.praktikum ??
                          jadwalContext?.praktikum ??
                          namaPraktikum(selectedJadwalKelas.praktikumId)
                        }
                        footer={
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => bukaEditJadwal(item)}
                            style={styles.secondaryButton}
                          >
                            <Text style={styles.secondaryButtonText}>
                              Kelola Jadwal
                            </Text>
                          </Pressable>
                        }
                      />
                    );
                  })
                ) : (
                  <EmptyState text="Belum ada jadwal yang belum dibuka." />
                )
              ) : sesiDitutupFiltered.length ? (
                sesiDitutupFiltered.map((item) => (
                  <SesiCard
                    key={item.id}
                    variant="asprak"
                    sesi={item}
                    namaPraktikum={item.praktikum}
                    footer={
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => bukaRekapSesi(item.id)}
                        style={styles.secondaryButton}
                      >
                        <Text style={styles.secondaryButtonText}>Rekap Sesi</Text>
                      </Pressable>
                    }
                  />
                ))
              ) : (
                <EmptyState text="Belum ada sesi yang ditutup untuk kelas ini." />
              )}
            </View>
          </>
        ) : kelasFiltered.length ? (
          kelasFiltered.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>
                    {namaPraktikum(item.praktikumId)} - Kelas {item.nama}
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

              <View style={styles.actionRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => bukaPeserta(item.id)}
                  style={[styles.secondaryButton, styles.actionButton]}
                >
                  <Text style={styles.secondaryButtonText}>Lihat Praktikan</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => bukaJadwalKelas(item.id)}
                  style={[styles.primaryButton, styles.actionButton]}
                >
                  <Text style={styles.primaryButtonText}>Lihat Jadwal</Text>
                </Pressable>
              </View>
            </View>
          ))
        ) : (
          <EmptyState text="Belum ada kelas yang ditugaskan kepadamu." />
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
              {selectedKelas ? namaPraktikum(selectedKelas.praktikumId) : ""}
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
                            {(profil?.nim ?? item.nim)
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

      <Modal
        visible={!!editingJadwal}
        transparent
        animationType="slide"
        onRequestClose={tutupEditJadwal}
      >
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.eyebrow}>KELOLA JADWAL</Text>
            <Text style={styles.modalTitle}>
              Pertemuan {editingJadwal?.pertemuanKe ?? ""}
            </Text>
            <Text style={[styles.helper, styles.modalSubtitle]}>
              {selectedJadwalKelas
                ? `${namaPraktikum(selectedJadwalKelas.praktikumId)} ${selectedJadwalKelas.nama}`
                : "-"}
            </Text>
            <ScrollView contentContainerStyle={styles.form} nestedScrollEnabled>
              <View style={styles.field}>
                <JadwalDateTimeField
                  label="Tanggal"
                  mode="tanggal"
                  value={draft.tanggal}
                  placeholder="Pilih tanggal"
                  onPress={() => setPicker("tanggal")}
                />
              </View>
              <JadwalDateTimePicker
                visible={picker === "tanggal"}
                mode="tanggal"
                value={draft.tanggal}
                onClose={() => setPicker(null)}
                onConfirm={konfirmasiPemilihTanggalWaktu}
              />
              <View style={styles.field}>
                <JadwalDateTimeField
                  label="Jam mulai"
                  mode="waktu"
                  value={draft.jamMulai}
                  placeholder="Pilih jam mulai"
                  onPress={() => setPicker("jamMulai")}
                />
              </View>
              <JadwalDateTimePicker
                visible={picker === "jamMulai"}
                mode="waktu"
                value={draft.jamMulai}
                onClose={() => setPicker(null)}
                onConfirm={konfirmasiPemilihTanggalWaktu}
              />
              <View style={styles.field}>
                <JadwalDateTimeField
                  label="Jam selesai"
                  mode="waktu"
                  value={draft.jamSelesai}
                  placeholder="Pilih jam selesai"
                  onPress={() => setPicker("jamSelesai")}
                />
              </View>
              <JadwalDateTimePicker
                visible={picker === "jamSelesai"}
                mode="waktu"
                value={draft.jamSelesai}
                onClose={() => setPicker(null)}
                onConfirm={konfirmasiPemilihTanggalWaktu}
              />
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
              <View accessibilityRole="alert" style={styles.formErrorBanner}>
                <Text style={styles.formErrorBannerText}>
                  {formError}
                </Text>
              </View>
            ) : null}
            <View style={styles.inline}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={tutupEditJadwal}
                style={[styles.modalButton, styles.cancelButton]}
              >
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy || picker !== null}
                onPress={simpanPerubahanJadwal}
                style={[
                  styles.modalButton,
                  styles.saveButton,
                  (busy || picker !== null) && styles.disabledButton,
                ]}
              >
                <Text style={styles.primaryButtonText}>
                  {busy ? "Menyimpan..." : "Simpan"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={picker === "lokasi"}
        transparent
        animationType="fade"
        onRequestClose={() => setPicker(null)}
      >
        <View style={styles.overlay}>
          <View style={styles.pickerModal}>
            <View style={styles.pickerHeader}>
              <Text style={styles.modalTitle}>Pilih laboratorium</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup pemilih laboratorium"
                onPress={() => setPicker(null)}
              >
                <Text style={styles.pickerClose}>✕</Text>
              </Pressable>
            </View>
            <View style={styles.pickerOptions}>
              {LABORATORIUM_TETAP.map((lab) => (
                <Pressable
                  key={lab.id}
                  style={[
                    styles.pickerOption,
                    draft.lokasi === lab.nama && styles.pickerOptionSelected,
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
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 },
  pageHeader: { marginBottom: 18 },
  eyebrow: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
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
  filterContainer: { marginBottom: 10 },
  scheduleList: { gap: 10 },
  card: {
    padding: 14,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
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
  badgeActive: { backgroundColor: palette.green[95], color: palette.green[50] },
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
  actionRow: {
    flexDirection: "row",
    gap: 8,
  },
  actionButton: {
    flex: 1,
  },
  primaryButton: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  primaryButtonText: {
    color: colors.bg,
    fontSize: 12,
    fontWeight: "800",
  },
  secondaryButton: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
    borderColor: colors.primary,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  disabledButton: {
    opacity: 0.5,
  },
  state: {
    alignItems: "center",
    padding: 32,
    backgroundColor: colors.bg,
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
  formErrorBanner: {
    marginTop: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: palette.pink[95],
    borderWidth: 1,
    borderColor: palette.pink[80],
  },
  formErrorBannerText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 18,
  },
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
    backgroundColor: colors.bg,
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
  pickerOptions: { gap: 7 },
  pickerOption: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: colors.bg,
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
