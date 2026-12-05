import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Button from '@/components/ui/Button';
import { colors } from '@/constants/theme';
import type { PerbaruiLaboratoriumInput } from '@/data/lokasi';

type Props = {
  laboratorium: PerbaruiLaboratoriumInput;
  sedangMenyimpan?: boolean;
  onTutup: () => void;
  onSimpan: (input: PerbaruiLaboratoriumInput) => Promise<void>;
};

export default function EditLaboratoriumModal({
  laboratorium,
  sedangMenyimpan = false,
  onTutup,
  onSimpan,
}: Props) {
  const [lat, setLat] = useState(String(laboratorium.lat));
  const [lng, setLng] = useState(String(laboratorium.lng));
  const [radius, setRadius] = useState(String(laboratorium.radiusMeter));
  const [galat, setGalat] = useState('');

  async function simpan() {
    const latAngka = Number(lat.trim().replace(',', '.'));
    const lngAngka = Number(lng.trim().replace(',', '.'));
    const radiusAngka = Number(radius.trim());

    if (!Number.isFinite(latAngka) || latAngka < -90 || latAngka > 90) {
      setGalat('Lintang harus berupa angka antara -90 dan 90.');
      return;
    }

    if (!Number.isFinite(lngAngka) || lngAngka < -180 || lngAngka > 180) {
      setGalat('Bujur harus berupa angka antara -180 dan 180.');
      return;
    }

    if (
      !Number.isInteger(radiusAngka) ||
      radiusAngka < 25 ||
      radiusAngka > 500
    ) {
      setGalat('Radius harus bilangan bulat antara 25 dan 500 meter.');
      return;
    }

    setGalat('');

    try {
      await onSimpan({
        lat: latAngka,
        lng: lngAngka,
        radiusMeter: radiusAngka,
      });
    } catch {
      setGalat('Perubahan gagal disimpan. Coba lagi.');
    }
  }

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onTutup}
    >
      <View style={styles.lapisan}>
        <Pressable
          style={styles.latar}
          onPress={onTutup}
          accessibilityRole="button"
          accessibilityLabel="Tutup form edit laboratorium"
        />
        <View style={styles.kartu}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={styles.judul}>Edit lokasi laboratorium</Text>
            <Text style={styles.petunjuk}>
              Masukkan koordinat dan radius presensi dalam meter.
            </Text>

            <Text style={styles.label}>Lintang</Text>
            <TextInput
              value={lat}
              onChangeText={setLat}
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
              style={styles.input}
              accessibilityLabel="Lintang laboratorium"
            />

            <Text style={styles.label}>Bujur</Text>
            <TextInput
              value={lng}
              onChangeText={setLng}
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
              style={styles.input}
              accessibilityLabel="Bujur laboratorium"
            />

            <Text style={styles.label}>Radius presensi (meter)</Text>
            <TextInput
              value={radius}
              onChangeText={setRadius}
              keyboardType="number-pad"
              style={styles.input}
              accessibilityLabel="Radius presensi dalam meter"
            />

            {galat ? <Text style={styles.galat}>{galat}</Text> : null}

            <View style={styles.tombol}>
              <Button
                title="Batal"
                variant="secondary"
                onPress={onTutup}
                disabled={sedangMenyimpan}
              />
              <Button
                title="Simpan perubahan"
                onPress={() => void simpan()}
                loading={sedangMenyimpan}
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  lapisan: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  latar: {
...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  kartu: {
    maxHeight: '90%',
    borderRadius: 16,
    padding: 20,
    backgroundColor: colors.bg,
  },
  judul: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  petunjuk: {
    color: colors.textMuted,
    marginTop: 6,
    marginBottom: 16,
  },
  label: {
    color: colors.text,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    color: colors.text,
    backgroundColor: colors.bg,
  },
  galat: {
    color: colors.primary,
    marginTop: 12,
  },
  tombol: {
    gap: 10,
    marginTop: 20,
    marginBottom: 4,
  },
});