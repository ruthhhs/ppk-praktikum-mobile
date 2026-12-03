import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, palette } from "../../constants/theme";

export type FilterChipOption<T extends string> = {
  id: T;
  label: string;
};

type FilterChipsProps<T extends string> = {
  options: readonly FilterChipOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
};

export default function FilterChips<T extends string>({
  options,
  selected,
  onSelect,
}: FilterChipsProps<T>) {
  return (
    <View style={styles.container} accessibilityRole="tablist">
      {options.map((option) => {
        const isSelected = selected === option.id;

        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(option.id)}
            style={({ pressed }) => [
              styles.button,
              isSelected && styles.buttonSelected,
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={[styles.label, isSelected && styles.labelSelected]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flexDirection: "row",
    padding: 5,
    borderRadius: 12,
    backgroundColor: palette.teal[100],
    gap: 5,
  },
  button: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 9,
  },
  buttonSelected: {
    backgroundColor: colors.primary,
  },
  buttonPressed: {
    opacity: 0.76,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  labelSelected: {
    color: colors.surface,
    fontWeight: "800",
  },
});
