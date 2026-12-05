import { rnAuth } from '@/services/firebase';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const BASE = BACKEND_URL?.replace(/\/+$/, '');

type HasilBuatTransaksi = {
  redirectUrl: string;
  orderId: string;
};

async function panggil<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  if (!BASE) {
    throw new Error(
      'Backend Supabase belum dikonfigurasi (EXPO_PUBLIC_BACKEND_URL).',
    );
  }

  const user = rnAuth.currentUser;
  if (!user) {
    throw new Error('Sesi Firebase tidak tersedia.');
  }

  const token = await user.getIdToken();
  const response = await fetch(`${BASE}/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`backend ${path}: ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function kirimNotifikasi(
  jenis: string,
  refId: string,
): Promise<void> {
  try {
    await panggil('notifikasi', { jenis, refId });
  } catch (error) {
    console.warn('[SIP backend] kirimNotifikasi gagal:', error);
  }
}

export async function hitungDenda(sesiId: string): Promise<void> {
  try {
    await panggil('hitung-denda', { sesiId });
  } catch (error) {
    console.warn('[SIP backend] hitungDenda gagal:', error);
  }
}

export function buatTransaksi(
  tagihanId: string,
): Promise<HasilBuatTransaksi> {
  return panggil<HasilBuatTransaksi>('buat-transaksi', { tagihanId });
}

export type HasilVerifikasiKodePresensi =
  | {
      ok: true;
      reason: 'kode_benar';
      berlakuSampai: string;
    }
  | {
      ok: false;
      reason: 'kode_salah';
      sisaPercobaan: number;
      pesan: string;
    }
  | {
      ok: false;
      reason: 'dibatasi';
      diblokirSampai: string | null;
      pesan: string;
    };

export async function verifikasiKodePresensi(
  sesiId: string,
  kode: string,
): Promise<HasilVerifikasiKodePresensi> {
  if (!BASE) {
    throw new Error(
      'Backend Supabase belum dikonfigurasi (EXPO_PUBLIC_BACKEND_URL).',
    );
  }

  const user = rnAuth.currentUser;
  if (!user) {
    throw new Error('Sesi Firebase tidak tersedia.');
  }

  const token = await user.getIdToken();
  const response = await fetch(`${BASE}/cek-kode-presensi`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ sesiId, kode }),
  });

  let hasil: unknown;
  try {
    hasil = await response.json();
  } catch {
    throw new Error('Respons pemeriksaan kode tidak valid.');
  }

  if (!response.ok && response.status !== 429) {
    const pesan =
      typeof hasil === 'object' &&
      hasil !== null &&
      'error' in hasil &&
      typeof hasil.error === 'string'
        ? hasil.error
        : `Function cek-kode-presensi gagal (${response.status}).`;

    throw new Error(pesan);
  }

  return hasil as HasilVerifikasiKodePresensi;
}