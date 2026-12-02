import { useCallback, useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { AuthContext } from '@/context/Auth.Context';
import type { UserProfile } from '@/data/types';
import AslabScreenHeader from '@/components/aslab/AslabScreenHeader';
import {
  ambilDaftarAsprak,
  ambilKelasAsprak,
} from '@/services/aslab/asprakService';
import {
  pantauNotifikasi,
  type WithId,
} from '@/services/firebase/firestore';
import { globalStyles, WARNA as BASE_WARNA } from '@/styles/global';

const WARNA = {
  ...BASE_WARNA,
  soft: '#F5F8F6',
};

type DataAsprak = {
  akun: WithId<UserProfile>;
  jumlahKelas: number;
};

export default function AslabAsprakScreen() {
  const auth = useContext(AuthContext);
  const uid = auth?.user?.uid;

  const [daftarAsprak, setDaftarAsprak] = useState<DataAsprak[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [jumlahBelumDibaca, setJumlahBelumDibaca] = useState(0);

  const muatData = useCallback(async () => {
    if (!uid) {
      setError('Akun Aslab tidak ditemukan.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const akunAsprak = await ambilDaftarAsprak();

      const data = await Promise.all(
        akunAsprak.map(async (akun) => {
          const kelas = await ambilKelasAsprak(uid, akun.id);

          return {
            akun,
            jumlahKelas: kelas.length,
          };
        }),
      );

      setDaftarAsprak(data);
    } catch (err) {
      console.error('[ERROR DAFTAR ASPRAK]', err);
      setError('Gagal mengambil daftar Asprak.');
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  useEffect(() => {
    if (!uid) return undefined;

    return pantauNotifikasi(
      uid,
      (notifikasi) => {
        setJumlahBelumDibaca(
          notifikasi.filter((item) => !item.dibaca).length,
        );
      },
      (listenerError) => {
        console.error('[ERROR BADGE NOTIFIKASI ASLAB]', listenerError);
      },
    );
  }, [uid]);

  function bukaDetail(item: DataAsprak) {
    router.push({
      pathname: '/aslab/detail-asprak',
      params: {
        asprakUid: item.akun.id,
        asprakNama: item.akun.nama,
      },
    });
  }

  if (loading) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.page}
          showsVerticalScrollIndicator={false}
        >
          <AslabScreenHeader
            title="Asprak"
            subtitle="Lihat akun Asprak dan atur penugasannya pada kelas praktikum."
            jumlahBelumDibaca={jumlahBelumDibaca}
            onPressNotifikasi={() => router.push('/aslab/notifikasi')}
          />
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={WARNA.primary} />
            <Text style={styles.loadingText}>Memuat daftar Asprak...</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <AslabScreenHeader
          title="Asprak"
          subtitle="Lihat akun Asprak dan atur penugasannya pada kelas praktikum."
          jumlahBelumDibaca={jumlahBelumDibaca}
          onPressNotifikasi={() => router.push('/aslab/notifikasi')}
        />

        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Total Asprak Terdaftar</Text>
          <Text style={styles.summaryNumber}>{daftarAsprak.length}</Text>
          <Text style={styles.summaryDescription}>
            Akun Asprak yang tersedia di sistem
          </Text>
        </View>

        {!!error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={muatData}>
              <Text style={styles.retryText}>Coba lagi</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Daftar Asprak</Text>
            <Text style={styles.sectionCount}>
              {daftarAsprak.length} akun
            </Text>
          </View>

          {daftarAsprak.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>◇</Text>
              <Text style={styles.emptyText}>
                Belum ada akun Asprak yang terdaftar.
              </Text>
            </View>
          ) : (
            daftarAsprak.map((item) => (
              <Pressable
                key={item.akun.id}
                onPress={() => bukaDetail(item)}
                style={({ pressed }) => [
                  styles.asprakCard,
                  pressed && globalStyles.buttonPressed,
                ]}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {(item.akun.nama || 'A').charAt(0).toUpperCase()}
                  </Text>
                </View>

                <View style={styles.asprakInfo}>
                  <Text style={styles.asprakName}>
                    {item.akun.nama || 'Nama tidak tersedia'}
                  </Text>
                  <Text style={styles.asprakNim}>
                    NIM: {item.akun.nim || '-'}
                  </Text>
                  <Text style={styles.asprakClass}>
                    {item.jumlahKelas} kelas ditugaskan
                  </Text>
                </View>

                <Text style={styles.arrow}>›</Text>
              </Pressable>
            ))
          )}
        </View>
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
    paddingBottom: 28,
    gap: 24,
  },
  summaryCard: {
    backgroundColor: WARNA.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    padding: 18,
    gap: 5,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: WARNA.textMuted,
  },
  summaryNumber: {
    fontSize: 32,
    fontWeight: '800',
    color: WARNA.primary,
  },
  summaryDescription: {
    fontSize: 11,
    color: WARNA.textMuted,
  },
  section: {
    gap: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: WARNA.text,
  },
  sectionCount: {
    fontSize: 12,
    color: WARNA.textMuted,
  },
  asprakCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WARNA.border,
    backgroundColor: WARNA.bg,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WARNA.surface,
  },
  avatarText: {
    fontSize: 19,
    fontWeight: '800',
    color: WARNA.primary,
  },
  asprakInfo: {
    flex: 1,
    gap: 4,
  },
  asprakName: {
    fontSize: 14,
    fontWeight: '700',
    color: WARNA.text,
  },
  asprakNim: {
    fontSize: 12,
    color: WARNA.textMuted,
  },
  asprakClass: {
    fontSize: 11,
    fontWeight: '600',
    color: WARNA.primary,
  },
  arrow: {
    fontSize: 28,
    color: WARNA.textMuted,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WARNA.soft,
    borderRadius: 14,
    padding: 28,
    gap: 8,
  },
  emptyIcon: {
    fontSize: 26,
    color: WARNA.accent,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    color: WARNA.textMuted,
    lineHeight: 20,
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
    gap: 8,
  },
  errorText: {
    fontSize: 12,
    color: WARNA.primary,
    fontWeight: '600',
  },
  retryText: {
    fontSize: 12,
    fontWeight: '700',
    color: WARNA.primary,
  },
});
