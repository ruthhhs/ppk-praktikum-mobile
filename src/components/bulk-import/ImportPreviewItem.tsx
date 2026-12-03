import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '@/constants/theme';
import type { ImportField, ImportRow } from '@/services/bulk-import/csvValidator';

type Props = {
  row: ImportRow;
  fields: ImportField[];
  onChange: (field: string, value: string) => void;
  onToggle: () => void;
};

export default function ImportPreviewItem({ row, fields, onChange, onToggle }: Props) {
  return (
    <View style={[styles.card, row.error ? styles.invalidCard : null]}>
      <View style={styles.cardHeader}>
        <Text style={styles.rowTitle}>Baris {row.id.replace('csv-row-', '')}</Text>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: row.accepted, disabled: !!row.error }}
          disabled={!!row.error}
          onPress={onToggle}
          style={({ pressed }) => [
            styles.statusButton,
            row.accepted ? styles.accepted : styles.rejected,
            !!row.error && styles.disabled,
            pressed && !row.error && styles.pressed,
          ]}
        >
          <Text style={styles.statusText}>{row.accepted ? '✓ Dipilih' : 'Tidak dipilih'}</Text>
        </Pressable>
      </View>
      {fields.map((field) => (
        <View key={field.key} style={styles.field}>
          <Text style={styles.label}>{field.label}{field.required ? ' *' : ''}</Text>
          <TextInput
            accessibilityLabel={`${field.label}, baris ${row.id}`}
            autoCapitalize={field.key === 'uid' || field.key === 'email' || field.key === 'nim' ? 'none' : 'sentences'}
            keyboardType={
                field.key === 'email'
                  ? 'email-address'
                  : ['latitude', 'longitude', 'radiusmeter'].includes(field.key)
                ? 'decimal-pad'
                : 'default'
            }
            onChangeText={(value) => onChange(field.key, value)}
            style={styles.input}
            value={row.values[field.key] ?? ''}
          />
        </View>
      ))}
      {!!row.error && <Text style={styles.error}>{row.error}</Text>}
      {!!row.result && <Text style={styles.result}>{row.result}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  invalidCard: { borderColor: colors.primary },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  statusButton: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 18 },
  accepted: { backgroundColor: colors.highlight },
  rejected: { backgroundColor: colors.surface },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.75 },
  statusText: { color: colors.text, fontSize: 11, fontWeight: '700' },
  field: { gap: 5 },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    paddingHorizontal: 10,
    color: colors.text,
    fontSize: 14,
  },
  error: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  result: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
});