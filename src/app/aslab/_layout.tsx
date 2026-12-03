import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { colors } from '@/constants/theme';

export default function AslabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.bg,
          borderTopColor: colors.border,
        },
      }}
    >
      <Tabs.Screen
        name="beranda"
        options={{
          title: 'Beranda',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="praktikum"
        options={{
          title: 'Praktikum',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="book-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="asprak"
        options={{
          title: 'Asprak',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="people-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="keuangan"
        options={{
          title: 'Keuangan',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="wallet-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profil"
        options={{
          title: 'Profil',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen name="index" options={{ href: null }} />
      <Tabs.Screen name="notifikasi" options={{ href: null }} />
      <Tabs.Screen name="detail-kelas" options={{ href: null }} />
      <Tabs.Screen name="detail-praktikum" options={{ href: null }} />
      <Tabs.Screen name="detail-asprak" options={{ href: null }} />
      <Tabs.Screen name="jadwal-kelas" options={{ href: null }} />
      <Tabs.Screen name="kelola-csv" options={{ href: null }} />
      <Tabs.Screen name="export-csv" options={{ href: null }} />
      <Tabs.Screen name="peta" options={{ href: null }} />
      <Tabs.Screen name="bulk-lab" options={{ href: null }} />
      <Tabs.Screen name="bulk-praktikan" options={{ href: null }} />
      <Tabs.Screen name="bulk-asprak" options={{ href: null }} />
    </Tabs>
  );
}
