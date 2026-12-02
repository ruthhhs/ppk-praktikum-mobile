import { View, Text, StyleSheet } from "react-native";
import { colors } from "@/constants/theme";
import { HeaderNotifikasi } from "@/components/notifikasi/HeaderNotifikasi";

type Props = {
  title: string;
  subtitle: string;
  jumlahBelumDibaca: number;
  onPressNotifikasi: () => void;
};

export default function AslabScreenHeader({
  title,
  subtitle,
  jumlahBelumDibaca,
  onPressNotifikasi,
}: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.brandRow}>
        <View style={styles.brandMark}>
          <Text style={styles.brandMarkText}>SIP!</Text>
        </View>
        <Text style={styles.brandName}>Sistem Informasi Praktikum</Text>
      </View>

      <View style={styles.titleBlock}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{title}</Text>
          <HeaderNotifikasi
            jumlahBelumDibaca={jumlahBelumDibaca}
            onPress={onPressNotifikasi}
          />
        </View>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  brandMark: {
    width: 42,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  brandMarkText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  brandName: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.1,
  },
  titleBlock: {
    gap: 6,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  title: {
    flex: 1,
    color: colors.text,
    fontSize: 27,
    lineHeight: 33,
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
});
