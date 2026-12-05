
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

import {
  globalStyles,
  WARNA as BASE_WARNA,
} from '../../styles/global';

const WARNA = {
  ...BASE_WARNA,
  soft: '#F5F8F6',
  success: '#287A57',
  successSoft: '#E8F4EC',
  danger: '#B83B52',
  dangerSoft: '#FBECEF',
  disabled: '#B7C0BE',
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
  const [pencarianPraktikan, setPencarianPraktikan] = useState('');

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

  const praktikanTersedia = useMemo(() => {
    const anggotaAktif = new Set(
      pesertaAktif.map((peserta) => peserta.uid),
    );

    return daftarPraktikan.filter(
      (user) => !anggotaAktif.has(user.uid),
    );
  }, [daftarPraktikan, pesertaAktif]);

  const praktikanTersediaTersaring = useMemo(() => {
    const keyword = pencarianPraktikan.trim().toLowerCase();
    if (!keyword) return praktikanTersedia;

    return praktikanTersedia.filter(
      (user) =>
        user.nama.toLowerCase().includes(keyword) ||
        (user.nim || '').toLowerCase().includes(keyword) ||
        (user.email || '').toLowerCase().includes(keyword),
    );
  }, [praktikanTersedia, pencarianPraktikan]);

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
        err instanceof Error
          ? err.message
          : 'Praktikan gagal ditambahkan. Periksa kembali data kelas.',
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
                err instanceof Error
                  ? err.message
                  : 'Praktikan gagal dipindahkan. Periksa kembali kelas tujuan.',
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
        err instanceof Error
          ? err.message
          : 'Penugasan Asprak gagal diperbarui.',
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
          color={WARNA.primary}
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
          style={({ pressed }) => [
            styles.backButton,
            pressed && globalStyles.buttonPressed,
          ]}
          onPress={() => router.back()}
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>

        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>MANAJEMEN PRAKTIKUM</Text>
          <Text style={styles.headerTitle}>Detail Kelas</Text>
          <Text style={styles.headerSubtitle}>{kelasNama}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* RINGKASAN */}
        <View style={styles.summaryCard}>
          <Text style={styles.eyebrow}>INFORMASI KELAS</Text>

          <Text style={styles.summaryTitle}>{kelasNama}</Text>

          <Text style={styles.summaryDescription}>
            Kelola anggota praktikum dan penugasan Asprak pada kelas ini.
          </Text>

          <View style={styles.summaryRow}>
            <View style={styles.statBox}>
              <Text style={styles.summaryNumber}>
                {pesertaAktif.length}
              </Text>
              <Text style={styles.summaryLabel}>Praktikan Aktif</Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statBox}>
              <Text style={styles.summaryNumber}>
                {asistenUids.length}
              </Text>
              <Text style={styles.summaryLabel}>Asprak</Text>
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
            },
            })
        }
        >
        <Text style={styles.jadwalButtonText}>
            Kelola Jadwal Kelas
        </Text>
        </Pressable>

        {/* TAB */}
        <View style={styles.tabContainer}>
          <Pressable
            style={({ pressed }) => [
              styles.tabButton,
              tabAktif === 'praktikan' && styles.tabActive,
              pressed && globalStyles.buttonPressed,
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
            <Text
              style={[
                styles.tabCount,
                tabAktif === 'praktikan' && styles.tabTextActive,
              ]}
            >
              {pesertaAktif.length}
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.tabButton,
              tabAktif === 'asprak' && styles.tabActive,
              pressed && globalStyles.buttonPressed,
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
            <Text
              style={[
                styles.tabCount,
                tabAktif === 'asprak' && styles.tabTextActive,
              ]}
            >
              {asistenUids.length}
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
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && globalStyles.buttonPressed,
              ]}
              onPress={() => {
                setPraktikanTerpilih([]);
                setPencarianPraktikan('');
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
              placeholderTextColor={WARNA.textMuted}
              value={pencarian}
              onChangeText={setPencarian}
            />

            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Daftar Praktikan</Text>
                <Text style={styles.sectionSubtitle}>
                  Anggota aktif kelas ini
                </Text>
              </View>

              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {pesertaAktif.length} orang
                </Text>
              </View>
            </View>

            {loading ? (
              <ActivityIndicator color={WARNA.primary} />
            ) : pesertaTersaring.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>○</Text>
                <Text style={styles.emptyTitle}>
                  Belum ada praktikan
                </Text>
                <Text style={styles.emptyDescription}>
                  Tambahkan praktikan ke kelas ini untuk mulai mengelola anggota.
                </Text>
              </View>
            ) : (
              pesertaTersaring.map((peserta) => (
                <View key={peserta.uid} style={styles.memberCard}>
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>
                      {peserta.nama || 'Tanpa nama'}
                    </Text>

                    <Text style={styles.memberSub}>
                      {peserta.nim || peserta.uid}
                    </Text>

                    <View style={styles.activeBadge}>
                      <View style={styles.activeDot} />
                      <Text style={styles.activeBadgeText}>Aktif</Text>
                    </View>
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
              <View>
                <Text style={styles.sectionTitle}>
                  Penugasan Asprak
                </Text>
                <Text style={styles.sectionSubtitle}>
                  Atur asisten yang bertugas di kelas ini
                </Text>
              </View>

              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {asistenUids.length} dipilih
                </Text>
              </View>
            </View>

            <Text style={styles.helperText}>
              Pilih satu atau beberapa Asprak yang bertugas pada kelas ini.
              Tekan kembali untuk membatalkan pilihan.
            </Text>

            {daftarAsprak.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  Belum ada Asprak
                </Text>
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
                    style={({ pressed }) => [
                      styles.memberCard,
                      selected && styles.memberCardSelected,
                      pressed && globalStyles.buttonPressed,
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

                      {selected && (
                        <Text style={styles.selectedLabel}>
                          Ditugaskan pada kelas ini
                        </Text>
                      )}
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
                    ? 'Tidak ada praktikan yang tersedia untuk ditambahkan.'
                    : 'Tidak ada praktikan yang sesuai pencarian.'}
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
                <Text style={styles.modalTitle}>
                  Pindahkan Praktikan
                </Text>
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

            <Text style={styles.fieldLabel}>
              Pilih Kelas Tujuan
            </Text>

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
    </View>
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
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: WARNA.bg,
  },

  loadingText: {
    marginTop: 12,
    color: WARNA.textMuted,
    fontSize: 13,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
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
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    },
 jadwalButton: {
    backgroundColor: "#6B3F35",
    padding: 13,
    borderRadius: 10,
    alignItems: "center",
    marginVertical: 12,
    },
 jadwalButtonText: {
    color: "#FFFFFF",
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
    fontWeight: '800',
    letterSpacing: 1.2,
    color: WARNA.primary,
    marginBottom: 5,
  },

  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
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
    gap: 16,
  },

  summaryCard: {
    backgroundColor: WARNA.surface,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
  },

  summaryTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: WARNA.text,
    marginTop: 5,
  },

  summaryDescription: {
    fontSize: 12,
    lineHeight: 19,
    color: WARNA.textMuted,
    marginTop: 6,
  },

  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    gap: 22,
  },

  statBox: {
    flex: 1,
  },

  statDivider: {
    width: 1,
    height: 42,
    backgroundColor: WARNA.border,
  },

  summaryNumber: {
    fontSize: 25,
    fontWeight: '800',
    color: WARNA.primary,
  },

  summaryLabel: {
    fontSize: 11,
    color: WARNA.textMuted,
    marginTop: 4,
    fontWeight: '600',
  },

  tabContainer: {
    flexDirection: 'row',
    backgroundColor: WARNA.soft,
    borderRadius: 13,
    padding: 5,
    borderWidth: 1,
    borderColor: WARNA.border,
  },

  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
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
    fontWeight: '700',
  },

  tabCount: {
    fontSize: 11,
    color: WARNA.textMuted,
    fontWeight: '800',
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
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  primaryButtonText: {
    color: WARNA.surface,
    fontSize: 13,
    fontWeight: '800',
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 3,
    marginBottom: 2,
    gap: 8,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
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
    fontWeight: '800',
  },

  memberCard: {
    backgroundColor: WARNA.bg,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 15,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    fontWeight: '800',
  },

  memberSub: {
    color: WARNA.textMuted,
    fontSize: 11,
    marginTop: 5,
  },

  activeBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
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
    fontWeight: '800',
  },

  memberActions: {
    alignItems: 'flex-end',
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
    fontWeight: '800',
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
    fontWeight: '800',
  },

  checkbox: {
    width: 23,
    height: 23,
    borderWidth: 1.5,
    borderColor: WARNA.border,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkboxSelected: {
    backgroundColor: WARNA.primary,
    borderColor: WARNA.primary,
  },

  checkboxCheck: {
    color: WARNA.surface,
    fontWeight: '800',
    fontSize: 14,
  },

  selectedLabel: {
    color: WARNA.success,
    fontSize: 10,
    fontWeight: '700',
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
    fontWeight: '800',
    fontSize: 12,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: WARNA.scrim,
    justifyContent: 'flex-end',
  },

  modalContent: {
    backgroundColor: WARNA.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 28,
    maxHeight: '88%',
  },

  modalHandle: {
    width: 42,
    height: 4,
    borderRadius: 5,
    backgroundColor: WARNA.border,
    alignSelf: 'center',
    marginBottom: 18,
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },

  modalTitle: {
    color: WARNA.text,
    fontSize: 18,
    fontWeight: '800',
  },

  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: WARNA.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },

  closeText: {
    fontSize: 15,
    color: WARNA.textMuted,
    fontWeight: '700',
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
    alignItems: 'center',
    marginTop: 8,
  },

  cancelButtonText: {
    color: WARNA.text,
    fontSize: 13,
    fontWeight: '800',
  },

  fieldLabel: {
    color: WARNA.text,
    fontSize: 12,
    fontWeight: '800',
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
    alignItems: 'center',
    borderWidth: 1,
    borderColor: WARNA.border,
    borderStyle: 'dashed',
  },

  emptyIcon: {
    fontSize: 28,
    color: WARNA.accent,
    marginBottom: 8,
  },

  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: WARNA.text,
    marginBottom: 6,
  },

  emptyDescription: {
    fontSize: 12,
    color: WARNA.textMuted,
    textAlign: 'center',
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
    fontWeight: '600',
  },

  disabledButton: {
    opacity: 0.6,
  },
});
