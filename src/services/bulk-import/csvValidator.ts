import type { CsvRecord } from './csvParser';
import type { UserProfile } from '@/data/types';
import {
  type JadwalUntukValidasi,
  type KelasUntukValidasiJadwal,
  validasiPenugasanAsprak,
  validasiPenugasanPraktikan,
} from '@/services/validasi/jadwal';

export type ImportKind = 'laboratorium' | 'praktikan' | 'asprak';

export type KonteksValidasiImport = {
  kelasId: string;
  praktikumId: string;
  kelasAktif: KelasUntukValidasiJadwal[];
  jadwalAktif: JadwalUntukValidasi[];
  namaLabTerdaftar?: readonly string[];
};

export type ImportField = {
  key: string;
  label: string;
  required?: boolean;
};

export type ImportRow = {
  id: string;
  values: CsvRecord;
  error?: string;
  accepted: boolean;
  result?: string;
};

export const IMPORT_FIELDS: Record<ImportKind, ImportField[]> = {
  laboratorium: [
    { key: 'nama', label: 'Nama laboratorium', required: true },
    { key: 'deskripsi', label: 'Lokasi / keterangan' },
    { key: 'latitude', label: 'Latitude', required: true },
    { key: 'longitude', label: 'Longitude', required: true },
    { key: 'radiusmeter', label: 'Radius presensi (meter)', required: true },
  ],
  praktikan: [
    { key: 'nama', label: 'Nama praktikan', required: true },
    { key: 'email', label: 'Email akun praktikan', required: true },
    { key: 'nim', label: 'NIM praktikan', required: true },
  ],
  asprak: [
    { key: 'nama', label: 'Nama Asprak', required: true },
    { key: 'email', label: 'Email akun Asprak', required: true },
    { key: 'nim', label: 'NIM Asprak', required: true },
  ],
};

export const CSV_TEMPLATES: Record<ImportKind, { filename: string; headers: string[] }> = {
  laboratorium: {
    filename: 'template-laboratorium.csv',
    headers: ['nama', 'deskripsi', 'latitude', 'longitude', 'radiusMeter'],
  },
  praktikan: {
    filename: 'template-praktikan.csv',
    headers: ['nama', 'email', 'nim'],
  },
  asprak: {
    filename: 'template-asprak.csv',
    headers: ['nama', 'email', 'nim'],
  },
};

function normalizeNama(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function normalizeEmail(value: string): string {
  return value.trim().toLocaleLowerCase();
}

export function resolveImportAccount(
  kind: 'praktikan' | 'asprak',
  values: CsvRecord,
  accounts: UserProfile[],
): UserProfile {
  const nama = values.nama?.trim();
  const email = normalizeEmail(values.email ?? '');
  const nim = values.nim?.trim();

  if (!nama || !email || !nim) {
    throw new Error('Nama, email, dan NIM wajib diisi.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Format email tidak valid.');
  }

  const matches = accounts.filter(
    (account) => normalizeEmail(account.email) === email,
  );
  if (matches.length === 0) {
    throw new Error(`Email ${email} tidak ditemukan pada akun yang sesuai.`);
  }
  if (matches.length > 1) {
    throw new Error(`Email ${email} cocok dengan lebih dari satu akun.`);
  }

  const account = matches[0];
  if (normalizeNama(account.nama) !== normalizeNama(nama)) {
    throw new Error('Nama tidak sesuai dengan profil akun pada email tersebut.');
  }
  if (!account.nim || account.nim.trim() !== nim) {
    throw new Error('NIM tidak sesuai dengan profil akun pada email tersebut.');
  }
  if (
    kind === 'praktikan'
      ? account.role !== 'praktikan'
      : account.role !== 'asprak' && account.role !== 'asisten'
  ) {
    throw new Error(`Email tersebut tidak terdaftar sebagai ${kind === 'praktikan' ? 'praktikan' : 'Asprak'}.`);
  }

  return account;
}

function validasiAturanPenugasanBaris(
  kind: 'praktikan' | 'asprak',
  accountUid: string,
  konteks: KonteksValidasiImport,
): void {
  if (kind === 'praktikan') {
    validasiPenugasanPraktikan({
      kelasId: konteks.kelasId,
      praktikumId: konteks.praktikumId,
      praktikanUids: [accountUid],
      kelasTerkait: konteks.kelasAktif,
      jadwalAktif: konteks.jadwalAktif,
      kecualikanKelasId: konteks.kelasId,
    });
    return;
  }

  const kelasSimulasi = konteks.kelasAktif.map((kelas) =>
    kelas.id === konteks.kelasId
      ? {
          ...kelas,
          asistenUids: kelas.asistenUids.includes(accountUid)
            ? kelas.asistenUids
            : [...kelas.asistenUids, accountUid],
        }
      : kelas,
  );
  validasiPenugasanAsprak({
    asprakUids: [accountUid],
    kelasTerkait: kelasSimulasi,
    jadwalAktif: konteks.jadwalAktif,
  });
}

export function validateImportRows(
  kind: ImportKind,
  headers: string[],
  records: CsvRecord[],
  accounts: UserProfile[] = [],
  assignedUids: Set<string> = new Set(),
  konteks?: KonteksValidasiImport,
): ImportRow[] {
  const requiredHeaders = IMPORT_FIELDS[kind]
    .filter((field) => field.required)
    .map((field) => field.key);
  const missingHeaders = requiredHeaders.filter((header) => !headers.includes(header));
  const allowedHeaders = IMPORT_FIELDS[kind].map((field) => field.key);
  const unexpectedHeaders = headers.filter((header) => !allowedHeaders.includes(header));

  if (missingHeaders.length > 0) {
    throw new Error(`Kolom wajib tidak ditemukan: ${missingHeaders.join(', ')}.`);
  }
  if (unexpectedHeaders.length > 0) {
    throw new Error(`Kolom tidak didukung: ${unexpectedHeaders.join(', ')}.`);
  }
  if (records.length === 0) {
    throw new Error('CSV belum memiliki baris data.');
  }

  const seenValues = new Set<string>();
  const registeredLabs = new Set(
    (konteks?.namaLabTerdaftar ?? []).map((nama) => normalizeNama(nama)),
  );

  return records.map((values, index) => {
    let error: string | undefined;

    if (kind === 'laboratorium') {
      const latitude = Number(values.latitude);
      const longitude = Number(values.longitude);
      const radius = Number(values.radiusmeter);

      if (!values.nama?.trim()) error = 'Nama laboratorium wajib diisi.';
      else if (!values.latitude || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
        error = 'Latitude harus berupa angka antara -90 hingga 90.';
      } else if (!values.longitude || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        error = 'Longitude harus berupa angka antara -180 hingga 180.';
      } else if (!values.radiusmeter || !Number.isFinite(radius) || radius < 25 || radius > 500) {
        error = 'Radius harus berupa angka antara 25 hingga 500 meter.';
      } else {
        const key = normalizeNama(values.nama);
        if (seenValues.has(key)) error = 'Nama laboratorium duplikat di dalam CSV.';
        else if (registeredLabs.has(key)) error = 'Nama laboratorium sudah terdaftar.';
        seenValues.add(key);
      }
    } else {
      try {
        const account = resolveImportAccount(kind, values, accounts);
        if (seenValues.has(account.uid)) {
          error = 'Akun duplikat di dalam CSV.';
        } else if (assignedUids.has(account.uid)) {
          error = 'Akun ini sudah ditugaskan ke kelas.';
        } else if (konteks) {
          validasiAturanPenugasanBaris(kind, account.uid, konteks);
        }
        seenValues.add(account.uid);
      } catch (reason) {
        error = reason instanceof Error ? reason.message : 'Data akun tidak valid.';
      }
    }

    return {
      id: `csv-row-${index + 1}`,
      values,
      error,
      accepted: !error,
    };
  });
}