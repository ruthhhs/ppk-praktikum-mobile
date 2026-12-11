import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { WARNA, globalStyles } from "../../styles/global";

type HeaderDaftarProps = {
  title: string;
  resultCount: number;
  searchPlaceholder: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  onAddPress: () => void;
  actionLabel?: string;
};

export default function HeaderDaftar({
  title,
  resultCount,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  onAddPress,
  actionLabel = "+ Tambah",
}: HeaderDaftarProps) {
  return (
    <View style={styles.container}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>{title}</Text>
          <Text style={styles.helper}>{resultCount} data ditemukan</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onAddPress}
          style={({ pressed }) => [
            styles.addButton,
            pressed && globalStyles.buttonPressed,
          ]}
        >
          <Text style={styles.addButtonText}>{actionLabel}</Text>
        </Pressable>
      </View>

      <TextInput
        accessibilityLabel={searchPlaceholder}
        value={searchValue}
        onChangeText={onSearchChange}
        placeholder={searchPlaceholder}
        placeholderTextColor={WARNA.textMuted}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 4,
  },

  sectionHeading: {
    flex: 1,
    gap: 4,
  },

  sectionTitle: {
    color: WARNA.text,
    fontSize: 17,
    fontWeight: "800",
  },

  helper: {
    color: WARNA.textMuted,
    fontSize: 11,
    lineHeight: 17,
  },

  addButton: {
    backgroundColor: WARNA.primary,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },

  addButtonText: {
    color: WARNA.surface,
    fontSize: 12,
    fontWeight: "800",
  },

  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: WARNA.border,
    borderRadius: 11,
    paddingHorizontal: 13,
    color: WARNA.text,
    fontSize: 13,
    backgroundColor: WARNA.bg,
  },
});
