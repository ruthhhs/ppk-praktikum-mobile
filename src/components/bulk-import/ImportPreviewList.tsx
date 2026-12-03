import { FlatList, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import type { ImportField, ImportRow } from '@/services/bulk-import/csvValidator';
import ImportPreviewItem from './ImportPreviewItem';

type Props = {
  rows: ImportRow[];
  fields: ImportField[];
  onChange: (id: string, field: string, value: string) => void;
  onToggle: (id: string) => void;
};

export default function ImportPreviewList({ rows, fields, onChange, onToggle }: Props) {
  return (
    <FlatList
      contentContainerStyle={styles.content}
      data={rows}
      keyExtractor={(row) => row.id}
      keyboardShouldPersistTaps="handled"
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Belum ada data untuk ditinjau</Text>
          <Text style={styles.emptyText}>Pilih file CSV, lalu periksa setiap baris sebelum menyimpan.</Text>
        </View>
      }
      renderItem={({ item }) => (
        <ImportPreviewItem
          fields={fields}
          onChange={(field, value) => onChange(item.id, field, value)}
          onToggle={() => onToggle(item.id)}
          row={item}
        />
      )}
      showsVerticalScrollIndicator={false}
      style={styles.list}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingHorizontal: 18, paddingBottom: 16, gap: 12 },
  empty: { padding: 22, alignItems: 'center', gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
});