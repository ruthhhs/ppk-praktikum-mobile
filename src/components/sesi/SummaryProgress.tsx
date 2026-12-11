import { colors, palette } from "@/constants/theme";
import { StyleSheet, Text, View } from "react-native";

export type SummaryStatTone = "default" | "highlight" | "danger";

export interface SummaryStat {
  label: string;
  value: number | string;
  tone?: SummaryStatTone;
}

export interface SummaryProgressProps {
  jumlahHadir: number;
  jumlahTotal: number;
  eyebrow?: string;
  caption?: string;
  stats?: SummaryStat[];
}

export default function SummaryProgress({
  jumlahHadir,
  jumlahTotal,
  eyebrow = "TOTAL KEHADIRAN",
  caption = "praktikan hadir",
  stats = [],
}: SummaryProgressProps) {
  const persentase =
    jumlahTotal > 0 ? Math.round((jumlahHadir / jumlahTotal) * 100) : 0;
  const persentaseBar = Math.min(100, Math.max(0, persentase));

  return (
    <View style={styles.summaryCard}>
      <View style={styles.summaryTop}>
        <View>
          <Text style={styles.summaryEyebrow}>{eyebrow}</Text>
          <Text style={styles.summaryCount}>
            {jumlahHadir}
            <Text style={styles.summaryTotal}> / {jumlahTotal}</Text>
          </Text>
          <Text style={styles.summaryCaption}>{caption}</Text>
        </View>
        <View style={styles.percentCircle}>
          <Text style={styles.percentValue}>{persentase}%</Text>
        </View>
      </View>

      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${persentaseBar}%` as `${number}%` },
          ]}
        />
      </View>

      {stats.length > 0 ? (
        <View style={styles.summaryStatsRow}>
          {stats.map((stat, index) => (
            <View key={`${stat.label}-${index}`} style={styles.statItem}>
              {index > 0 ? <Text style={styles.statSeparator}>·</Text> : null}
              <Text
                style={[
                  styles.statText,
                  stat.tone === "highlight" && styles.statTextHighlight,
                  stat.tone === "danger" && styles.statTextDanger,
                ]}
              >
                {stat.value} {stat.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    marginTop: 14,
    padding: 18,
    borderRadius: 20,
    backgroundColor: colors.text,
  },
  summaryTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  summaryEyebrow: {
    color: colors.textLight,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  summaryCount: {
    color: colors.surface,
    fontSize: 31,
    lineHeight: 37,
    fontWeight: "800",
    marginTop: 5,
  },
  summaryTotal: {
    color: colors.textLight,
    fontSize: 18,
    fontWeight: "600",
  },
  summaryCaption: {
    color: colors.textLight,
    fontSize: 11,
    marginTop: 1,
  },
  percentCircle: {
    width: 60,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.highlight,
    borderRadius: 30,
  },
  percentValue: {
    color: colors.highlight,
    fontSize: 14,
    fontWeight: "800",
  },
  progressTrack: {
    height: 7,
    overflow: "hidden",
    borderRadius: 99,
    backgroundColor: "rgba(254, 255, 224, 0.2)",
  },
  progressFill: {
    height: "100%",
    borderRadius: 99,
    backgroundColor: colors.highlight,
  },
  summaryStatsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    marginTop: 10,
  },
  statItem: {
    flexDirection: "row",
    alignItems: "center",
  },
  statSeparator: {
    color: colors.textLight,
    fontSize: 11,
    fontWeight: "700",
    marginHorizontal: 6,
  },
  statText: {
    color: colors.surface,
    fontSize: 11,
    lineHeight: 17,
    fontWeight: "700",
  },
  statTextHighlight: {
    color: colors.highlight,
    fontWeight: "800",
  },
  statTextDanger: {
    color: palette.pink[60],
    fontWeight: "800",
  },
});
