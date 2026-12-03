import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';

type Props = {
  selectedCount: number;
  saving: boolean;
  onSelectValid: () => void;
  onClear: () => void;
  onImport: () => void;
};

export default function ImportActionBar({
  selectedCount,
  saving,
  onSelectValid,
  onClear,
  onImport,
}: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.selectionActions}>
        <Pressable accessibilityRole="button" disabled={saving} onPress={onSelectValid}>
          <Text style={styles.link}>Pilih semua yang valid</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={saving} onPress={onClear}>
          <Text style={styles.link}>Kosongkan pilihan</Text>
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={saving || selectedCount === 0}
        onPress={onImport}
        style={({ pressed }) => [
          styles.importButton,
          (saving || selectedCount === 0) && styles.disabled,
          pressed && selectedCount > 0 && !saving && styles.pressed,
        ]}
      >
        <Text style={styles.importText}>
          {saving ? 'Menyimpan...' : `Simpan ${selectedCount} baris terpilih`}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, borderTopWidth: 1, borderTopColor: colors.border, gap: 12, backgroundColor: colors.bg },
  selectionActions: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  link: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  importButton: { minHeight: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary },
  importText: { color: colors.bg, fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
});