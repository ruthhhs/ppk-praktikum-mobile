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

import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import { colors } from '@/constants/theme';
import type { KelasDoc, WithId } from '@/data/firestoreType';
import { pantauKelasPraktikum } from '@/services/aslab/kelasService';

type Props = {
  praktikumId: string;
  praktikumNama: string;
};

type JenisImporKelas = 'praktikan' | 'asprak';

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

export default function KelolaCsvScreen({
  praktikumId,
  praktikumNama,
}: Props) {
  const [hasilKelas, setHasilKelas] = useState<HasilKelas | null>(null);
  const [pemilihKelas, setPemilihKelas] = useState<JenisImporKelas | null>(null);

  useEffect(() => {
    if (!praktikumId) return undefined;

    let aktif = true;
    const unsubscribe = pantauKelasPraktikum(
      praktikumId,
      (kelas) => {
        if (!aktif) return;
        const urut = [...kelas].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
        setHasilKelas({ praktikumId, kelas: urut, error: '' });
      },
      (error) => {
        console.error('[KELOLA CSV] Gagal memuat kelas praktikum:', error);
        if (aktif) {
          setHasilKelas({ praktikumId, kelas: [], error: error.message });
        }
      },
    );

    return () => {
      aktif = false;
      unsubscribe();
    };
  }, [praktikumId]);

  const kelasTersedia =
    hasilKelas?.praktikumId === praktikumId ? hasilKelas.kelas : [];
  const sedangMemuatKelas =
    Boolean(praktikumId) && hasilKelas?.praktikumId !== praktikumId;
  const errorKelas =
    hasilKelas?.praktikumId === praktikumId ? hasilKelas.error : '';
  const errorKonteks = praktikumId ? '' : 'ID praktikum tidak ditemukan.';

  function bukaImporLaboratorium() {
    router.push({
      pathname: '/aslab/bulk-lab',
      params: { praktikumId, praktikumNama },
    } as Href);
  }

  function bukaEkspor() {
    router.push({
      pathname: '/aslab/export-csv',
      params: { praktikumId, praktikumNama },
    } as Href);
  }

  function bukaImporKelas(kelas: WithId<KelasDoc>) {
    if (!pemilihKelas) return;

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
        praktikumId,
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
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Text style={styles.backText}>‹ Kembali</Text>
        </Pressable>

        <View style={styles.heading}>
          <Text style={styles.eyebrow}>PENGELOLAAN DATA</Text>
          <Text style={styles.title}>Kelola CSV</Text>
          <Text style={styles.subtitle}>
            {praktikumNama || 'Praktikum'} · pilih data yang ingin diimpor atau diekspor.
          </Text>
        </View>

        {errorKonteks ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{errorKonteks}</Text>
          </View>
        ) : null}
        {errorKelas ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{errorKelas}</Text>
          </View>
        ) : null}

        <View style={styles.actions}>
          <AksiCsv
            judul="Laboratorium"
            deskripsi="Tambahkan data laboratorium untuk praktikum ini."
            label="Impor CSV"
            onPress={bukaImporLaboratorium}
            disabled={Boolean(errorKonteks)}
          />
          <AksiCsv
            judul="Praktikan"
            deskripsi="Pilih kelas tujuan untuk mengimpor daftar praktikan."
            label="Pilih kelas"
            onPress={() => setPemilihKelas('praktikan')}
            disabled={Boolean(errorKonteks)}
          />
          <AksiCsv
            judul="Asprak"
            deskripsi="Pilih kelas tujuan untuk mengimpor penugasan Asprak."
            label="Pilih kelas"
            onPress={() => setPemilihKelas('asprak')}
            disabled={Boolean(errorKonteks)}
          />
          <AksiCsv
            judul="Ekspor data"
            deskripsi="Unduh rekap kelas, praktikan, Asprak, dan jadwal."
            label="Ekspor CSV"
            onPress={bukaEkspor}
            disabled={Boolean(errorKonteks)}
            secondary
          />
        </View>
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
                  {pemilihKelas === 'praktikan' ? 'Impor praktikan' : 'Impor Asprak'} · {praktikumNama}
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
