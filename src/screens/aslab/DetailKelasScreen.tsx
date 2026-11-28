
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
  PesertaDoc,
  WithId,
} from '../../data/firestoreType';

import type {
  UserProfile,
} from '../../data/types';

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
} from '../../services/aslab/pesertaService';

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
};

type Tab = 'praktikan' | 'asprak';

type Props = {
  kelasId: string;
  praktikumId: string;
  kelasNama: string;
};

export default function DetailKelasScreen({
  kelasId,
  praktikumId,
  kelasNama,
}: Props) {
  // =========================
  // STATE UTAMA
  // =========================

  const [tabAktif, setTabAktif] = useState<Tab>('praktikan');

  const [pesertaList, setPesertaList] =
    useState<WithId<PesertaDoc>[]>([]);

  const [daftarPraktikan, setDaftarPraktikan] =
    useState<WithId<UserProfile>[]>([]);

  const [daftarAsprak, setDaftarAsprak] =
    useState<WithId<UserProfile>[]>([]);

  const [kelasTujuan, setKelasTujuan] =
    useState<WithId<KelasDoc>[]>([]);

  const [asistenUids, setAsistenUids] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [error, setError] = useState('');

  // =========================
  // STATE MODAL
  // =========================

  const [modalTambah, setModalTambah] = useState(false);
  const [modalPindah, setModalPindah] = useState(false);

  const [praktikanTerpilih, setPraktikanTerpilih] =
    useState<string[]>([]);

  const [pesertaDipindahkan, setPesertaDipindahkan] =
    useState<WithId<PesertaDoc> | null>(null);

  const [kelasTujuanId, setKelasTujuanId] = useState('');

  const [pencarian, setPencarian] = useState('');

  // =========================
  // LOAD DATA
  // =========================

  useEffect(() => {
    let masihAktif = true;

    async function loadData() {
      try {
        setLoadingData(true);
        setError('');

        const [
          praktikan,
          asprak,
          kelas,
          kelasTujuanData,
        ] = await Promise.all([
          ambilSemuaPraktikan(),
          ambilSemuaAsprak(),
          ambilDetailKelas(kelasId),
          ambilKelasTujuan(praktikumId),
        ]);

        if (!masihAktif) return;

        setDaftarPraktikan(praktikan);
        setDaftarAsprak(asprak);
        setAsistenUids(kelas?.asistenUids || []);

        setKelasTujuan(
          kelasTujuanData.filter((item) => item.id !== kelasId),
        );
      } catch (err) {
        console.error('[ERROR LOAD B3]', err);

        if (masihAktif) {
          setError('Gagal mengambil data kelas.');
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
        console.error('[ERROR PESERTA]', err);

        if (masihAktif) {
          setError('Gagal mengambil daftar praktikan.');
          setLoading(false);
        }
      },
    );

    return () => {
      masihAktif = false;
      unsubscribe();
    };
  }, [kelasId, praktikumId]);

  // =========================
  // FILTER PESERTA AKTIF
  // =========================

  const pesertaAktif = useMemo(() => {
    return pesertaList.filter((peserta) => peserta.aktif);
  }, [pesertaList]);

  const pesertaTersaring = useMemo(() => {
    return pesertaAktif.filter((peserta) => {
      const keyword = pencarian.toLowerCase();

      return (
        peserta.nama.toLowerCase().includes(keyword) ||
        peserta.uid.toLowerCase().includes(keyword) ||
        (peserta.nim || '').toLowerCase().includes(keyword)
      );
    });
  }, [pesertaAktif, pencarian]);

  // Praktikan yang belum menjadi anggota aktif kelas ini.
  const praktikanTersedia = useMemo(() => {
    const anggotaAktif = new Set(
      pesertaAktif.map((peserta) => peserta.uid),
    );

    return daftarPraktikan.filter(
      (user) => !anggotaAktif.has(user.uid),
    );
  }, [daftarPraktikan, pesertaAktif]);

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

  // =========================
  // TAMBAH PRAKTIKAN
  // =========================

  async function handleTambahPraktikan() {
    if (praktikanTerpilih.length === 0) {
      Alert.alert('Perhatian', 'Pilih minimal satu praktikan.');
      return;
    }

    const dataTerpilih = daftarPraktikan.filter(
      (user) => praktikanTerpilih.includes(user.uid),
    );

    try {
      setMenyimpan(true);

      await tambahBanyakPraktikan(
        kelasId,
        dataTerpilih,
      );

      setModalTambah(false);
      setPraktikanTerpilih([]);

      Alert.alert(
        'Berhasil',
        `${dataTerpilih.length} praktikan berhasil ditambahkan.`,
      );
    } catch (err) {
      console.error('[ERROR TAMBAH PESERTA]', err);

      Alert.alert(
        'Gagal',
        'Sebagian atau seluruh praktikan gagal ditambahkan. Periksa kembali data kelas.',
      );
    } finally {
      setMenyimpan(false);
    }
  }

  // =========================
  // NONAKTIFKAN PRAKTIKAN
  // =========================

  function handleKeluarkanPeserta(
    peserta: WithId<PesertaDoc>,
  ) {
    Alert.alert(
      'Nonaktifkan Praktikan',
      `Nonaktifkan ${peserta.nama} dari kelas ini?`,
      [
        {
          text: 'Batal',
          style: 'cancel',
        },
        {
          text: 'Nonaktifkan',
          style: 'destructive',
          onPress: async () => {
            try {
              await keluarkanPraktikan(
                kelasId,
                peserta.uid,
              );

              Alert.alert(
                'Berhasil',
                'Keanggotaan praktikan berhasil dinonaktifkan.',
              );
            } catch (err) {
              console.error('[ERROR NONAKTIF PESERTA]', err);

              Alert.alert(
                'Gagal',
                'Gagal menonaktifkan praktikan.',
              );
            }
          },
        },
      ],
    );
  }

  // =========================
  // BUKA MODAL PINDAH KELAS
  // =========================

  function bukaModalPindah(
    peserta: WithId<PesertaDoc>,
  ) {
    if (kelasTujuan.length === 0) {
      Alert.alert(
        'Tidak Ada Kelas Tujuan',
        'Belum ada kelas aktif lain dalam praktikum ini.',
      );
      return;
    }

    setPesertaDipindahkan(peserta);
    setKelasTujuanId('');
    setModalPindah(true);
  }

  // =========================
  // PINDAH KELAS
  // =========================

  async function handlePindahKelas() {
    if (!pesertaDipindahkan || !kelasTujuanId) {
      Alert.alert('Perhatian', 'Pilih kelas tujuan terlebih dahulu.');
      return;
    }

    const tujuan = kelasTujuan.find(
      (kelas) => kelas.id === kelasTujuanId,
    );

    if (!tujuan) return;

    Alert.alert(
      'Konfirmasi Pindah Kelas',
      `Pindahkan ${pesertaDipindahkan.nama} ke ${tujuan.nama}?`,
      [
        {
          text: 'Batal',
          style: 'cancel',
        },
        {
          text: 'Pindahkan',
          onPress: async () => {
            try {
              setMenyimpan(true);

              await pindahkanPraktikan(
                kelasId,
                kelasTujuanId,
                {
                  uid: pesertaDipindahkan.uid,
                  nama: pesertaDipindahkan.nama,
                },
              );

              setModalPindah(false);
              setPesertaDipindahkan(null);

              Alert.alert(
                'Berhasil',
                'Praktikan berhasil dipindahkan.',
              );
            } catch (err) {
              console.error('[ERROR PINDAH KELAS]', err);

              Alert.alert(
                'Gagal',
                'Praktikan gagal dipindahkan. Periksa kembali kelas tujuan.',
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

  function toggleAsprak(uid: string) {
    setAsistenUids((sebelumnya) => {
      if (sebelumnya.includes(uid)) {
        return sebelumnya.filter((item) => item !== uid);
      }

      return [...sebelumnya, uid];
    });
  }

  // =========================
  // SIMPAN ASPRAK
  // =========================

  async function handleSimpanAsprak() {
    try {
      setMenyimpan(true);

      await simpanAsprakKelas(
        kelasId,
        asistenUids,
      );

      Alert.alert(
        'Berhasil',
        'Penugasan Asprak berhasil diperbarui.',
      );
    } catch (err) {
      console.error('[ERROR SIMPAN ASPRAK]', err);

      Alert.alert(
        'Gagal',
        'Penugasan Asprak gagal diperbarui.',
      );
    } finally {
      setMenyimpan(false);
    }
  }

  // =========================
  // RENDER
  // =========================

  if (loadingData && loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color={COLORS.primary}
        />
        <Text style={styles.loadingText}>
          Memuat detail kelas...
        </Text>
      </View>
    );
  }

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

        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>
            Detail Kelas
          </Text>
          <Text style={styles.headerSubtitle}>
            {kelasNama}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* RINGKASAN */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>
            {kelasNama}
          </Text>

          <Text style={styles.summaryDescription}>
            Kelola anggota praktikum dan penugasan Asprak.
          </Text>

          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.summaryNumber}>
                {pesertaAktif.length}
              </Text>
              <Text style={styles.summaryLabel}>
                Praktikan Aktif
              </Text>
            </View>

            <View>
              <Text style={styles.summaryNumber}>
                {asistenUids.length}
              </Text>
              <Text style={styles.summaryLabel}>
                Asprak
              </Text>
            </View>
          </View>
        </View>

        {/* TAB */}
        <View style={styles.tabContainer}>
          <Pressable
            style={[
              styles.tabButton,
              tabAktif === 'praktikan' && styles.tabActive,
            ]}
            onPress={() => setTabAktif('praktikan')}
          >
            <Text
              style={[
                styles.tabText,
                tabAktif === 'praktikan' && styles.tabTextActive,
              ]}
            >
              Praktikan
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.tabButton,
              tabAktif === 'asprak' && styles.tabActive,
            ]}
            onPress={() => setTabAktif('asprak')}
          >
            <Text
              style={[
                styles.tabText,
                tabAktif === 'asprak' && styles.tabTextActive,
              ]}
            >
              Asprak
            </Text>
          </Pressable>
        </View>

        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* TAB PRAKTIKAN */}
        {tabAktif === 'praktikan' && (
          <>
            <Pressable
              style={styles.primaryButton}
              onPress={() => {
                setPraktikanTerpilih([]);
                setModalTambah(true);
              }}
            >
              <Text style={styles.primaryButtonText}>
                + Tambah Praktikan
              </Text>
            </Pressable>

            <TextInput
              style={styles.searchInput}
              placeholder="Cari nama atau NIM praktikan..."
              placeholderTextColor={COLORS.secondary}
              value={pencarian}
              onChangeText={setPencarian}
            />

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Daftar Praktikan
              </Text>
              <Text style={styles.sectionCount}>
                {pesertaAktif.length} orang
              </Text>
            </View>

            {loading ? (
              <ActivityIndicator color={COLORS.primary} />
            ) : pesertaTersaring.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  Belum ada praktikan
                </Text>
                <Text style={styles.emptyDescription}>
                  Tambahkan praktikan ke kelas ini.
                </Text>
              </View>
            ) : (
              pesertaTersaring.map((peserta) => (
                <View
                  key={peserta.uid}
                  style={styles.memberCard}
                >
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>
                      {peserta.nama || 'Tanpa nama'}
                    </Text>

                    <Text style={styles.memberSub}>
                      {peserta.nim || peserta.uid}
                    </Text>

                    <View style={styles.activeBadge}>
                      <Text style={styles.activeBadgeText}>
                        Aktif
                      </Text>
                    </View>
                  </View>

                  <View style={styles.memberActions}>
                    <Pressable
                      style={styles.moveButton}
                      onPress={() => bukaModalPindah(peserta)}
                    >
                      <Text style={styles.moveButtonText}>
                        Pindah
                      </Text>
                    </Pressable>

                    <Pressable
                      style={styles.removeButton}
                      onPress={() => handleKeluarkanPeserta(peserta)}
                    >
                      <Text style={styles.removeButtonText}>
                        Nonaktifkan
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {/* TAB ASPRAK */}
        {tabAktif === 'asprak' && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Penugasan Asprak
              </Text>

              <Text style={styles.sectionCount}>
                {asistenUids.length} orang dipilih
              </Text>
            </View>

            <Text style={styles.helperText}>
              Pilih satu atau beberapa Asprak yang bertugas pada kelas ini.
            </Text>

            {daftarAsprak.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyDescription}>
                  Belum ada akun Asprak yang tersedia.
                </Text>
              </View>
            ) : (
              daftarAsprak.map((asprak) => {
                const selected = asistenUids.includes(asprak.uid);

                return (
                  <Pressable
                    key={asprak.uid}
                    style={[
                      styles.memberCard,
                      selected && styles.memberCardSelected,
                    ]}
                    onPress={() => toggleAsprak(asprak.uid)}
                  >
                    <View style={styles.memberInfo}>
                      <Text style={styles.memberName}>
                        {asprak.nama}
                      </Text>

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
                        <Text style={styles.checkboxCheck}>
                          ✓
                        </Text>
                      )}
                    </View>
                  </Pressable>
                );
              })
            )}

            <Pressable
              style={[
                styles.primaryButton,
                menyimpan && styles.disabledButton,
              ]}
              onPress={handleSimpanAsprak}
              disabled={menyimpan}
            >
              {menyimpan ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Simpan Penugasan Asprak
                </Text>
              )}
            </Pressable>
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
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Tambah Praktikan
              </Text>

              <Pressable
                onPress={() => setModalTambah(false)}
                disabled={menyimpan}
              >
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.helperText}>
              Pilih praktikan yang akan dimasukkan ke kelas ini.
            </Text>

            <Text style={styles.selectedCount}>
              {praktikanTerpilih.length} praktikan dipilih
            </Text>

            <ScrollView
              style={styles.modalList}
              keyboardShouldPersistTaps="handled"
            >
              {praktikanTersedia.length === 0 ? (
                <Text style={styles.emptyDescription}>
                  Tidak ada praktikan yang tersedia untuk ditambahkan.
                </Text>
              ) : (
                praktikanTersedia.map((user) => {
                  const selected = praktikanTerpilih.includes(user.uid);

                  return (
                    <Pressable
                      key={user.uid}
                      style={[
                        styles.memberCard,
                        selected && styles.memberCardSelected,
                      ]}
                      onPress={() => togglePraktikan(user.uid)}
                    >
                      <View style={styles.memberInfo}>
                        <Text style={styles.memberName}>
                          {user.nama}
                        </Text>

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
                          <Text style={styles.checkboxCheck}>
                            ✓
                          </Text>
                        )}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>

            <Pressable
              style={[
                styles.primaryButton,
                menyimpan && styles.disabledButton,
              ]}
              onPress={handleTambahPraktikan}
              disabled={menyimpan}
            >
              {menyimpan ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Tambahkan Praktikan
                </Text>
              )}
            </Pressable>

            <Pressable
              style={styles.cancelButton}
              onPress={() => setModalTambah(false)}
              disabled={menyimpan}
            >
              <Text style={styles.cancelButtonText}>
                Batal
              </Text>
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
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Pindahkan Praktikan
              </Text>

              <Pressable
                onPress={() => setModalPindah(false)}
              >
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.helperText}>
              Praktikan: {pesertaDipindahkan?.nama}
            </Text>

            <Text style={styles.fieldLabel}>
              Pilih Kelas Tujuan
            </Text>

            <ScrollView style={styles.modalList}>
              {kelasTujuan.map((kelas) => {
                const selected = kelasTujuanId === kelas.id;

                return (
                  <Pressable
                    key={kelas.id}
                    style={[
                      styles.memberCard,
                      selected && styles.memberCardSelected,
                    ]}
                    onPress={() => setKelasTujuanId(kelas.id)}
                  >
                    <View style={styles.memberInfo}>
                      <Text style={styles.memberName}>
                        {kelas.nama}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.radio,
                        selected && styles.radioSelected,
                      ]}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              style={[
                styles.primaryButton,
                menyimpan && styles.disabledButton,
              ]}
              onPress={handlePindahKelas}
              disabled={menyimpan}
            >
              <Text style={styles.primaryButtonText}>
                Lanjutkan Pindah Kelas
              </Text>
            </Pressable>

            <Pressable
              style={styles.cancelButton}
              onPress={() => setModalPindah(false)}
              disabled={menyimpan}
            >
              <Text style={styles.cancelButtonText}>
                Batal
              </Text>
            </Pressable>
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

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },

  loadingText: {
    marginTop: 12,
    color: COLORS.secondary,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  backButton: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  backText: {
    fontSize: 30,
    lineHeight: 34,
    color: COLORS.primary,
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

  content: {
    padding: 18,
    paddingBottom: 40,
  },

  summaryCard: {
    backgroundColor: COLORS.white,
    padding: 18,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 17,
  },

  summaryTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },

  summaryDescription: {
    fontSize: 13,
    color: COLORS.secondary,
    marginTop: 5,
  },

  summaryRow: {
    flexDirection: 'row',
    gap: 55,
    marginTop: 20,
  },

  summaryNumber: {
    fontSize: 23,
    fontWeight: '700',
    color: COLORS.primary,
  },

  summaryLabel: {
    fontSize: 12,
    color: COLORS.secondary,
    marginTop: 3,
  },

  tabContainer: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 4,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 9,
  },

  tabActive: {
    backgroundColor: COLORS.primary,
  },

  tabText: {
    fontSize: 13,
    color: COLORS.secondary,
    fontWeight: '600',
  },

  tabTextActive: {
    color: COLORS.white,
  },

  primaryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 15,
  },

  primaryButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },

  searchInput: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
    marginBottom: 17,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },

  sectionCount: {
    fontSize: 12,
    color: COLORS.secondary,
  },

  memberCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 13,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  memberCardSelected: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },

  memberInfo: {
    flex: 1,
    marginRight: 10,
  },

  memberName: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },

  memberSub: {
    color: COLORS.secondary,
    fontSize: 11,
    marginTop: 4,
  },

  activeBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.successLight,
    borderRadius: 15,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginTop: 7,
  },

  activeBadgeText: {
    color: COLORS.success,
    fontSize: 10,
    fontWeight: '700',
  },

  memberActions: {
    alignItems: 'flex-end',
    gap: 7,
  },

  moveButton: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 7,
  },

  moveButtonText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '700',
  },

  removeButton: {
    backgroundColor: COLORS.dangerLight,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 7,
  },

  removeButtonText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: '700',
  },

  checkbox: {
    width: 21,
    height: 21,
    borderWidth: 1.5,
    borderColor: COLORS.secondary,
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

  helperText: {
    color: COLORS.secondary,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
  },

  selectedCount: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 12,
    marginBottom: 12,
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
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 28,
    maxHeight: '88%',
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },

  modalTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
  },

  closeText: {
    fontSize: 19,
    color: COLORS.secondary,
    padding: 5,
  },

  modalList: {
    maxHeight: 350,
  },

  cancelButton: {
    backgroundColor: COLORS.background,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 8,
  },

  cancelButtonText: {
    color: COLORS.secondary,
    fontSize: 13,
    fontWeight: '700',
  },

  fieldLabel: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 10,
  },

  radio: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderColor: COLORS.secondary,
    borderRadius: 10,
  },

  radioSelected: {
    borderWidth: 6,
    borderColor: COLORS.primary,
  },

  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 5,
  },

  emptyDescription: {
    fontSize: 12,
    color: COLORS.secondary,
    textAlign: 'center',
    lineHeight: 18,
  },

  errorCard: {
    backgroundColor: COLORS.dangerLight,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },

  errorText: {
    color: COLORS.danger,
    fontSize: 12,
  },

  disabledButton: {
    opacity: 0.6,
  },
});
