import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Button from '../components/ui/Button';
import { HeaderNotifikasi } from '@/components/notifikasi/HeaderNotifikasi';
import { colors, palette, Spacing } from '../constants/theme';
import { useAuth } from '../hooks/useAuth';
import { logoutUser, pesanErrorAuth } from '../services/firebase/auth';

type RoleKey = 'aslab' | 'asprak' | 'praktikan';

const ROLE_THEME: Record<
  RoleKey,
  {
    label: string;
    headerBg: string;
    headerText: string;
    chipBg: string;
    chipText: string;
  }
> = {
  aslab: {
    label: 'Asisten Laboratorium',
    headerBg: palette.teal[30],
    headerText: colors.bg,
    chipBg: palette.teal[70],
    chipText: palette.teal[30],
  },
  asprak: {
    label: 'Asisten Praktikum',
    headerBg: palette.pink[40],
    headerText: colors.bg,
    chipBg: palette.pink[80],
    chipText: palette.pink[30],
  },
  praktikan: {
    label: 'Praktikan',
    headerBg: palette.teal[80],
    headerText: palette.teal[30],
    chipBg: palette.teal[95],
    chipText: palette.teal[30],
  },
};

const NOTIF_ROUTE = {
  aslab: '/aslab/notifikasi',
  asprak: '/asisten/notifikasi',
  praktikan: '/praktikan/notifikasi',
} as const;

function toRoleKey(role?: string): RoleKey {
  if (role === 'aslab') return 'aslab';
  if (role === 'asprak' || role === 'asisten') return 'asprak'; // 'asisten' = akun lama
  return 'praktikan';
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View
      style={styles.infoRow}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Ionicons name={icon} size={20} color={colors.textMuted} />
      <Text style={styles.infoText} numberOfLines={1} ellipsizeMode="tail">
        {value}
      </Text>
    </View>
  );
}

export default function ProfileScreen() {
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const [loggingOut, setLoggingOut] = useState(false);

  const nama = profile?.nama ?? 'Pengguna';
  const roleKey = toRoleKey(profile?.role);
  const theme = ROLE_THEME[roleKey];
  const isPraktikan = roleKey === 'praktikan';
  const initials = nama
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('') || 'U';

  const logoutAndReturnToLogin = async () => {
    setLoggingOut(true);
    try {
      await logoutUser();
      router.replace('/login');
    } catch (error) {
      Alert.alert('Gagal keluar', pesanErrorAuth(error));
    } finally {
      setLoggingOut(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Keluar dari akun?',
      'Kamu perlu login kembali untuk menggunakan aplikasi.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Keluar',
          style: 'destructive',
          onPress: () => {
            void logoutAndReturnToLogin();
          },
        },
      ],
    );
  };

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.headerBg,
            paddingTop: insets.top + Spacing.four,
          },
        ]}
      >
        <View style={[styles.notifSlot, { top: insets.top + Spacing.four }]}>
          <HeaderNotifikasi
            jumlahBelumDibaca={0}
            onPress={() => router.push(NOTIF_ROUTE[roleKey])}
          />
        </View>
        <Text style={[styles.title, { color: theme.headerText }]}>Profil</Text>

        <View style={styles.avatar}>
          {/* Kalau nanti ada foto profil, ganti Text ini dengan <Image /> */}
          <Text style={[styles.avatarText, { color: theme.chipText }]}>
            {initials}
          </Text>
        </View>

        <View style={[styles.roleChip, { backgroundColor: theme.chipBg }]}>
          <Text style={[styles.roleText, { color: theme.chipText }]}>
            {theme.label}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        <InfoRow icon="person-outline" label="Nama lengkap" value={nama} />
        {isPraktikan ? (
          <InfoRow
            icon="id-card-outline"
            label="NIM"
            value={profile?.nim ?? '-'}
          />
        ) : null}
        <InfoRow icon="mail-outline" label="Email" value={profile?.email ?? '-'} />

        <Button
          title="Keluar"
          variant="primary"
          onPress={handleLogout}
          disabled={loggingOut}
          loading={loggingOut}
          style={styles.logoutButton}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    alignItems: 'center',
    gap: 12,
    paddingBottom: Spacing.five,
    borderBottomLeftRadius: 80,
    borderBottomRightRadius: 80,
    zIndex: 1,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
    notifSlot: {
    position: 'absolute',
    right: Spacing.four,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
},
  title: {
    fontSize: 24,
    fontWeight: '900',
    marginBottom: 4,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 34,
    fontWeight: '800',
  },
  roleChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  roleText: {
    fontSize: 13,
    fontWeight: '700',
  },
  body: {
    gap: 14,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.five,
    paddingBottom: 28,
  },
  infoRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 25,
    backgroundColor: colors.bg,
  },
  infoText: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
  },
  logoutButton: {
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    marginTop: Spacing.four,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});