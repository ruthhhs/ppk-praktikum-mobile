import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { colors, palette } from "../../constants/theme";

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
const JAM_MULAI_MIN = 7;
const JAM_SELESAI_MAX = 22;
const JAM = Array.from(
  { length: JAM_SELESAI_MAX - JAM_MULAI_MIN + 1 },
  (_, index) => String(index + JAM_MULAI_MIN).padStart(2, "0"),
);
const MENIT = Array.from({ length: 60 }, (_, index) =>
  String(index).padStart(2, "0"),
);
const TINGGI_ITEM = 44;
const PADDING_RODA = TINGGI_ITEM * 2;
const TINGGI_RODA = TINGGI_ITEM * 5;
const JUMLAH_ULANGAN = 3;
const SALINAN_TENGAH = Math.floor(JUMLAH_ULANGAN / 2);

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

function apakahAkhirPekan(date: Date): boolean {
  const hari = date.getDay();
  return hari === 0 || hari === 6;
}

function apakahAkhirPekanString(value: string): boolean {
  const date = parseTanggal(value);
  return date ? apakahAkhirPekan(date) : false;
}

export function tanggalKerjaTerdekatJakarta(): string {
  const today = tanggalHariIniJakarta();
  const date = parseTanggal(today);
  if (!date) return today;

  while (apakahAkhirPekan(date)) {
    date.setDate(date.getDate() + 1);
  }
  return tanggalKeString(date);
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
  if (!cocok) return { jam: "08", menit: "00" };

  const jamAngka = Number(cocok[1]);
  if (jamAngka < JAM_MULAI_MIN) {
    return { jam: String(JAM_MULAI_MIN).padStart(2, "0"), menit: "00" };
  }
  if (
    jamAngka > JAM_SELESAI_MAX ||
    (jamAngka === JAM_SELESAI_MAX && cocok[2] !== "00")
  ) {
    return { jam: String(JAM_SELESAI_MAX).padStart(2, "0"), menit: "00" };
  }

  return { jam: cocok[1], menit: cocok[2] };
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

type WheelItemData = {
  id: string;
  label: string;
};

const WheelRow = memo(function WheelRow({
  label,
  jarak,
  onPress,
}: {
  label: string;
  jarak: number;
  onPress: () => void;
}) {
  const terpilih = jarak === 0;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={styles.wheelItem}
    >
      <Text
        style={[
          styles.wheelNumber,
          jarak === 1 && styles.wheelNumberNear,
          jarak >= 2 && styles.wheelNumberFar,
          terpilih && styles.wheelNumberSelected,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
});

function RodaAngka({
  items,
  value,
  onChange,
}: {
  items: readonly string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const panjang = items.length;
  const indeksTengahAwal = SALINAN_TENGAH * panjang;
  const indeksAwal = Math.max(0, items.indexOf(value));
  const indeksVirtualAwal = indeksTengahAwal + indeksAwal;

  const daftarMelingkar = useMemo<WheelItemData[]>(
    () =>
      Array.from({ length: panjang * JUMLAH_ULANGAN }, (_, index) => ({
        id: `${index}-${items[index % panjang]}`,
        label: items[index % panjang],
      })),
    [items, panjang],
  );

  const listRef = useRef<FlatList<WheelItemData>>(null);
  const indeksVirtualAktifRef = useRef(indeksVirtualAwal);
  const sedangMomentumRef = useRef(false);
  const snapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [indeksVirtualAktif, setIndeksVirtualAktif] =
    useState(indeksVirtualAwal);

  useEffect(() => {
    return () => {
      if (snapTimerRef.current) {
        clearTimeout(snapTimerRef.current);
      }
    };
  }, []);

  const clampVirtualIndex = useCallback(
    (y: number): number =>
      Math.max(
        0,
        Math.min(daftarMelingkar.length - 1, Math.round(y / TINGGI_ITEM)),
      ),
    [daftarMelingkar.length],
  );

  const indeksAsliDariVirtual = useCallback(
    (indeksVirtual: number): number =>
      ((indeksVirtual % panjang) + panjang) % panjang,
    [panjang],
  );

  const recenterJikaPerlu = useCallback(
    (indeksVirtual: number) => {
      const salinanSaatIni = Math.floor(indeksVirtual / panjang);
      if (salinanSaatIni === SALINAN_TENGAH) return;

      const indeksTarget =
        indeksTengahAwal + indeksAsliDariVirtual(indeksVirtual);
      const yTarget = indeksTarget * TINGGI_ITEM;
      indeksVirtualAktifRef.current = indeksTarget;
      setIndeksVirtualAktif(indeksTarget);
      listRef.current?.scrollToOffset({ offset: yTarget, animated: false });
    },
    [indeksAsliDariVirtual, indeksTengahAwal, panjang],
  );

  const selesaikanPosisi = useCallback(
    (ySaatIni: number) => {
      const indeks = clampVirtualIndex(ySaatIni);
      const yPas = indeks * TINGGI_ITEM;
      const nilaiTerpilih = items[indeksAsliDariVirtual(indeks)];

      if (indeks !== indeksVirtualAktifRef.current) {
        indeksVirtualAktifRef.current = indeks;
        setIndeksVirtualAktif(indeks);
      }
      onChange(nilaiTerpilih);

      if (Math.abs(ySaatIni - yPas) > 1) {
        listRef.current?.scrollToOffset({ offset: yPas, animated: true });
        if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
        snapTimerRef.current = setTimeout(() => {
          recenterJikaPerlu(indeks);
        }, 180);
        return;
      }

      recenterJikaPerlu(indeks);
    },
    [clampVirtualIndex, indeksAsliDariVirtual, items, onChange, recenterJikaPerlu],
  );

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = event.nativeEvent.contentOffset.y;
      const indeks = clampVirtualIndex(y);
      if (indeks === indeksVirtualAktifRef.current) return;

      indeksVirtualAktifRef.current = indeks;
      setIndeksVirtualAktif(indeks);
      onChange(items[indeksAsliDariVirtual(indeks)]);
    },
    [clampVirtualIndex, indeksAsliDariVirtual, items, onChange],
  );

  const getItemLayout = useCallback(
    (_: ArrayLike<WheelItemData> | null | undefined, index: number) => ({
      length: TINGGI_ITEM,
      offset: TINGGI_ITEM * index,
      index,
    }),
    [],
  );

  const pilihItem = useCallback(
    (index: number, label: string) => {
      if (snapTimerRef.current) {
        clearTimeout(snapTimerRef.current);
      }
      const yTujuan = index * TINGGI_ITEM;
      indeksVirtualAktifRef.current = index;
      setIndeksVirtualAktif(index);
      onChange(label);
      listRef.current?.scrollToOffset({ offset: yTujuan, animated: true });
      snapTimerRef.current = setTimeout(() => {
        recenterJikaPerlu(index);
      }, 240);
    },
    [onChange, recenterJikaPerlu],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: WheelItemData; index: number }) => {
      const jarak = Math.min(2, Math.abs(index - indeksVirtualAktif));
      return (
        <WheelRow
          label={item.label}
          jarak={jarak}
          onPress={() => pilihItem(index, item.label)}
        />
      );
    },
    [indeksVirtualAktif, pilihItem],
  );

  return (
    <FlatList
      ref={listRef}
      data={daftarMelingkar}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      getItemLayout={getItemLayout}
      initialScrollIndex={indeksVirtualAwal}
      extraData={indeksVirtualAktif}
      style={styles.wheelColumn}
      contentContainerStyle={styles.wheelContent}
      showsVerticalScrollIndicator={false}
      snapToInterval={TINGGI_ITEM}
      snapToAlignment="start"
      decelerationRate={Platform.OS === "ios" ? "fast" : 0.985}
      disableIntervalMomentum={false}
      bounces={false}
      overScrollMode="never"
      nestedScrollEnabled
      windowSize={5}
      initialNumToRender={11}
      maxToRenderPerBatch={11}
      removeClippedSubviews={Platform.OS === "android"}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      onScrollBeginDrag={() => {
        sedangMomentumRef.current = false;
        if (snapTimerRef.current) {
          clearTimeout(snapTimerRef.current);
        }
      }}
      onMomentumScrollBegin={() => {
        sedangMomentumRef.current = true;
        if (snapTimerRef.current) {
          clearTimeout(snapTimerRef.current);
        }
      }}
      onScrollEndDrag={(event) => {
        const y = event.nativeEvent.contentOffset.y;
        const velocityY = Math.abs(event.nativeEvent.velocity?.y ?? 0);
        if (snapTimerRef.current) {
          clearTimeout(snapTimerRef.current);
        }
        if (velocityY < 0.05) {
          snapTimerRef.current = setTimeout(() => {
            if (!sedangMomentumRef.current) {
              selesaikanPosisi(y);
            }
          }, 120);
        }
      }}
      onMomentumScrollEnd={(event) => {
        sedangMomentumRef.current = false;
        if (snapTimerRef.current) {
          clearTimeout(snapTimerRef.current);
        }
        selesaikanPosisi(event.nativeEvent.contentOffset.y);
      }}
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
  const defaultTanggal = tanggalKerjaTerdekatJakarta();
  const initialDate =
    parseTanggal(value) ?? parseTanggal(defaultTanggal) ?? new Date();
  const initialWaktu = parseWaktu(value);
  const [tanggalTerpilih, setTanggalTerpilih] = useState(() =>
    tanggalKeString(initialDate),
  );
  const [bulanTampil, setBulanTampil] = useState(() => {
    return new Date(initialDate.getFullYear(), initialDate.getMonth(), 1);
  });
  const [jam, setJam] = useState(initialWaktu.jam);
  const [menit, setMenit] = useState(initialWaktu.menit);
  const jamTerbaruRef = useRef(initialWaktu.jam);
  const menitTerbaruRef = useRef(initialWaktu.menit);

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

  function simpanTanggal() {
    if (tanggalTerpilih < today || apakahAkhirPekanString(tanggalTerpilih)) {
      return;
    }
    onConfirm(tanggalTerpilih);
  }

  function simpanWaktu() {
    if (jamTerbaruRef.current === "22" && menitTerbaruRef.current !== "00") {
      return;
    }
    onConfirm(`${jamTerbaruRef.current}:${menitTerbaruRef.current}`);
  }

  const bulanMinimum = today.slice(0, 7);
  const bulanTampilKey = `${bulanTampil.getFullYear()}-${String(
    bulanTampil.getMonth() + 1,
  ).padStart(2, "0")}`;
  const bulanSebelumnyaNonaktif = bulanTampilKey <= bulanMinimum;
  const tanggalAkhirPekan =
    mode === "tanggal" && apakahAkhirPekanString(tanggalTerpilih);
  const tanggalTidakValid =
    mode === "tanggal" && (tanggalTerpilih < today || tanggalAkhirPekan);
  const waktuDiLuarBatas =
    mode === "waktu" && jam === "22" && menit !== "00";
  const konfirmasiNonaktif = tanggalTidakValid || waktuDiLuarBatas;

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

              <Text style={styles.hint}>
                Hanya hari kerja (Senin–Jumat) yang dapat dipilih.
              </Text>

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
                  const disabled = iso < today || apakahAkhirPekan(date);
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

              {tanggalAkhirPekan ? (
                <View style={styles.pickerErrorBanner}>
                  <Text style={styles.pickerErrorText}>
                    Sabtu dan Minggu tidak tersedia. Pilih hari Senin sampai Jumat.
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View>
              <Text style={styles.hint}>
                Geser ke atas atau bawah untuk memilih jam (07:00–22:00) dan menit.
              </Text>
              <View style={styles.wheelLabels}>
                <Text style={styles.wheelLabel}>JAM</Text>
                <Text style={styles.wheelLabel}>MENIT</Text>
              </View>
              <View style={styles.wheelContainer}>
                <View pointerEvents="none" style={styles.wheelSelection} />
                <RodaAngka
                  items={JAM}
                  value={jam}
                  onChange={(nilai) => {
                    jamTerbaruRef.current = nilai;
                    setJam(nilai);
                  }}
                />

                <Text style={styles.colon}>:</Text>

                <RodaAngka
                  items={MENIT}
                  value={menit}
                  onChange={(nilai) => {
                    menitTerbaruRef.current = nilai;
                    setMenit(nilai);
                  }}
                />
              </View>

              {waktuDiLuarBatas ? (
                <View style={styles.pickerErrorBanner}>
                  <Text style={styles.pickerErrorText}>
                    Jam praktikum hanya tersedia pukul 07:00 - 22:00. Untuk pukul 22, pilih menit 00.
                  </Text>
                </View>
              ) : null}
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
              accessibilityState={{ disabled: konfirmasiNonaktif }}
              disabled={konfirmasiNonaktif}
              onPress={mode === "tanggal" ? simpanTanggal : simpanWaktu}
              style={[
                styles.actionButton,
                styles.confirmButton,
                konfirmasiNonaktif && styles.disabled,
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
  wheelNumber: {
    color: colors.textMuted,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: "600",
    includeFontPadding: false,
    textAlignVertical: "center",
    fontVariant: ["tabular-nums"],
  },
  wheelNumberNear: {
    opacity: 0.72,
  },
  wheelNumberFar: {
    fontSize: 17,
    opacity: 0.35,
  },
  wheelNumberSelected: {
    color: colors.primary,
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "800",
    opacity: 1,
  },
  colon: {
    color: colors.text,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
    marginHorizontal: 6,
    includeFontPadding: false,
  },
  wheelSelection: {
    position: "absolute",
    top: TINGGI_ITEM * 2,
    left: 24,
    right: 24,
    height: TINGGI_ITEM,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    borderRadius: 10,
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
  pickerErrorBanner: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: palette.pink[95],
    borderWidth: 1,
    borderColor: palette.pink[80],
  },
  pickerErrorText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17,
  },
});
