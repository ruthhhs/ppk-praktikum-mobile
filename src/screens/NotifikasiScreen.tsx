import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, palette, Spacing } from '@/constants/theme';
import { usePush } from '@/hooks/usePush';

type ItemRiwayat = {
  id: string;
  judul: string;
  pesan: string;
  waktu: string;
  dibaca: boolean;
};

// TODO: sambungkan ke data notifikasi milik A (urut terbaru di atas)
const riwayat: ItemRiwayat[] = [];

function BarisNotifikasi({ item }: { item: ItemRiwayat }) {
  return (
    <View style={styles.row}>
      <View style={[styles.dot, item.dibaca && styles.dotRead]} />
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {item.judul}
        </Text>
        <Text style={styles.rowMessage} numberOfLines={2}>
          {item.pesan}
        </Text>
        <Text style={styles.rowTime}>{item.waktu}</Text>
      </View>
    </View>
  );
}

export default function NotifikasiScreen() {
  const { statusIzin, perangkatTerdaftar, mintaIzin } = usePush();
  const [sedangMeminta, setSedangMeminta] = useState(false);

  const aktifkanNotifikasi = async () => {
    setSedangMeminta(true);
    try {
      await mintaIzin();
    } finally {
      setSedangMeminta(false);
    }
  };

  const kembali = () => {
    if (router.canGoBack()) router.back();
  };

  let teksStatus: string | null = null;
  let aksi: { label: string; onPress: () => void; loading?: boolean } | null = null;

  if (perangkatTerdaftar) {
    teksStatus = 'Notifikasi push aktif';
  } else if (statusIzin === 'tidak_tersedia') {
    teksStatus = null;
  } else if (statusIzin === 'izin_ditolak') {
    teksStatus = 'Izin notifikasi ditolak';
    aksi = {
      label: 'Pengaturan',
      onPress: () => {
        void Linking.openSettings();
      },
    };
  } else if (statusIzin === 'galat') {
    teksStatus = 'Pendaftaran gagal';
    aksi = {
      label: 'Coba lagi',
      onPress: () => {
        void aktifkanNotifikasi();
      },
      loading: sedangMeminta,
    };
  } else {
    teksStatus = 'Notifikasi push belum aktif';
    aksi = {
      label: 'Aktifkan',
      onPress: () => {
        void aktifkanNotifikasi();
      },
      loading: sedangMeminta,
    };
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kembali"
          hitSlop={8}
          onPress={kembali}
          style={styles.sisiHeader}
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Notifikasi</Text>
        <View style={styles.sisiHeader} />
      </View>

      {teksStatus ? (
        <View style={styles.statusBar}>
          <View style={styles.statusLeft}>
            <Ionicons
              name={perangkatTerdaftar ? 'checkmark-circle' : 'notifications-off-outline'}
              size={18}
              color={perangkatTerdaftar ? palette.green[40] : colors.textMuted}
            />
            <Text style={styles.statusText}>{teksStatus}</Text>
          </View>
          {aksi ? (
            <Pressable
              accessibilityRole="button"
              disabled={aksi.loading}
              onPress={aksi.onPress}
              style={({ pressed }) => [
                styles.statusButton,
                pressed && !aksi.loading && styles.statusButtonPressed,
              ]}
            >
              {aksi.loading ? (
                <ActivityIndicator size="small" color={colors.bg} />
              ) : (
                <Text style={styles.statusButtonText}>{aksi.label}</Text>
              )}
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <FlatList
        data={riwayat}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <BarisNotifikasi item={item} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={<Text style={styles.emptyText}>Belum ada notifikasi</Text>}
        contentContainerStyle={riwayat.length === 0 ? styles.emptyContainer : undefined}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  sisiHeader: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  statusLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusText: {
    flexShrink: 1,
    color: colors.textMuted,
    fontSize: 14,
  },
  statusButton: {
    minWidth: 84,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
  statusButtonPressed: {
    opacity: 0.8,
  },
  statusButtonText: {
    color: colors.bg,
    fontSize: 13,
    fontWeight: '700',
  },
  emptyContainer: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 15,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 20,
    backgroundColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  dot: {
    width: 8,
    height: 8,
    marginTop: 6,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  dotRead: {
    backgroundColor: 'transparent',
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  rowMessage: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  rowTime: {
    marginTop: 2,
    color: colors.textMuted,
    fontSize: 12,
  },
});