import { HeaderNotifikasi } from "@/components/notifikasi/HeaderNotifikasi";
import { ROLE_THEME, type RoleKey } from "@/constants/roleTheme";
import { colors, Spacing } from "@/constants/theme";
import { Image } from "expo-image";
import {
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from "react-native";

type HeaderBerandaProps = {
  nama: string;
  role: RoleKey;
  nim?: string | null;
  jumlahBelumDibaca: number;
  onPressNotifikasi: () => void;
  style?: StyleProp<ViewStyle>;
};

export function HeaderBeranda({
  nama,
  role,
  nim,
  jumlahBelumDibaca,
  onPressNotifikasi,
  style,
}: HeaderBerandaProps) {
  const tema = ROLE_THEME[role];

  return (
    <View style={[styles.container, style]}>
      <View style={styles.identityRow}>
        <Image
          source={require("../../../assets/LOGO-SIP.png")}
          style={styles.logo}
          contentFit="contain"
          accessibilityLabel="Logo SIP!"
        />
        <View style={styles.identity}>
          <Text style={styles.greeting} numberOfLines={1}>
            Halo, {nama.trim().split(/\s+/)[0] || "Pengguna"}!
          </Text>
          {role === "praktikan" ? (
            <Text style={styles.nim} numberOfLines={1}>
              NIM {nim?.trim() || "-"}
            </Text>
          ) : (
            <View style={[styles.roleChip, { backgroundColor: tema.chipBg }]}>
              <Text
                style={[styles.roleText, { color: tema.chipText }]}
                numberOfLines={1}
              >
                {tema.label}
              </Text>
            </View>
          )}
        </View>
        <View style={styles.notification}>
          <HeaderNotifikasi
            jumlahBelumDibaca={jumlahBelumDibaca}
            onPress={onPressNotifikasi}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.two,
    marginTop: Spacing.two,
    marginBottom: Spacing.three,
  },
  identityRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  logo: {
    width: 52,
    height: 38,
  },
  identity: {
    flex: 1,
    gap: 3,
  },
  greeting: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 22,
  },
  nim: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  roleChip: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  roleText: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: "800",
  },
  notification: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
