import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import type { ImportRow } from '@/services/bulk-import/csvValidator';

type Props = {
  filename: string;
  rows: ImportRow[];
};

export default function ImportSummary({ filename, rows }: Props) {
  const valid = rows.filter((row) => !row.error).length;
  const selected = rows.filter((row) => row.accepted && !row.error).length;
  const invalid = rows.length - valid;

  return (
    <View style={styles.container}>
      <Text numberOfLines={1} style={styles.filename}>{filename || 'Belum ada file dipilih'}</Text>
      <View style={styles.counts}>
        <Text style={styles.count}>{rows.length} baris</Text>
        <Text style={styles.valid}>{valid} valid</Text>
        <Text style={styles.invalid}>{invalid} perlu diperbaiki</Text>
        <Text style={styles.selected}>{selected} dipilih</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8, padding: 14, borderRadius: 12, backgroundColor: colors.surface },
  filename: { color: colors.text, fontSize: 13, fontWeight: '700' },
  counts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  count: { color: colors.textMuted, fontSize: 11 },
  valid: { color: colors.text, fontSize: 11, fontWeight: '600' },
  invalid: { color: colors.primary, fontSize: 11, fontWeight: '600' },
  selected: { color: colors.text, fontSize: 11, fontWeight: '600' },
});