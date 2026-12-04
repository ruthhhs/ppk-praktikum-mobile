import { useEffect, useState } from 'react';
import { router, type Href } from 'expo-router';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { query, where } from '@react-native-firebase/firestore';

import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import { colors } from '@/constants/theme';
import type { KelasDoc, PraktikumDoc, WithId } from '@/data/firestoreType';
import { useAuth } from '@/hooks/useAuth';
import { pantauKelasPraktikum } from '@/services/aslab/kelasService';
import { firestoreRefs, listenCollection } from '@/services/firebase/firestore';

type JenisImporKelas = 'praktikan' | 'asprak';

type PraktikumOption = Pick<PraktikumDoc, 'nama' | 'deskripsi' | 'aktif'> & {
  id: string;
};

type HasilPraktikum = {
  uid: string;
  praktikum: PraktikumOption[];
  error: string;
};

type HasilKelas = {
  praktikumId: string;
  kelas: WithId<KelasDoc>[];
  error: string;
};

type AksiCsvProps = {
  judul: string;
  deskripsi: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
};

function AksiCsv({
  judul,
  deskripsi,
  label,
  onPress,
  disabled = false,
  secondary = false,
}: AksiCsvProps) {
  return (
    <Card style={styles.actionCard}>
      <Text style={styles.actionTitle}>{judul}</Text>
      <Text style={styles.actionDescription}>{deskripsi}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.actionButton,
          secondary && styles.actionButtonSecondary,
          disabled && styles.disabled,
          pressed && !disabled && styles.pressed,
        ]}
      >
        <Text
          style={[
            styles.actionButtonText,
            secondary && styles.actionButtonTextSecondary,
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Card>
  );
}

export default function KelolaCsvScreen() {
  const { user, role } = useAuth();
  const uid = user?.uid;
  const [hasilPraktikum, setHasilPraktikum] = useState<HasilPraktikum | null>(null);
  const [hasilKelas, setHasilKelas] = useState<HasilKelas | null>(null);
  const [praktikumTerpilih, setPraktikumTerpilih] = useState<PraktikumOption | null>(null);
  const [pemilihKelas, setPemilihKelas] = useState<JenisImporKelas | null>(null);

  useEffect(() => {
    if (role !== 'aslab' || !uid) return undefined;

    let aktif = true;
    const praktikumQuery = query(
      firestoreRefs.praktikum(),
      where('aslabUids', 'array-contains', uid),
    );
    const unsubscribe = listenCollection(
      praktikumQuery,
      (items) => {
        if (!aktif) return;
        const praktikum = items
          .map((item) => ({
            id: item.id,
            nama: item.nama,
            deskripsi: item.deskripsi ?? '',
            aktif: item.aktif,
          }))
          .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
        setHasilPraktikum({ uid, praktikum, error: '' });
      },
      (error) => {
        console.error('[KELOLA CSV] Gagal memuat praktikum Aslab:', error);
        if (aktif) {
          setHasilPraktikum({
            uid,
            praktikum: [],
            error: error.message,
          });
        }
      },
    );

    return () => {
      aktif = false;
      unsubscribe();
    };
  }, [role, uid]);

  useEffect(() => {
    if (!praktikumTerpilih) return undefined;

    let aktif = true;
    const unsubscribe = pantauKelasPraktikum(
      praktikumTerpilih.id,
      (kelas) => {
        if (!aktif) return;
        const urut = [...kelas].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
        setHasilKelas({ praktikumId: praktikumTerpilih.id, kelas: urut, error: '' });
      },
      (error) => {
        console.error('[KELOLA CSV] Gagal memuat kelas praktikum:', error);
        if (aktif) {
          setHasilKelas({ praktikumId: praktikumTerpilih.id, kelas: [], error: error.message });
        }
      },
    );

    return () => {
      aktif = false;
      unsubscribe();
    };
  }, [praktikumTerpilih]);

  const praktikumSaatIni =
    hasilPraktikum?.uid === uid ? hasilPraktikum : null;
  const daftarPraktikum = praktikumSaatIni?.praktikum ?? [];
  const memuatPraktikum =
    role === 'aslab' && Boolean(uid) && hasilPraktikum?.uid !== uid;
  const errorPraktikum =
    role === 'aslab' && !uid
      ? 'Sesi login tidak ditemukan. Silakan masuk kembali.'
      : praktikumSaatIni?.error ?? '';
  const kelasSaatIni =
    hasilKelas?.praktikumId === praktikumTerpilih?.id ? hasilKelas : null;
  const kelasTersedia = kelasSaatIni?.kelas ?? [];
  const sedangMemuatKelas =
    Boolean(praktikumTerpilih) && hasilKelas?.praktikumId !== praktikumTerpilih?.id;
  const errorKelas = kelasSaatIni?.error ?? '';

  function bukaImporLaboratorium() {
    if (!praktikumTerpilih) return;
    router.push({
      pathname: '/aslab/bulk-lab',
      params: {
        praktikumId: praktikumTerpilih.id,
        praktikumNama: praktikumTerpilih.nama,
      },
    } as Href);
  }

  function bukaEkspor() {
    if (!praktikumTerpilih) return;
    router.push({
      pathname: '/aslab/export-csv',
      params: {
        praktikumId: praktikumTerpilih.id,
        praktikumNama: praktikumTerpilih.nama,
      },
    } as Href);
  }

  function bukaImporKelas(kelas: WithId<KelasDoc>) {
    if (!pemilihKelas || !praktikumTerpilih) return;

    const pathname =
      pemilihKelas === 'praktikan'
        ? '/aslab/bulk-praktikan'
        : '/aslab/bulk-asprak';

    setPemilihKelas(null);
    router.push({
      pathname,
      params: {
        kelasId: kelas.id,
        kelasNama: kelas.nama,
        praktikumId: praktikumTerpilih.id,
      },
    } as Href);
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (praktikumTerpilih) setPraktikumTerpilih(null);
            else router.back();
          }}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Text style={styles.backText}>
            {praktikumTerpilih ? '‹ Pilih praktikum lain' : '‹ Kembali'}
          </Text>
        </Pressable>

        <View style={styles.heading}>
          <Text style={styles.eyebrow}>PENGELOLAAN DATA</Text>
          <Text style={styles.title}>Kelola CSV</Text>
          <Text style={styles.subtitle}>
            {praktikumTerpilih
              ? `${praktikumTerpilih.nama} · ID praktikum dipakai otomatis untuk proses CSV.`
              : 'Pilih praktikum untuk mengelola impor atau ekspor CSV.'}
          </Text>
        </View>

        {role !== 'aslab' ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>Halaman ini hanya dapat diakses oleh Aslab.</Text>
          </View>
        ) : !praktikumTerpilih ? (
          memuatPraktikum ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.helper}>Memuat daftar praktikum...</Text>
            </View>
          ) : errorPraktikum ? (
            <View style={styles.errorCard}>
              <Text style={styles.errorText}>{errorPraktikum}</Text>
            </View>
          ) : daftarPraktikum.length === 0 ? (
            <EmptyState
              title="Belum ada praktikum"
              description="Praktikum yang Anda kelola akan muncul di sini untuk dipilih."
            />
          ) : (
            <View style={styles.praktikumList}>
              {daftarPraktikum.map((praktikum) => (
                <Pressable
                  key={praktikum.id}
                  accessibilityRole="button"
                  onPress={() => setPraktikumTerpilih(praktikum)}
                  style={({ pressed }) => [
                    styles.praktikumOption,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.praktikumCopy}>
                    <Text style={styles.praktikumName}>{praktikum.nama}</Text>
                    <Text style={styles.praktikumDescription}>
                      {praktikum.deskripsi || 'Tanpa deskripsi'}
                    </Text>
                  </View>
                  <View style={styles.praktikumMeta}>
                    <Text
                      style={[
                        styles.praktikumStatus,
                        praktikum.aktif
                          ? styles.praktikumStatusActive
                          : styles.praktikumStatusInactive,
                      ]}
                    >
                      {praktikum.aktif ? 'Aktif' : 'Nonaktif'}
                    </Text>
                    <Text style={styles.classArrow}>›</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )
        ) : null}

        {praktikumTerpilih && errorKelas ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{errorKelas}</Text>
          </View>
        ) : null}

        {praktikumTerpilih ? (
          <View style={styles.actions}>
            <AksiCsv
              judul="Laboratorium"
              deskripsi="Tambahkan data laboratorium untuk praktikum ini."
              label="Impor CSV"
              onPress={bukaImporLaboratorium}
            />
            <AksiCsv
              judul="Praktikan"
              deskripsi="Pilih kelas tujuan untuk mengimpor daftar praktikan."
              label="Pilih kelas"
              onPress={() => setPemilihKelas('praktikan')}
            />
            <AksiCsv
              judul="Asprak"
              deskripsi="Pilih kelas tujuan untuk mengimpor penugasan Asprak."
              label="Pilih kelas"
              onPress={() => setPemilihKelas('asprak')}
            />
            <AksiCsv
              judul="Ekspor data"
              deskripsi="Unduh rekap kelas, praktikan, Asprak, dan jadwal."
              label="Ekspor CSV"
              onPress={bukaEkspor}
              secondary
            />
          </View>
        ) : null}
      </ScrollView>

      <Modal
        visible={pemilihKelas !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPemilihKelas(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalCopy}>
                <Text style={styles.modalTitle}>Pilih kelas</Text>
                <Text style={styles.modalSubtitle}>
                  {pemilihKelas === 'praktikan' ? 'Impor praktikan' : 'Impor Asprak'} · {praktikumTerpilih?.nama}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setPemilihKelas(null)}
                style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
              >
                <Text style={styles.closeText}>Tutup</Text>
              </Pressable>
            </View>

            {sedangMemuatKelas ? (
              <View style={styles.loading}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.helper}>Memuat daftar kelas...</Text>
              </View>
            ) : errorKelas ? (
              <EmptyState
                title="Kelas gagal dimuat"
                description="Tutup pilihan ini dan coba kembali setelah koneksi diperiksa."
              />
            ) : kelasTersedia.length === 0 ? (
              <EmptyState
                title="Belum ada kelas"
                description="Tambahkan kelas pada praktikum ini sebelum mengimpor praktikan atau Asprak."
              />
            ) : (
              <ScrollView
                style={styles.classList}
                contentContainerStyle={styles.classListContent}
                showsVerticalScrollIndicator={false}
              >
                {kelasTersedia.map((kelas) => (
                  <Pressable
                    key={kelas.id}
                    accessibilityRole="button"
                    onPress={() => bukaImporKelas(kelas)}
                    style={({ pressed }) => [
                      styles.classOption,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.classCopy}>
                      <Text style={styles.className}>{kelas.nama}</Text>
                      <Text style={styles.classStatus}>
                        {kelas.aktif ? 'Aktif' : 'Nonaktif'}
                      </Text>
                    </View>
                    <Text style={styles.classArrow}>›</Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  page: {
    width: '100%',
    maxWidth: 800,
    alignSelf: 'center',
    padding: 20,
    gap: 16,
  },
  backButton: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
  },
  backText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '700',
  },
  heading: {
    gap: 6,
  },
  eyebrow: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
  },
  actions: {
    gap: 12,
  },
  praktikumList: {
    gap: 10,
  },
  praktikumOption: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.bg,
    gap: 12,
  },
  praktikumCopy: {
    flex: 1,
    gap: 5,
  },
  praktikumName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  praktikumDescription: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  praktikumMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  praktikumStatus: {
    overflow: 'hidden',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
    fontSize: 10,
    fontWeight: '700',
  },
  praktikumStatusActive: {
    color: colors.text,
    backgroundColor: colors.highlight,
  },
  praktikumStatusInactive: {
    color: colors.textMuted,
    backgroundColor: colors.surface,
  },
  actionCard: {
    gap: 9,
  },
  actionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  actionDescription: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  actionButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    paddingHorizontal: 14,
    backgroundColor: colors.primary,
  },
  actionButtonSecondary: {
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.bg,
  },
  actionButtonText: {
    color: colors.bg,
    fontSize: 14,
    fontWeight: '700',
  },
  actionButtonTextSecondary: {
    color: colors.primary,
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.8,
  },
  errorCard: {
    padding: 12,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  errorText: {
    color: colors.primary,
    fontSize: 13,
    lineHeight: 19,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.scrim,
  },
  modalCard: {
    maxHeight: '80%',
    paddingTop: 22,
    paddingHorizontal: 20,
    paddingBottom: 28,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.bg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  modalCopy: {
    flex: 1,
    gap: 4,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
  },
  closeButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  closeText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  loading: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  helper: {
    color: colors.textMuted,
    fontSize: 13,
  },
  classList: {
    flexGrow: 0,
  },
  classListContent: {
    gap: 8,
    paddingBottom: 4,
  },
  classOption: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.bg,
  },
  classCopy: {
    gap: 4,
  },
  className: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  classStatus: {
    color: colors.textMuted,
    fontSize: 12,
  },
  classArrow: {
    color: colors.primary,
    fontSize: 24,
  },
});
