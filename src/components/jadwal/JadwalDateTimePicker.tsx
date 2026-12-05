import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors } from "../../constants/theme";

const NAMA_HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const JAM = Array.from({ length: 24 }, (_, index) =>
  String(index).padStart(2, "0"),
);
const MENIT = Array.from({ length: 60 }, (_, index) =>
  String(index).padStart(2, "0"),
);
const TINGGI_ITEM = 44;
const PADDING_RODA = TINGGI_ITEM * 2;
const TINGGI_RODA = TINGGI_ITEM * 5;

export type ModePemilihTanggalWaktu = "tanggal" | "waktu";

type FieldProps = {
  label: string;
  mode: ModePemilihTanggalWaktu;
  value: string;
  placeholder: string;
  disabled?: boolean;
  onPress: () => void;
};

type PickerProps = {
  visible: boolean;
  mode: ModePemilihTanggalWaktu;
  value: string;
  onClose: () => void;
  onConfirm: (value: string) => void;
};

export function tanggalHariIniJakarta(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function parseTanggal(value: string): Date | null {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!cocok) return null;

  const tahun = Number(cocok[1]);
  const bulan = Number(cocok[2]);
  const hari = Number(cocok[3]);
  const date = new Date(tahun, bulan - 1, hari);

  if (
    date.getFullYear() !== tahun ||
    date.getMonth() !== bulan - 1 ||
    date.getDate() !== hari
  ) {
    return null;
  }

  return date;
}

function tanggalKeString(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function formatTanggal(value: string): string {
  const date = parseTanggal(value);
  if (!date) return "Pilih tanggal";

  return `${date.getDate()} ${NAMA_BULAN[date.getMonth()]} ${date.getFullYear()}`;
}

function parseWaktu(value: string): { jam: string; menit: string } {
  const cocok = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return cocok ? { jam: cocok[1], menit: cocok[2] } : { jam: "08", menit: "00" };
}

export function JadwalDateTimeField({
  label,
  mode,
  value,
  placeholder,
  disabled = false,
  onPress,
}: FieldProps) {
  const nilaiTampil =
    mode === "tanggal" ? formatTanggal(value) : value || placeholder;

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.fieldButton,
          disabled && styles.disabled,
          pressed && !disabled && styles.pressed,
        ]}
      >
        <Text style={[styles.fieldValue, !value && styles.placeholder]}>
          {nilaiTampil}
        </Text>
        <Text style={styles.fieldIcon}>
          {mode === "tanggal" ? "▦" : "◷"}
        </Text>
      </Pressable>
    </View>
  );
}

export function JadwalDateTimePicker({
  visible,
  mode,
  value,
  onClose,
  onConfirm,
}: PickerProps) {
  if (!visible) return null;

  return (
    <JadwalDateTimePickerContent
      key={`${mode}-${value}`}
      mode={mode}
      value={value}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}

function JadwalDateTimePickerContent({
  mode,
  value,
  onClose,
  onConfirm,
}: Omit<PickerProps, "visible">) {
  const today = tanggalHariIniJakarta();
  const initialDate =
    parseTanggal(value) ?? parseTanggal(today) ?? new Date();
  const initialWaktu = parseWaktu(value);
  const [tanggalTerpilih, setTanggalTerpilih] = useState(() =>
    tanggalKeString(initialDate),
  );
  const [bulanTampil, setBulanTampil] = useState(() => {
    return new Date(initialDate.getFullYear(), initialDate.getMonth(), 1);
  });
  const [jam, setJam] = useState(initialWaktu.jam);
  const [menit, setMenit] = useState(initialWaktu.menit);
  const jamRef = useRef<ScrollView>(null);
  const menitRef = useRef<ScrollView>(null);
  const offsetJam = useRef(Number(initialWaktu.jam) * TINGGI_ITEM);
  const offsetMenit = useRef(Number(initialWaktu.menit) * TINGGI_ITEM);

  useEffect(() => {
    if (mode !== "waktu") return;

    const frame = requestAnimationFrame(() => {
      jamRef.current?.scrollTo({ y: offsetJam.current, animated: false });
      menitRef.current?.scrollTo({ y: offsetMenit.current, animated: false });
    });

    return () => cancelAnimationFrame(frame);
  }, [mode]);

  const calendarCells = useMemo(() => {
    const offset = new Date(
      bulanTampil.getFullYear(),
      bulanTampil.getMonth(),
      1,
    ).getDay();
    const totalHari = new Date(
      bulanTampil.getFullYear(),
      bulanTampil.getMonth() + 1,
      0,
    ).getDate();

    return [
      ...Array.from({ length: offset }, () => null as number | null),
      ...Array.from({ length: totalHari }, (_, index) => index + 1),
    ];
  }, [bulanTampil]);

  function ubahBulan(delta: number) {
    setBulanTampil(
      (current) =>
        new Date(
          current.getFullYear(),
          current.getMonth() + delta,
          1,
        ),
    );
  }

  function pilihIndeks(
    offset: number,
    maksimum: number,
    setter: (value: string) => void,
  ): number {
    const index = Math.max(
      0,
      Math.min(maksimum, Math.round(offset / TINGGI_ITEM)),
    );
    setter(String(index).padStart(2, "0"));
    return index;
  }

  function simpanTanggal() {
    if (tanggalTerpilih < today) return;
    onConfirm(tanggalTerpilih);
  }

  function simpanWaktu() {
    const jamIndex = pilihIndeks(offsetJam.current, 23, setJam);
    const menitIndex = pilihIndeks(offsetMenit.current, 59, setMenit);
    onConfirm(
      `${String(jamIndex).padStart(2, "0")}:${String(menitIndex).padStart(2, "0")}`,
    );
  }

  const bulanMinimum = today.slice(0, 7);
  const bulanTampilKey = `${bulanTampil.getFullYear()}-${String(
    bulanTampil.getMonth() + 1,
  ).padStart(2, "0")}`;
  const bulanSebelumnyaNonaktif = bulanTampilKey <= bulanMinimum;
  const tanggalTidakValid =
    mode === "tanggal" && tanggalTerpilih < today;

  return (
    <View style={styles.modalCard}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {mode === "tanggal" ? "Pilih tanggal" : "Pilih waktu"}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tutup pemilih"
              onPress={onClose}
              hitSlop={8}
            >
              <Text style={styles.close}>✕</Text>
            </Pressable>
          </View>

          {mode === "tanggal" ? (
            <View>
              <View style={styles.monthHeader}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Bulan sebelumnya"
                  accessibilityState={{ disabled: bulanSebelumnyaNonaktif }}
                  disabled={bulanSebelumnyaNonaktif}
                  onPress={() => ubahBulan(-1)}
                  style={[
                    styles.monthButton,
                    bulanSebelumnyaNonaktif && styles.disabled,
                  ]}
                >
                  <Text style={styles.monthArrow}>‹</Text>
                </Pressable>
                <Text style={styles.monthTitle}>
                  {NAMA_BULAN[bulanTampil.getMonth()]}{" "}
                  {bulanTampil.getFullYear()}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Bulan berikutnya"
                  onPress={() => ubahBulan(1)}
                  style={styles.monthButton}
                >
                  <Text style={styles.monthArrow}>›</Text>
                </Pressable>
              </View>

              <View style={styles.calendarGrid}>
                {NAMA_HARI.map((hari) => (
                  <Text key={hari} style={styles.weekday}>
                    {hari}
                  </Text>
                ))}
                {calendarCells.map((day, index) => {
                  if (day === null) {
                    return <View key={`kosong-${index}`} style={styles.dayCell} />;
                  }

                  const date = new Date(
                    bulanTampil.getFullYear(),
                    bulanTampil.getMonth(),
                    day,
                  );
                  const iso = tanggalKeString(date);
                  const disabled = iso < today;
                  const selected = iso === tanggalTerpilih;

                  return (
                    <Pressable
                      key={iso}
                      accessibilityRole="button"
                      accessibilityLabel={`${day} ${NAMA_BULAN[bulanTampil.getMonth()]} ${bulanTampil.getFullYear()}`}
                      accessibilityState={{ disabled, selected }}
                      disabled={disabled}
                      onPress={() => setTanggalTerpilih(iso)}
                      style={[
                        styles.dayCell,
                        selected && styles.daySelected,
                        disabled && styles.dayDisabled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          selected && styles.dayTextSelected,
                          disabled && styles.dayTextDisabled,
                        ]}
                      >
                        {day}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : (
            <View>
              <Text style={styles.hint}>
                Geser angka untuk memilih jam dan menit.
              </Text>
              <View style={styles.wheelLabels}>
                <Text style={styles.wheelLabel}>JAM</Text>
                <Text style={styles.wheelLabel}>MENIT</Text>
              </View>
              <View style={styles.wheelContainer}>
                <View pointerEvents="none" style={styles.wheelSelection} />
                <ScrollView
                  ref={jamRef}
                  style={styles.wheelColumn}
                  contentContainerStyle={styles.wheelContent}
                  showsVerticalScrollIndicator={false}
                  snapToInterval={TINGGI_ITEM}
                  decelerationRate="fast"
                  bounces={false}
                  nestedScrollEnabled
                  onScroll={(event) => {
                    offsetJam.current = event.nativeEvent.contentOffset.y;
                  }}
                  scrollEventThrottle={16}
                  onScrollEndDrag={(event) =>
                    pilihIndeks(
                      event.nativeEvent.contentOffset.y,
                      23,
                      setJam,
                    )
                  }
                  onMomentumScrollEnd={(event) =>
                    pilihIndeks(
                      event.nativeEvent.contentOffset.y,
                      23,
                      setJam,
                    )
                  }
                >
                  {JAM.map((item) => (
                    <Pressable
                      key={item}
                      accessibilityRole="button"
                      onPress={() => {
                        setJam(item);
                        const offset = Number(item) * TINGGI_ITEM;
                        offsetJam.current = offset;
                        jamRef.current?.scrollTo({ y: offset, animated: false });
                      }}
                      style={styles.wheelItem}
                    >
                      <Text
                        style={[
                          styles.wheelNumber,
                          jam === item && styles.wheelNumberSelected,
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <Text style={styles.colon}>:</Text>

                <ScrollView
                  ref={menitRef}
                  style={styles.wheelColumn}
                  contentContainerStyle={styles.wheelContent}
                  showsVerticalScrollIndicator={false}
                  snapToInterval={TINGGI_ITEM}
                  decelerationRate="fast"
                  bounces={false}
                  nestedScrollEnabled
                  onScroll={(event) => {
                    offsetMenit.current = event.nativeEvent.contentOffset.y;
                  }}
                  scrollEventThrottle={16}
                  onScrollEndDrag={(event) =>
                    pilihIndeks(
                      event.nativeEvent.contentOffset.y,
                      59,
                      setMenit,
                    )
                  }
                  onMomentumScrollEnd={(event) =>
                    pilihIndeks(
                      event.nativeEvent.contentOffset.y,
                      59,
                      setMenit,
                    )
                  }
                >
                  {MENIT.map((item) => (
                    <Pressable
                      key={item}
                      accessibilityRole="button"
                      onPress={() => {
                        setMenit(item);
                        const offset = Number(item) * TINGGI_ITEM;
                        offsetMenit.current = offset;
                        menitRef.current?.scrollTo({
                          y: offset,
                          animated: false,
                        });
                      }}
                      style={styles.wheelItem}
                    >
                      <Text
                        style={[
                          styles.wheelNumber,
                          menit === item && styles.wheelNumberSelected,
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          )}

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={[styles.actionButton, styles.cancelButton]}
            >
              <Text style={styles.cancelText}>Batal</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: tanggalTidakValid }}
              disabled={tanggalTidakValid}
              onPress={mode === "tanggal" ? simpanTanggal : simpanWaktu}
              style={[
                styles.actionButton,
                styles.confirmButton,
                tanggalTidakValid && styles.disabled,
              ]}
            >
              <Text style={styles.confirmText}>
                {mode === "tanggal"
                  ? `Pilih ${formatTanggal(tanggalTerpilih)}`
                  : `Pilih ${jam}:${menit}`}
              </Text>
            </Pressable>
          </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { color: colors.text, fontSize: 12, fontWeight: "700" },
  fieldButton: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
  },
  fieldValue: { color: colors.text, fontSize: 13, fontWeight: "600" },
  placeholder: { color: colors.textMuted, fontWeight: "400" },
  fieldIcon: { color: colors.primary, fontSize: 18, fontWeight: "800" },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.75 },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    marginTop: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: "800" },
  close: { color: colors.textMuted, fontSize: 18, padding: 4 },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  monthButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  monthArrow: { color: colors.primary, fontSize: 25, lineHeight: 28 },
  monthTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  weekday: {
    width: "14.2857%",
    paddingVertical: 6,
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  dayCell: {
    width: "14.2857%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  daySelected: { backgroundColor: colors.primary },
  dayDisabled: { opacity: 0.35 },
  dayText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  dayTextSelected: { color: colors.bg, fontWeight: "800" },
  dayTextDisabled: { color: colors.textMuted },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "center",
    marginBottom: 12,
  },
  wheelLabels: {
    flexDirection: "row",
    justifyContent: "space-evenly",
    marginBottom: 6,
  },
  wheelLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  wheelContainer: {
    height: TINGGI_RODA,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    overflow: "hidden",
  },
  wheelColumn: {
    width: 76,
    height: TINGGI_RODA,
    flexGrow: 0,
  },
  wheelContent: { paddingVertical: PADDING_RODA },
  wheelItem: {
    height: TINGGI_ITEM,
    alignItems: "center",
    justifyContent: "center",
  },
  wheelNumber: { color: colors.textMuted, fontSize: 20, fontWeight: "600" },
  wheelNumberSelected: {
    color: colors.primary,
    fontSize: 26,
    fontWeight: "900",
  },
  colon: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
    marginHorizontal: 5,
  },
  wheelSelection: {
    position: "absolute",
    top: TINGGI_ITEM * 2,
    left: 20,
    right: 20,
    height: TINGGI_ITEM,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    borderRadius: 8,
  },
  actions: { flexDirection: "row", gap: 9, marginTop: 16 },
  actionButton: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    paddingHorizontal: 8,
  },
  cancelButton: { borderWidth: 1, borderColor: colors.border },
  confirmButton: { backgroundColor: colors.primary },
  cancelText: { color: colors.text, fontWeight: "700" },
  confirmText: { color: colors.bg, fontSize: 12, fontWeight: "700" },
});
