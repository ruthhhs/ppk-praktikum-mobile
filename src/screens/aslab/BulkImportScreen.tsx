import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { colors } from '@/constants/theme';
import type { KelasDoc, PesertaDoc, WithId } from '@/data/firestoreType';
import type { UserProfile } from '@/data/types';
import ImportActionBar from '@/components/bulk-import/ImportActionBar';
import ImportCsvPicker from '@/components/bulk-import/ImportCsvPicker';
import ImportPreviewList from '@/components/bulk-import/ImportPreviewList';
import ImportSummary from '@/components/bulk-import/ImportSummary';
import {
  ambilDetailKelas,
  ambilKonteksValidasiImpor,
  ambilPesertaKelas,
  ambilSemuaAsprak,
  ambilSemuaPraktikan,
} from '@/services/aslab/pesertaService';
import type { CsvRecord } from '@/services/bulk-import/csvParser';
import { importAsprak } from '@/services/bulk-import/asprakImport';
import { importLaboratorium } from '@/services/bulk-import/laboratoriumImport';
import { importPraktikan } from '@/services/bulk-import/PraktikanImport';
import {
  IMPORT_FIELDS,
  validateImportRows,
} from '@/services/bulk-import/csvValidator';
import type {
  ImportKind,
  ImportRow,
  KonteksValidasiImport,
} from '@/services/bulk-import/csvValidator';

type Props = {
  kind: ImportKind;
  praktikumId: string;
  praktikumNama?: string;
  kelasId?: string;
  kelasNama?: string;
};

const JUDUL: Record<ImportKind, string> = {
  laboratorium: 'Impor Laboratorium',
  praktikan: 'Impor Praktikan',
  asprak: 'Impor Asprak',
};

export default function BulkImportScreen({
  kind,
  praktikumId,
  praktikumNama,
  kelasId,
  kelasNama,
}: Props) {
  const [filename, setFilename] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [assignedUids, setAssignedUids] = useState<Set<string>>(new Set());
  const [konteksValidasi, setKonteksValidasi] = useState<KonteksValidasiImport | undefined>(undefined);
  const [akunTujuan, setAkunTujuan] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(kind !== 'laboratorium');
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [kelas, setKelas] = useState<WithId<KelasDoc> | null>(null);
  const contextError = kind === 'laboratorium'
    ? (!praktikumId ? 'ID praktikum tujuan tidak ditemukan.' : '')
    : (!kelasId || !praktikumId ? 'Kelas atau praktikum tujuan tidak ditemukan.' : '');

  useEffect(() => {
    if (kind === 'laboratorium' || !kelasId || !praktikumId) return;
    const tujuanKelasId = kelasId;
    const tujuanPraktikumId = praktikumId;
    let aktif = true;

    async function muatDataTujuan() {
      try {
        const [detailKelas, daftarAkun, pesertaAktif, konteks] = await Promise.all([
          ambilDetailKelas(tujuanKelasId),
          kind === 'praktikan' ? ambilSemuaPraktikan() : ambilSemuaAsprak(),
          kind === 'praktikan' ? ambilPesertaKelas(tujuanKelasId) : Promise.resolve([] as WithId<PesertaDoc>[]),
          ambilKonteksValidasiImpor(tujuanKelasId),
        ]);
        if (!aktif) return;
        if (!detailKelas || detailKelas.praktikumId !== tujuanPraktikumId) {
          throw new Error('Kelas tidak ditemukan pada praktikum yang dipilih.');
        }

        setKelas({ ...detailKelas, id: tujuanKelasId });
        const assigned = new Set<string>();
        if (kind === 'praktikan') {
          pesertaAktif.filter((peserta) => peserta.aktif).forEach((peserta) => {
            assigned.add(peserta.uid);
          });
        } else {
          (detailKelas.asistenUids ?? []).forEach((uid) => assigned.add(uid));
        }
        setAkunTujuan(daftarAkun);
        setAssignedUids(assigned);
        setKonteksValidasi(konteks);
      } catch (error) {
        console.error('[BULK IMPORT] Gagal memuat tujuan impor:', error);
        if (aktif) {
          setLoadError(error instanceof Error ? error.message : 'Data tujuan impor gagal dimuat.');
        }
      } finally {
        if (aktif) setLoading(false);
      }
    }

    muatDataTujuan();
    return () => {
      aktif = false;
    };
  }, [kelasId, kind, praktikumId]);

  const fields = useMemo(() => IMPORT_FIELDS[kind], [kind]);
  const selectedCount = rows.filter((row) => row.accepted && !row.error).length;

  function buatBarisValid(
    csvHeaders: string[],
    csvRows: CsvRecord[],
    currentRows?: ImportRow[],
  ): ImportRow[] {
    const validated = validateImportRows(
      kind,
      csvHeaders,
      csvRows,
      akunTujuan,
      assignedUids,
      konteksValidasi,
    );

    return validated.map((row, index) => {
      const current = currentRows?.[index];
      return {
        ...row,
        id: current?.id ?? row.id,
        accepted: current ? current.accepted && !row.error : row.accepted,
        result: current?.result,
      };
    });
  }

  function handleCsvLoaded(name: string, csvHeaders: string[], csvRows: CsvRecord[]) {
    try {
      const nextRows = buatBarisValid(csvHeaders, csvRows);
      setFilename(name);
      setHeaders(csvHeaders);
      setRows(nextRows);
      setLoadError('');
    } catch (error) {
      setRows([]);
      setFilename('');
      setHeaders([]);
      setLoadError(error instanceof Error ? error.message : 'Format CSV tidak sesuai.');
    }
  }

  function editRow(id: string, field: string, value: string) {
    setRows((current) => {
      const next = current.map((row) => (
        row.id === id ? { ...row, values: { ...row.values, [field]: value }, result: undefined } : row
      ));

      try {
        return buatBarisValid(headers, next.map((row) => row.values), next);
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : 'Data CSV tidak dapat divalidasi.');
        return next;
      }
    });
  }

  function toggleRow(id: string) {
    setRows((current) => current.map((row) => (
      row.id === id && !row.error
        ? { ...row, accepted: !row.accepted, result: undefined }
        : row
    )));
  }

  function handlePickerError(message: string) {
    setRows([]);
    setFilename('');
    setHeaders([]);
    setLoadError(message);
  }

  function pilihSemuaValid() {
    setRows((current) => current.map((row) => (
      row.error ? row : { ...row, accepted: true }
    )));
  }

  function kosongkanPilihan() {
    setRows((current) => current.map((row) => ({ ...row, accepted: false })));
  }

  async function simpanImpor() {
    if (kind !== 'laboratorium' && !kelasId) {
      Alert.alert('Tidak dapat menyimpan', 'Kelas tujuan tidak ditemukan.');
      return;
    }

    const selected = rows.filter((row) => row.accepted && !row.error);
    if (selected.length === 0) return;

    try {
      setSaving(true);
      if (kind === 'asprak') {
        await importAsprak(kelasId!, selected, akunTujuan);
        const completedIds = new Set(selected.map((row) => row.id));
        setRows((current) => current.map((row) => (
          completedIds.has(row.id)
            ? { ...row, accepted: false, result: 'Penugasan Asprak tersimpan.' }
            : row
        )));
      } else {
        for (const row of selected) {
          try {
            if (kind === 'laboratorium') {
              if (!praktikumId) throw new Error('Praktikum tujuan tidak ditemukan.');
              await importLaboratorium(row, praktikumId);
            } else {
              await importPraktikan(kelasId!, row, akunTujuan);
            }
            setRows((current) => current.map((item) => (
              item.id === row.id
                ? { ...item, accepted: false, result: 'Data berhasil disimpan.' }
                : item
            )));
          } catch (error) {
            const message = error instanceof Error ? error.message : 'Data gagal disimpan.';
            setRows((current) => current.map((item) => (
              item.id === row.id
                ? { ...item, accepted: false, error: message, result: undefined }
                : item
            )));
          }
        }
      }

      if (kind !== 'laboratorium' && kelasId) {
        const [detailTerbaru, pesertaTerbaru, konteksTerbaru] = await Promise.all([
          ambilDetailKelas(kelasId),
          kind === 'praktikan' ? ambilPesertaKelas(kelasId) : Promise.resolve([] as WithId<PesertaDoc>[]),
          ambilKonteksValidasiImpor(kelasId),
        ]);
        const assignedTerbaru = new Set<string>();
        if (kind === 'praktikan') {
          pesertaTerbaru.filter((peserta) => peserta.aktif).forEach((peserta) => {
            assignedTerbaru.add(peserta.uid);
          });
        } else {
          (detailTerbaru?.asistenUids ?? []).forEach((uid) => assignedTerbaru.add(uid));
        }
        setAssignedUids(assignedTerbaru);
        setKonteksValidasi(konteksTerbaru);
      }

      Alert.alert('Impor selesai', 'Periksa status setiap baris pada pratinjau.');
    } catch (error) {
      console.error('[BULK IMPORT] Gagal menyimpan data:', error);
      Alert.alert(
        'Impor gagal',
        error instanceof Error ? error.message : 'Data gagal disimpan. Silakan coba kembali.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹ Kembali</Text>
        </Pressable>
        <Text style={styles.title}>{JUDUL[kind]}</Text>
        <Text style={styles.subtitle}>
          {kind === 'laboratorium'
            ? `Praktikum: ${praktikumNama || 'praktikum terpilih'}`
            : `${kelasNama || kelas?.nama || 'Kelas'} · ${kind === 'praktikan' ? 'daftar praktikan' : 'penugasan Asprak'}`}
        </Text>
      </View>

      {contextError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{contextError}</Text>
        </View>
      ) : loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.helper}>Memuat data tujuan impor...</Text>
        </View>
      ) : (
        <>
          {!!loadError && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{loadError}</Text>
            </View>
          )}
          <View style={styles.controls}>
            <ImportCsvPicker
              kind={kind}
              onCsvLoaded={handleCsvLoaded}
              onError={handlePickerError}
            />
            <ImportSummary filename={filename} rows={rows} />
            <Text style={styles.note}>
              {kind === 'laboratorium'
                ? 'Isi koordinat desimal dan radius dalam meter. CSV laboratorium hanya menambahkan data pada praktikum ini.'
                  : 'Isi nama, email, dan NIM sesuai profil akun yang sudah terdaftar. CSV tidak membuat akun baru.'}
            </Text>
          </View>
          <ImportPreviewList
            fields={fields}
            onChange={editRow}
            onToggle={toggleRow}
            rows={rows}
          />
          <ImportActionBar
            onClear={kosongkanPilihan}
            onImport={simpanImpor}
            onSelectValid={pilihSemuaValid}
            saving={saving}
            selectedCount={selectedCount}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 14, gap: 5 },
  backButton: { alignSelf: 'flex-start', paddingVertical: 6 },
  backText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  controls: { paddingHorizontal: 18, paddingBottom: 12, gap: 12 },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  helper: { color: colors.textMuted, fontSize: 13 },
  errorBanner: { marginHorizontal: 18, marginBottom: 10, padding: 12, borderRadius: 10, backgroundColor: colors.surface },
  errorText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
});
