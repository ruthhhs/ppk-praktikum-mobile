import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors } from '@/constants/theme';
import type { StatusLokasi } from '@/data/lokasi';

export type JenisKondisiLokasiPresensi =
  | 'memuat'
  | 'menunggu_koordinat'
  | 'izin_ditolak'
  | 'layanan_mati'
  | 'galat_lokasi'
  | 'lab_memuat'
  | 'lab_galat'
  | 'lab_tidak_aktif'
  | 'lokasi_mock'
  | 'akurasi_buruk'
  | 'di_luar_radius'
  | 'siap_valid';

export interface BannerKondisiPresensiProps {
  jenis: JenisKondisiLokasiPresensi;
  judul: string;
  pesan: string;
  statusLokasi: StatusLokasi;
  izinkanSegarkanSaatMemuat?: boolean;
  onMintaIzin: () => void;
  onSegarkan: () => void;
  onBukaPengaturan?: () => void;
}

export interface BannerJaringanProps {
  pesan: string;
  sedangMemuat?: boolean;
  onCobaLagi: () => void;
}

function bukaPengaturanSesuaiKondisi(statusLokasi: StatusLokasi) {
  if (Platform.OS === 'android' && statusLokasi === 'layanan_mati') {
    void Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(
      () => Linking.openSettings(),
    );
    return;
  }
  void Linking.openSettings();
}

export function BannerJaringanOffline({
  pesan,
  sedangMemuat = false,
  onCobaLagi,
}: BannerJaringanProps) {
  return (
    <View
      style={[styles.banner, styles.bannerError]}
      accessibilityRole="alert"
    >
      <View style={styles.headerRow}>
        <Ionicons
          name="cloud-offline-outline"
          size={18}
          color={colors.primary}
        />
        <Text style={[styles.title, styles.titleError]}>
          Koneksi Jaringan Terganggu
        </Text>
      </View>
      <Text style={styles.body}>{pesan}</Text>
      <View style={styles.actionsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Coba lagi hubungkan jaringan"
          accessibilityState={{ disabled: sedangMemuat }}
          disabled={sedangMemuat}
          onPress={onCobaLagi}
          style={({ pressed }) => [
            styles.button,
            styles.buttonPrimary,
            sedangMemuat && styles.buttonDisabled,
            pressed && !sedangMemuat && styles.pressed,
          ]}
        >
          {sedangMemuat ? (
            <ActivityIndicator size="small" color={colors.bg} />
          ) : (
            <Text style={styles.buttonPrimaryText}>Coba Lagi</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

export default function BannerKondisiPresensi({
  jenis,
  judul,
  pesan,
  statusLokasi,
  izinkanSegarkanSaatMemuat = false,
  onMintaIzin,
  onSegarkan,
  onBukaPengaturan,
}: BannerKondisiPresensiProps) {
  const sedangMenunggu =
    jenis === 'memuat' ||
    jenis === 'menunggu_koordinat' ||
    jenis === 'lab_memuat';
  const valid = jenis === 'siap_valid';
  const butuhPerhatianKritis =
    jenis === 'izin_ditolak' ||
    jenis === 'layanan_mati' ||
    jenis === 'galat_lokasi' ||
    jenis === 'lab_galat' ||
    jenis === 'lokasi_mock';

  const namaIkon: keyof typeof Ionicons.glyphMap = valid
    ? 'checkmark-circle-outline'
    : jenis === 'izin_ditolak'
      ? 'lock-closed-outline'
      : jenis === 'layanan_mati'
        ? 'locate-outline'
        : jenis === 'lokasi_mock'
          ? 'shield-outline'
          : jenis === 'di_luar_radius' || jenis === 'akurasi_buruk'
            ? 'navigate-circle-outline'
            : 'alert-circle-outline';

  const tampilkanTombolIzin =
    statusLokasi === 'izin_ditolak' || statusLokasi === 'menunggu_koordinat';
  const tampilkanTombolPengaturan =
    statusLokasi === 'izin_ditolak' || statusLokasi === 'layanan_mati';
  const tombolSegarkanNonaktif =
    statusLokasi === 'memuat' && !izinkanSegarkanSaatMemuat;

  const handlePengaturan = () => {
    if (onBukaPengaturan) {
      onBukaPengaturan();
      return;
    }
    bukaPengaturanSesuaiKondisi(statusLokasi);
  };

  return (
    <View
      style={[
        styles.banner,
        valid
          ? styles.bannerValid
          : butuhPerhatianKritis
            ? styles.bannerError
            : styles.bannerNeutral,
      ]}
      accessibilityRole={sedangMenunggu ? 'progressbar' : 'alert'}
    >
      <View style={styles.headerRow}>
        {sedangMenunggu ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Ionicons
            name={namaIkon}
            size={18}
            color={
              valid
                ? colors.text
                : butuhPerhatianKritis
                  ? colors.primary
                  : colors.text
            }
          />
        )}
        <Text
          style={[
            styles.title,
            butuhPerhatianKritis && !valid && styles.titleError,
          ]}
        >
          {judul}
        </Text>
      </View>

      <Text style={styles.body}>{pesan}</Text>

      <View style={styles.actionsRow}>
        {tampilkanTombolIzin ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              statusLokasi === 'izin_ditolak'
                ? 'Beri Izin Lokasi'
                : 'Aktifkan Lokasi'
            }
            onPress={onMintaIzin}
            style={({ pressed }) => [
              styles.button,
              styles.buttonPrimary,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.buttonPrimaryText}>
              {statusLokasi === 'izin_ditolak'
                ? 'Beri Izin Lokasi'
                : 'Aktifkan Lokasi'}
            </Text>
          </Pressable>
        ) : null}

        {tampilkanTombolPengaturan ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              statusLokasi === 'layanan_mati'
                ? 'Buka Pengaturan Lokasi GPS'
                : 'Buka Pengaturan Aplikasi'
            }
            onPress={handlePengaturan}
            style={({ pressed }) => [
              styles.button,
              styles.buttonSecondary,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.buttonSecondaryText}>
              {statusLokasi === 'layanan_mati'
                ? 'Nyalakan GPS'
                : 'Buka Pengaturan'}
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Segarkan pembacaan lokasi"
          accessibilityState={{ disabled: tombolSegarkanNonaktif }}
          disabled={tombolSegarkanNonaktif}
          onPress={onSegarkan}
          style={({ pressed }) => [
            styles.button,
            styles.buttonSecondary,
            tombolSegarkanNonaktif && styles.buttonDisabled,
            pressed && !tombolSegarkanNonaktif && styles.pressed,
          ]}
        >
          <Text style={styles.buttonSecondaryText}>
            {tombolSegarkanNonaktif
              ? 'Memeriksa...'
              : statusLokasi === 'memuat'
                ? 'Muat Ulang GPS'
                : statusLokasi === 'layanan_mati' || statusLokasi === 'galat'
                  ? 'Coba Lagi'
                  : 'Segarkan Lokasi'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  bannerValid: {
    backgroundColor: colors.highlight,
    borderColor: colors.text,
  },
  bannerNeutral: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
  },
  bannerError: {
    backgroundColor: colors.bg,
    borderColor: colors.primary,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  titleError: {
    color: colors.primary,
  },
  body: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  button: {
    flexGrow: 1,
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  buttonPrimary: {
    backgroundColor: colors.primary,
  },
  buttonPrimaryText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: '800',
  },
  buttonSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.text,
  },
  buttonSecondaryText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.85,
  },
});
