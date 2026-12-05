import {Timestamp} from "firebase-admin/firestore";

/**
 * Converts a validated schedule date and time in Jakarta to a Date.
 * @param {unknown} tanggal Date in YYYY-MM-DD format.
 * @param {unknown} jam Time in HH:mm format.
 * @return {Date|null} The Jakarta date and time, or null when invalid.
 */
export function waktuJakarta(tanggal: unknown, jam: unknown): Date | null {
  if (
    typeof tanggal !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(tanggal) ||
    typeof jam !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)
  ) {
    return null;
  }

  const [tahun, bulan, hari] = tanggal.split("-").map(Number);
  const tanggalValid = new Date(Date.UTC(tahun, bulan - 1, hari));
  if (
    tanggalValid.getUTCFullYear() !== tahun ||
    tanggalValid.getUTCMonth() !== bulan - 1 ||
    tanggalValid.getUTCDate() !== hari
  ) {
    return null;
  }

  const waktu = new Date(`${tanggal}T${jam}:00+07:00`);
  return Number.isNaN(waktu.getTime()) ? null : waktu;
}

/**
 * Checks whether a Firestore timestamp matches the expected timestamp.
 * @param {unknown} nilai Timestamp value to check.
 * @param {Timestamp} pembanding Expected timestamp.
 * @return {boolean} Whether both timestamps represent the same instant.
 */
export function samaWaktu(nilai: unknown, pembanding: Timestamp): boolean {
  return (
    nilai instanceof Timestamp &&
    nilai.toMillis() === pembanding.toMillis()
  );
}
