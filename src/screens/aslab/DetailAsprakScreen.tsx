
import { useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { AuthContext } from '@/context/Auth.Context';
import type { KelasDoc } from '@/data/firestoreType';
import type { UserProfile } from '@/data/types';
import {
  ambilDetailAsprak,
  ambilKelasKelolaanAslab,
  simpanPenugasanAsprak,
} from '@/services/aslab/asprakService';
import type { WithId } from '@/services/firebase/firestore';
import { globalStyles, WARNA as BASE_WARNA } from '@/styles/global';

const WARNA = {
  ...BASE_WARNA,
  soft: '#F5F8F6',
};

type Props = {
  asprakUid: string;
  asprakNama: string;
};

export default function DetailAsprakScreen({
  asprakUid,
  asprakNama,
}: Props) {
  const auth = useContext(AuthContext);
  const aslabUid = auth?.user?.uid;

  const [asprak, setAsprak] = useState<UserProfile | null>(null);
  const [daftarKelas, setDaftarKelas] = useState<WithId<KelasDoc>[]>([]);
  const [kelasTerpilih, setKelasTerpilih] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let aktif = true;

    async function muatData() {
      if (!aslabUid || !asprakUid) {
        setError('Informasi akun tidak lengkap.');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError('');

        const [detail, kelas] = await Promise.all([
          ambilDetailAsprak(asprakUid),
          ambilKelasKelolaanAslab(aslabUid),
        ]);

        if (!aktif) return;

        setAsprak(detail);
        setDaftarKelas(kelas);

        setKelasTerpilih(
          kelas
            .filter((item) => (item.asistenUids ?? []).includes(asprakUid))
            .map((item) => item.id),
        );
      } catch (err) {
        console.error('[ERROR DETAIL ASPRAK]', err);
        if (aktif) setError('Gagal mengambil detail Asprak.');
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

  async function handleSimpan() {
    if (!aslabUid) {
      Alert.alert('Gagal', 'Akun Aslab tidak ditemukan.');
      return;
    }

    try {
      setSaving(true);

      await simpanPenugasanAsprak(
        aslabUid,
        asprakUid,
        kelasTerpilih,
      );

      Alert.alert('Berhasil', 'Penugasan Asprak berhasil diperbarui.');
      router.back();
    } catch (err) {
      console.error('[ERROR SIMPAN PENUGASAN]', err);
      Alert.alert(
        'Gagal',
        err instanceof Error
          ? err.message
          : 'Penugasan Asprak gagal disimpan.',
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={WARNA.primary} />
          <Text style={styles.loadingText}>Memuat detail Asprak...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹ Kembali</Text>
        </Pressable>

        <View style={styles.heading}>
          <Text style={styles.eyebrow}>PENGELOLAAN ASPRAK</Text>
          <Text style={styles.title}>Detail Asprak</Text>
          <Text style={styles.subtitle}>
            Atur kelas praktikum yang menjadi tanggung jawab Asprak.
          </Text>
        </View>

        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(asprak?.nama || asprakNama || 'A')
                .charAt(0)
                .toUpperCase()}
            </Text>
          </View>

          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>
              {asprak?.nama || asprakNama || 'Nama tidak tersedia'}
            </Text>
            <Text style={styles.profileDetail}>
              NIM: {asprak?.nim || '-'}
            </Text>
            <Text style={styles.profileDetail}>
              Email: {asprak?.email || '-'}
            </Text>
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

          <Text style={styles.helperText}>
            Pilih kelas yang akan ditugaskan kepada Asprak ini. Kelas yang
            tidak dipilih akan dihapus dari penugasannya dalam lingkup
            praktikum yang kamu kelola.
          </Text>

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
                    <Text style={styles.className}>{kelas.nama}</Text>
                    <Text style={styles.classDetail}>
                      Praktikum ID: {kelas.praktikumId}
                    </Text>
                    <Text style={styles.classDetail}>
                      {(kelas.asistenUids ?? []).length} Asprak ditugaskan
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
    padding: 24,
    paddingBottom: 40,
    gap: 22,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 5,
  },
  backText: {
    fontSize: 14,
    fontWeight: '700',
    color: WARNA.primary,
  },
  heading: {
    gap: 5,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: '700',
    color: WARNA.textMuted,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: WARNA.text,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: WARNA.textMuted,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    backgroundColor: WARNA.surface,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WARNA.bg,
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '800',
    color: WARNA.primary,
  },
  profileInfo: {
    flex: 1,
    gap: 4,
  },
  profileName: {
    fontSize: 16,
    fontWeight: '700',
    color: WARNA.text,
  },
  profileDetail: {
    fontSize: 11,
    color: WARNA.textMuted,
  },
  section: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: WARNA.text,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '700',
    color: WARNA.primary,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 19,
    color: WARNA.textMuted,
  },
  classCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WARNA.border,
    backgroundColor: WARNA.bg,
  },
  classCardSelected: {
    borderColor: WARNA.primary,
    backgroundColor: 'rgba(181, 24, 95, 0.04)',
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
  checkmark: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  classInfo: {
    flex: 1,
    gap: 4,
  },
  className: {
    fontSize: 14,
    fontWeight: '700',
    color: WARNA.text,
  },
  classDetail: {
    fontSize: 11,
    color: WARNA.textMuted,
  },
  emptyContainer: {
    padding: 24,
    borderRadius: 14,
    backgroundColor: WARNA.soft,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    color: WARNA.textMuted,
  },
  saveButton: {
    backgroundColor: WARNA.primary,
    paddingVertical: 16,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  disabledButton: {
    opacity: 0.5,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: WARNA.textMuted,
  },
  errorCard: {
    backgroundColor: 'rgba(181, 24, 95, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(181, 24, 95, 0.2)',
    borderRadius: 12,
    padding: 14,
  },
  errorText: {
    fontSize: 12,
    color: WARNA.primary,
    fontWeight: '600',
  },
});
