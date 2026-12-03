import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { File } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';

import { colors } from '@/constants/theme';
import { parseCsv } from '@/services/bulk-import/csvParser';
import type { ImportKind } from '@/services/bulk-import/csvValidator';
import { downloadCsvTemplate } from '@/utils/downloadTemplate';

type Props = {
  kind: ImportKind;
  onCsvLoaded: (filename: string, headers: string[], rows: Record<string, string>[]) => void;
  onError: (message: string) => void;
};

export default function ImportCsvPicker({ kind, onCsvLoaded, onError }: Props) {
  const [loading, setLoading] = useState(false);

  async function pilihCsv() {
    try {
      setLoading(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;

      const asset = result.assets[0];
      const content = await new File(asset.uri).text();
      const parsed = parseCsv(content);
      onCsvLoaded(asset.name, parsed.headers, parsed.rows);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'File CSV tidak dapat dibaca.');
    } finally {
      setLoading(false);
    }
  }

  async function unduhTemplate() {
    try {
      setLoading(true);
      const result = await downloadCsvTemplate(kind);
      if (result === 'cancelled') return;

      const message =
        result === 'android'
          ? 'Template tersimpan di folder yang dipilih.'
          : result === 'ios'
            ? 'Template tersimpan di Files > Di iPhone Saya > SIP!.'
            : 'Unduhan template dimulai di browser.';
      Alert.alert(
        result === 'web' ? 'Unduhan dimulai' : 'Template tersimpan',
        message,
      );
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Template CSV gagal disiapkan.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        disabled={loading}
        onPress={pilihCsv}
        style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, loading && styles.disabled]}
      >
        {loading ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.primaryText}>Pilih file CSV</Text>}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={loading}
        onPress={unduhTemplate}
        style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed, loading && styles.disabled]}
      >
        <Text style={styles.secondaryText}>Unduh template</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  primaryButton: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryText: { color: colors.bg, fontSize: 14, fontWeight: '700' },
  secondaryButton: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.55 },
});