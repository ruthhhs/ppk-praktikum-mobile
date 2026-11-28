
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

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
} from 'react-native';

import type {
  KelasDoc,
  WithId,
} from '../../data/firestoreType';

import type {
  UserProfile,
} from '../../data/types';

import {
  LABORATORIUM_TETAP,
} from '../../data/lokasi';

import {
  pantauKelasPraktikum,
  pantauDaftarAsprak,
  tambahKelas,
  ubahKelas,
  ubahStatusKelas,
} from '../../services/aslab/kelasService';

type Props = {
  praktikumId: string;
  praktikumNama: string;
};

type FilterStatus = 'semua' | 'aktif' | 'nonaktif';

const COLORS = {
  primary: '#496C91',
  primaryLight: '#EAF1F8',
  background: '#F7F8FA',
  white: '#FFFFFF',
  text: '#263238',
  secondary: '#718096',
  border: '#E2E8F0',
  success: '#27845B',
  successLight: '#E8F5EE',
  danger: '#C64B4B',
  dangerLight: '#FCECEC',
  disabled: '#A0AEC0',
};

export default function DetailPraktikumScreen({
  praktikumId,
  praktikumNama,
}: Props) {
  // =========================
  // STATE DATA
  // =========================

  const [kelasList, setKelasList] = useState<WithId<KelasDoc>[]>([]);
  const [daftarAsprak, setDaftarAsprak] = useState<WithId<UserProfile>[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // =========================
  // STATE FILTER
  // =========================

  const [filterStatus, setFilterStatus] =
    useState<FilterStatus>('semua');

  const [kataKunci, setKataKunci] = useState('');

  // =========================
  // STATE MODAL FORM
  // =========================

  const [modalVisible, setModalVisible] = useState(false);
  const [sedangMenyimpan, setSedangMenyimpan] = useState(false);

  const [kelasTerpilih, setKelasTerpilih] =
    useState<WithId<KelasDoc> | null>(null);

  const [namaKelas, setNamaKelas] = useState('');
  const [labId, setLabId] = useState('');
  const [asistenUids, setAsistenUids] = useState<string[]>([]);

  // =========================
  // FIRESTORE LISTENER
  // =========================

  useEffect(() => {
    if (!praktikumId) {
      setError('ID praktikum tidak ditemukan.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const unsubscribeKelas = pantauKelasPraktikum(
      praktikumId,
      (data) => {
        setKelasList(data);
        setLoading(false);
      },
      (err) => {
        console.error('[ERROR KELAS]', err);
        setError(err.message || 'Gagal mengambil data kelas.');
        setLoading(false);
      },
    );

    const unsubscribeAsprak = pantauDaftarAsprak(
      (data) => {
        setDaftarAsprak(data);
      },
      (err) => {
        console.error('[ERROR ASPRAK]', err);
        setError(err.message || 'Gagal mengambil data Asprak.');
      },
    );

    return () => {
      unsubscribeKelas();
      unsubscribeAsprak();
    };
  }, [praktikumId]);

  // =========================
  // FILTER DATA KELAS
  // =========================

  const kelasTersaring = useMemo(() => {
    return kelasList.filter((kelas) => {
      const cocokStatus =
        filterStatus === 'semua' ||
        (filterStatus === 'aktif' && kelas.aktif) ||
        (filterStatus === 'nonaktif' && !kelas.aktif);

      const cocokNama = kelas.nama
        .toLowerCase()
        .includes(kataKunci.toLowerCase());

      return cocokStatus && cocokNama;
    });
  }, [kelasList, filterStatus, kataKunci]);

  const jumlahAktif = kelasList.filter(
    (kelas) => kelas.aktif,
  ).length;

  const jumlahNonaktif = kelasList.filter(
    (kelas) => !kelas.aktif,
  ).length;

  // =========================
  // BUKA FORM TAMBAH
  // =========================

  function bukaFormTambah() {
    setKelasTerpilih(null);
    setNamaKelas('');
    setLabId('');
    setAsistenUids([]);
    setModalVisible(true);
  }

  // =========================
  // BUKA FORM EDIT
  // =========================

  function bukaFormEdit(kelas: WithId<KelasDoc>) {
    setKelasTerpilih(kelas);
    setNamaKelas(kelas.nama);
    setLabId(kelas.labId || '');
    setAsistenUids(kelas.asistenUids || []);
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
      Alert.alert('Validasi', 'Nama kelas wajib diisi.');
      return;
    }

    if (!labId) {
      Alert.alert('Validasi', 'Pilih laboratorium terlebih dahulu.');
      return;
    }

    if (asistenUids.length === 0) {
      Alert.alert('Validasi', 'Pilih minimal satu Asprak.');
      return;
    }

    setSedangMenyimpan(true);

    try {
      if (kelasTerpilih) {
        await ubahKelas(kelasTerpilih.id, {
          nama: namaKelas,
          labId,
          asistenUids,
        });

        Alert.alert('Berhasil', 'Data kelas berhasil diperbarui.');
      } else {
        await tambahKelas({
          praktikumId,
          nama: namaKelas,
          labId,
          asistenUids,
        });

        Alert.alert('Berhasil', 'Kelas baru berhasil ditambahkan.');
      }

      setModalVisible(false);
      setKelasTerpilih(null);
    } catch (err) {
      console.error('[ERROR SIMPAN KELAS]', err);

      Alert.alert(
        'Gagal',
        'Terjadi kesalahan saat menyimpan data kelas.',
      );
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
      statusBaru ? 'Aktifkan Kelas' : 'Nonaktifkan Kelas',
      statusBaru
        ? `Aktifkan kembali kelas ${kelas.nama}?`
        : `Nonaktifkan kelas ${kelas.nama}?`,
      [
        {
          text: 'Batal',
          style: 'cancel',
        },
        {
          text: 'Ya',
          onPress: async () => {
            try {
              await ubahStatusKelas(kelas.id, statusBaru);
            } catch (err) {
              console.error('[ERROR STATUS KELAS]', err);

              Alert.alert(
                'Gagal',
                'Status kelas gagal diperbarui.',
              );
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
    if (!id) return 'Laboratorium belum dipilih';

    const lab = LABORATORIUM_TETAP.find(
      (item) => item.id === id,
    );

    return lab?.nama || 'Laboratorium tidak ditemukan';
  }

  // =========================
  // HELPER NAMA ASPRAK
  // =========================

  function getNamaAsprak(uid: string) {
    const asprak = daftarAsprak.find(
      (item) => item.uid === uid,
    );

    return asprak?.nama || 'Asprak tidak ditemukan';
  }

  // =========================
  // RENDER SCREEN
  // =========================

  return (
    <View style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>

        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Detail Praktikum</Text>
          <Text style={styles.headerSubtitle}>
            {praktikumNama}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* RINGKASAN */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>
            Daftar Kelas
          </Text>

          <Text style={styles.summaryDescription}>
            Kelola kelas, laboratorium, dan Asprak untuk praktikum ini.
          </Text>

          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryNumber}>
                {kelasList.length}
              </Text>
              <Text style={styles.summaryLabel}>
                Total Kelas
              </Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryItem}>
              <Text style={[styles.summaryNumber, { color: COLORS.success }]}>
                {jumlahAktif}
              </Text>
              <Text style={styles.summaryLabel}>
                Aktif
              </Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryItem}>
              <Text style={[styles.summaryNumber, { color: COLORS.danger }]}>
                {jumlahNonaktif}
              </Text>
              <Text style={styles.summaryLabel}>
                Nonaktif
              </Text>
            </View>
          </View>
        </View>

        {/* TOMBOL TAMBAH */}
        <Pressable
          style={styles.addButton}
          onPress={bukaFormTambah}
        >
          <Text style={styles.addButtonText}>
            + Tambah Kelas
          </Text>
        </Pressable>

        {/* PENCARIAN */}
        <TextInput
          style={styles.searchInput}
          placeholder="Cari nama kelas..."
          placeholderTextColor={COLORS.secondary}
          value={kataKunci}
          onChangeText={setKataKunci}
        />

        {/* FILTER */}
        <View style={styles.filterContainer}>
          {([
            ['semua', 'Semua'],
            ['aktif', 'Aktif'],
            ['nonaktif', 'Nonaktif'],
          ] as const).map(([value, label]) => {
            const selected = filterStatus === value;

            return (
              <Pressable
                key={value}
                style={[
                  styles.filterChip,
                  selected && styles.filterChipActive,
                ]}
                onPress={() => setFilterStatus(value)}
              >
                <Text
                  style={[
                    styles.filterText,
                    selected && styles.filterTextActive,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* DAFTAR KELAS */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Kelas Praktikum
          </Text>

          <Text style={styles.sectionCount}>
            {kelasTersaring.length} kelas
          </Text>
        </View>

        {loading ? (
          <View style={styles.centerContent}>
            <ActivityIndicator
              size="large"
              color={COLORS.primary}
            />
            <Text style={styles.loadingText}>
              Memuat data kelas...
            </Text>
          </View>
        ) : error ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              Gagal memuat data
            </Text>
            <Text style={styles.emptyDescription}>
              {error}
            </Text>
          </View>
        ) : kelasTersaring.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              Belum ada kelas
            </Text>
            <Text style={styles.emptyDescription}>
              {kataKunci
                ? 'Tidak ditemukan kelas yang sesuai.'
                : 'Tambahkan kelas untuk praktikum ini.'}
            </Text>
          </View>
        ) : (
          kelasTersaring.map((kelas) => (
            <View
              key={kelas.id}
              style={styles.kelasCard}
            >
              <View style={styles.kelasHeader}>
                <View style={styles.kelasTitleContainer}>
                  <Text style={styles.kelasNama}>
                    {kelas.nama}
                  </Text>

                  <View
                    style={[
                      styles.statusBadge,
                      kelas.aktif
                        ? styles.statusAktif
                        : styles.statusNonaktif,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color: kelas.aktif
                            ? COLORS.success
                            : COLORS.danger,
                        },
                      ]}
                    >
                      {kelas.aktif ? 'Aktif' : 'Nonaktif'}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>
                  Laboratorium
                </Text>
                <Text style={styles.infoValue}>
                  {getNamaLab(kelas.labId)}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>
                  Jumlah Asprak
                </Text>
                <Text style={styles.infoValue}>
                  {kelas.asistenUids?.length || 0} orang
                </Text>
              </View>

              <View style={styles.asprakContainer}>
                <Text style={styles.infoLabel}>
                  Asprak
                </Text>

                {kelas.asistenUids?.length > 0 ? (
                  kelas.asistenUids.map((uid) => (
                    <Text
                      key={uid}
                      style={styles.asprakName}
                    >
                      • {getNamaAsprak(uid)}
                    </Text>
                  ))
                ) : (
                  <Text style={styles.emptyAsprak}>
                    Belum ada Asprak
                  </Text>
                )}
              </View>

              <View style={styles.cardActions}>
                <Pressable
                  style={styles.editButton}
                  onPress={() => bukaFormEdit(kelas)}
                >
                  <Text style={styles.editButtonText}>
                    Edit
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.statusButton,
                    kelas.aktif
                      ? styles.deactivateButton
                      : styles.activateButton,
                  ]}
                  onPress={() => handleUbahStatus(kelas)}
                >
                  <Text
                    style={[
                      styles.statusButtonText,
                      {
                        color: kelas.aktif
                          ? COLORS.danger
                          : COLORS.success,
                      },
                    ]}
                  >
                    {kelas.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* MODAL FORM KELAS */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={tutupForm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {kelasTerpilih ? 'Edit Kelas' : 'Tambah Kelas'}
              </Text>

              <Pressable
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
              <Text style={styles.fieldLabel}>
                Nama Kelas
              </Text>

              <TextInput
                style={styles.input}
                placeholder="Contoh: Kelas A"
                placeholderTextColor={COLORS.secondary}
                value={namaKelas}
                onChangeText={setNamaKelas}
              />

              {/* LABORATORIUM */}
              <Text style={styles.fieldLabel}>
                Laboratorium
              </Text>

              <Text style={styles.fieldDescription}>
                Pilih laboratorium untuk kelas ini.
              </Text>

              {LABORATORIUM_TETAP.map((lab) => {
                const selected = labId === lab.id;

                return (
                  <Pressable
                    key={lab.id}
                    style={[
                      styles.optionCard,
                      selected && styles.optionCardSelected,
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
                      {selected && (
                        <View style={styles.radioInner} />
                      )}
                    </View>
                  </Pressable>
                );
              })}

              {/* PILIH ASPRAK */}
              <Text style={styles.fieldLabel}>
                Asisten Praktikum (Asprak)
              </Text>

              <Text style={styles.fieldDescription}>
                Pilih satu atau beberapa Asprak untuk kelas ini.
              </Text>

              {daftarAsprak.length === 0 ? (
                <View style={styles.emptyAsprakCard}>
                  <Text style={styles.emptyDescription}>
                    Belum ada akun Asprak yang ditemukan.
                  </Text>
                </View>
              ) : (
                daftarAsprak.map((asprak) => {
                  const selected = asistenUids.includes(asprak.uid);

                  return (
                    <Pressable
                      key={asprak.uid}
                      style={[
                        styles.optionCard,
                        selected && styles.optionCardSelected,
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
                          <Text style={styles.checkboxCheck}>
                            ✓
                          </Text>
                        )}
                      </View>
                    </Pressable>
                  );
                })
              )}

              <Text style={styles.selectedCount}>
                {asistenUids.length} Asprak dipilih
              </Text>

              {/* TOMBOL SIMPAN */}
              <Pressable
                style={[
                  styles.saveButton,
                  sedangMenyimpan && styles.buttonDisabled,
                ]}
                onPress={handleSimpanKelas}
                disabled={sedangMenyimpan}
              >
                {sedangMenyimpan ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.saveButtonText}>
                    {kelasTerpilih ? 'Simpan Perubahan' : 'Tambah Kelas'}
                  </Text>
                )}
              </Pressable>

              <Pressable
                style={styles.cancelButton}
                onPress={tutupForm}
                disabled={sedangMenyimpan}
              >
                <Text style={styles.cancelButtonText}>
                  Batal
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// =====================================
// STYLES
// =====================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  backText: {
    color: COLORS.primary,
    fontSize: 30,
    lineHeight: 34,
  },

  headerContent: {
    flex: 1,
  },

  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },

  headerSubtitle: {
    fontSize: 13,
    color: COLORS.secondary,
    marginTop: 3,
  },

  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },

  summaryCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  summaryTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },

  summaryDescription: {
    fontSize: 13,
    color: COLORS.secondary,
    marginTop: 6,
    lineHeight: 19,
  },

  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 22,
  },

  summaryItem: {
    alignItems: 'center',
    flex: 1,
  },

  summaryNumber: {
    fontSize: 23,
    fontWeight: '700',
    color: COLORS.primary,
  },

  summaryLabel: {
    fontSize: 12,
    color: COLORS.secondary,
    marginTop: 4,
  },

  summaryDivider: {
    width: 1,
    height: 35,
    backgroundColor: COLORS.border,
  },

  addButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 16,
  },

  addButtonText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 14,
  },

  searchInput: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 14,
    marginBottom: 14,
  },

  filterContainer: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 22,
  },

  filterChip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    paddingHorizontal: 17,
    paddingVertical: 9,
    borderRadius: 20,
  },

  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },

  filterText: {
    color: COLORS.secondary,
    fontSize: 13,
    fontWeight: '600',
  },

  filterTextActive: {
    color: COLORS.white,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 13,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },

  sectionCount: {
    fontSize: 12,
    color: COLORS.secondary,
  },

  centerContent: {
    paddingVertical: 45,
    alignItems: 'center',
  },

  loadingText: {
    color: COLORS.secondary,
    marginTop: 12,
    fontSize: 13,
  },

  emptyCard: {
    backgroundColor: COLORS.white,
    padding: 25,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
  },

  emptyDescription: {
    fontSize: 13,
    color: COLORS.secondary,
    textAlign: 'center',
    lineHeight: 19,
  },

  kelasCard: {
    backgroundColor: COLORS.white,
    padding: 16,
    borderRadius: 15,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  kelasHeader: {
    marginBottom: 15,
  },

  kelasTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  kelasNama: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },

  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },

  statusAktif: {
    backgroundColor: COLORS.successLight,
  },

  statusNonaktif: {
    backgroundColor: COLORS.dangerLight,
  },

  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },

  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10,
  },

  infoLabel: {
    color: COLORS.secondary,
    fontSize: 13,
  },

  infoValue: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },

  asprakContainer: {
    marginTop: 4,
    marginBottom: 15,
  },

  asprakName: {
    color: COLORS.text,
    fontSize: 13,
    marginTop: 7,
  },

  emptyAsprak: {
    color: COLORS.secondary,
    fontSize: 13,
    marginTop: 6,
  },

  cardActions: {
    flexDirection: 'row',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 13,
  },

  editButton: {
    flex: 1,
    backgroundColor: COLORS.primaryLight,
    paddingVertical: 11,
    alignItems: 'center',
    borderRadius: 9,
  },

  editButtonText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 13,
  },

  statusButton: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderRadius: 9,
  },

  deactivateButton: {
    backgroundColor: COLORS.dangerLight,
  },

  activateButton: {
    backgroundColor: COLORS.successLight,
  },

  statusButtonText: {
    fontWeight: '700',
    fontSize: 13,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },

  modalContent: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 30,
    maxHeight: '90%',
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },

  closeButton: {
    fontSize: 20,
    color: COLORS.secondary,
    padding: 5,
  },

  fieldLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 15,
    marginBottom: 8,
  },

  fieldDescription: {
    fontSize: 12,
    color: COLORS.secondary,
    marginBottom: 10,
    lineHeight: 18,
  },

  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.text,
  },

  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    marginBottom: 9,
  },

  optionCardSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },

  optionTextContainer: {
    flex: 1,
    marginRight: 12,
  },

  optionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },

  optionTitleSelected: {
    color: COLORS.primary,
  },

  optionDescription: {
    fontSize: 11,
    color: COLORS.secondary,
    marginTop: 4,
  },

  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.disabled,
    alignItems: 'center',
    justifyContent: 'center',
  },

  radioOuterSelected: {
    borderColor: COLORS.primary,
  },

  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.primary,
  },

  checkbox: {
    width: 21,
    height: 21,
    borderWidth: 1.5,
    borderColor: COLORS.disabled,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkboxSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },

  checkboxCheck: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 13,
  },

  selectedCount: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
    marginTop: 5,
    marginBottom: 15,
  },

  emptyAsprakCard: {
    backgroundColor: COLORS.background,
    padding: 15,
    borderRadius: 10,
  },

  saveButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
  },

  saveButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  cancelButton: {
    backgroundColor: COLORS.background,
    borderRadius: 11,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 9,
  },

  cancelButtonText: {
    color: COLORS.secondary,
    fontSize: 14,
    fontWeight: '600',
  },
});
