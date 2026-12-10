import { colors } from "@/constants/theme";
import { StyleSheet, Text, View } from "react-native";

export interface EmptySesiCardProps {
  pesan: string;
}

export default function EmptySesiCard({ pesan }: EmptySesiCardProps) {
  return (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>◇</Text>
      <Text style={styles.emptyText}>{pesan}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.soft,
    borderRadius: 14,
    paddingVertical: 28,
    paddingHorizontal: 20,
    gap: 8,
  },
  emptyIcon: {
    fontSize: 26,
    color: colors.accent,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
});
