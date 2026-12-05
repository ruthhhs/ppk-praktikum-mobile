export const BATAS_JADWAL = {
  jumlahPertemuanMinimum: 1,
  jumlahPertemuanMaksimum: 250,
  durasiMinimumMenit: 1,
  // Jadwal menyimpan tanggal dan jam terpisah, jadi tidak dapat melewati tengah malam.
  durasiMaksimumMenit: 1439,
  toleransiBukaSebelumMulaiMenit: 15,
} as const;
