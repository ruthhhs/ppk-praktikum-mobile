import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/constants/theme';
import type { TitikKoordinat } from '@/data/lokasi';

type Props = {
  koordinat: TitikKoordinat | null;
};

export default function PetaPratinjauPresensi({ koordinat }: Props) {
  if (!koordinat) {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderText}>
          Peta muncul setelah lokasi perangkat terbaca.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.wadah}>
      <MapView
        key={`${koordinat.lat},${koordinat.lng}`}
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={{
          latitude: koordinat.lat,
          longitude: koordinat.lng,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        }}
        zoomEnabled
        scrollEnabled
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsCompass={false}
        showsScale={false}
        showsUserLocation={false}
      >
        <Marker
          coordinate={{
            latitude: koordinat.lat,
            longitude: koordinat.lng,
          }}
          pinColor={colors.primary}
        />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wadah: {
    height: 180,
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  placeholder: {
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  placeholderText: {
    color: colors.textMuted,
    textAlign: 'center',
  },
});