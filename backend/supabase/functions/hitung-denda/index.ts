import {
  ambilDok,
  ambilKoleksi,
  BackendError,
  buatDokumenBaru,
  json,
  kirimFcm,
  perbaruiDokumen,
  verifikasiToken,
} from "../_shared/firebase.ts";

function teks(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function angka(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function tanggalJadwalUtc(
  tanggal: string,
  jamMulai: string,
): number {
  const tanggalCocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggal);
  const jamCocok = /^(\d{2}):(\d{2})$/.exec(jamMulai);

  if (!tanggalCocok || !jamCocok) {
    throw new BackendError(500, "Tanggal atau jam jadwal tidak valid.");
  }

  const tahun = Number(tanggalCocok[1]);
  const bulan = Number(tanggalCocok[2]);
  const hari = Number(tanggalCocok[3]);
  const jam = Number(jamCocok[1]);
  const menit = Number(jamCocok[2]);

  const cekTanggal = new Date(Date.UTC(tahun, bulan - 1, hari));

  if (
    cekTanggal.getUTCFullYear() !== tahun ||
    cekTanggal.getUTCMonth() !== bulan - 1 ||
    cekTanggal.getUTCDate() !== hari ||
    jam > 23 ||
    menit > 59
  ) {
    throw new BackendError(500, "Tanggal atau jam jadwal tidak valid.");
  }

  // Jadwal disimpan dalam waktu Asia/Jakarta, UTC+7.
  return Date.UTC(tahun, bulan - 1, hari, jam - 7, menit);
}

function tanggalPresensi(value: unknown): Date {
  const hasil = value instanceof Date ? value : new Date(String(value));

  if (!Number.isFinite(hasil.getTime())) {
    throw new BackendError(500, "Waktu presensi tidak valid.");
  }

  return hasil;
}

async function buatNotifikasiTagihan(args: {
  uid: string;
  tagihanId: string;
  sesiId: string;
  kelasId: string;
  nominal: number;
}): Promise<{
  notifikasiBaru: boolean;
  pushBerhasil: number;
  pushGagal: number;
}> {
  const { uid, tagihanId, sesiId, kelasId, nominal } = args;
  const judul = "Tagihan keterlambatan baru";
  const nominalRupiah = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(nominal);
  const isi = `Tagihan keterlambatan sebesar ${nominalRupiah} telah dibuat.`;
  const notifikasiId = `tagihan_baru_${tagihanId}`;

  const notifikasiBaru = await buatDokumenBaru(
    `users/${uid}/notifikasi/${notifikasiId}`,
    {
      tipe: "tagihan_baru",
      judul,
      isi,
      dibaca: false,
      createdAt: new Date(),
      kelasId,
      sesiId,
    },
  );

  if (!notifikasiBaru) {
    return { notifikasiBaru: false, pushBerhasil: 0, pushGagal: 0 };
  }

  let pushBerhasil = 0;
  let pushGagal = 0;

  try {
    const perangkat = await ambilKoleksi(`users/${uid}/perangkat`);

    for (const item of perangkat) {
      const tokenFcm = teks(item.tokenFcm);
      if (!tokenFcm) continue;

      try {
        await kirimFcm(tokenFcm, judul, isi, {
          jenis: "tagihan_baru",
          refId: tagihanId,
          tagihanId,
          sesiId,
          kelasId,
        });
        pushBerhasil += 1;
      } catch {
        pushGagal += 1;
      }
    }
  } catch {
    pushGagal += 1;
  }

  return { notifikasiBaru: true, pushBerhasil, pushGagal };
}

export default {
  fetch: async (req: Request) => {
    if (req.method !== "POST") {
      return json({ error: "Method tidak didukung." }, 405);
    }

    let body: Record<string, unknown>;

    try {
      const parsed = await req.json();

      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        return json({ error: "Body permintaan tidak valid." }, 400);
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return json({ error: "Body permintaan bukan JSON yang valid." }, 400);
    }

    const sesiId = teks(body.sesiId).trim();

    if (!sesiId || sesiId.includes("/")) {
      return json({ error: "sesiId tidak valid." }, 400);
    }

    try {
      const uid = await verifikasiToken(req);
      const sesi = await ambilDok(`sesi/${sesiId}`);

      if (!sesi) {
        throw new BackendError(404, "Sesi tidak ditemukan.");
      }

      const kelasId = teks(sesi.kelasId);
      const jadwalId = teks(sesi.jadwalId);

      if (!kelasId || !jadwalId) {
        throw new BackendError(
          500,
          "Data kelas atau jadwal sesi tidak lengkap.",
        );
      }

      const presensi = await ambilDok(
        `sesi/${sesiId}/presensi/${uid}`,
      );

      if (!presensi) {
        throw new BackendError(404, "Presensi tidak ditemukan.");
      }

      if (teks(presensi.userId) !== uid) {
        throw new BackendError(403, "Presensi bukan milik akun ini.");
      }

      const recordedAt = tanggalPresensi(presensi.recordedAt);
      const jadwal = await ambilDok(`jadwal/${jadwalId}`);

      if (!jadwal) {
        throw new BackendError(404, "Jadwal tidak ditemukan.");
      }

      const kelas = await ambilDok(`kelas/${kelasId}`);

      if (!kelas) {
        throw new BackendError(404, "Kelas tidak ditemukan.");
      }

      const praktikumId = teks(kelas.praktikumId);

      if (!praktikumId) {
        throw new BackendError(500, "Praktikum pada kelas tidak ditemukan.");
      }

      const praktikum = await ambilDok(`praktikum/${praktikumId}`);

      if (!praktikum) {
        throw new BackendError(404, "Praktikum tidak ditemukan.");
      }

      const graceMenit = angka(praktikum.graceMenit) ?? 15;
      const dendaNominal = angka(praktikum.dendaNominal);

      if (
        !Number.isInteger(graceMenit) ||
        graceMenit < 0 ||
        graceMenit > 120
      ) {
        throw new BackendError(500, "Grace period praktikum tidak valid.");
      }

      if (
        dendaNominal === undefined ||
        !Number.isInteger(dendaNominal) ||
        dendaNominal < 0
      ) {
        throw new BackendError(500, "Nominal denda praktikum tidak valid.");
      }

      const mulaiJadwal = tanggalJadwalUtc(
        teks(jadwal.tanggal),
        teks(jadwal.jamMulai),
      );
      const waktuPresensi = recordedAt.getTime();
      const dibukaPadaMs = sesi.dibukaPada instanceof Date
        ? sesi.dibukaPada.getTime()
        : Number.NaN;

      const awalGrace = Math.max(
        mulaiJadwal,
        Number.isFinite(dibukaPadaMs) ? dibukaPadaMs : mulaiJadwal,
      );

      const menitTerlambat = Math.max(
        0,
        Math.floor((waktuPresensi - mulaiJadwal) / 60_000),
      );
      const terlambat = waktuPresensi > awalGrace + graceMenit * 60_000;

      await perbaruiDokumen(`sesi/${sesiId}/presensi/${uid}`, {
        terlambat,
        menitTerlambat,
      });

      if (!terlambat) {
        return json({
          ok: true,
          sesiId,
          terlambat: false,
          menitTerlambat,
          tagihanBaru: false,
        });
      }

      const tagihanId = `${sesiId}_${uid}`;
      const tagihanBaru = await buatDokumenBaru(`tagihan/${tagihanId}`, {
        userId: uid,
        sesiId,
        kelasId,
        praktikumId,
        nominal: dendaNominal,
        menitTerlambat,
        status: "belum_dibayar",
        createdAt: new Date(),
      });

      // Tetap pastikan notifikasi ada saat fungsi dipanggil ulang.
      const notifikasi = await buatNotifikasiTagihan({
        uid,
        tagihanId,
        sesiId,
        kelasId,
        nominal: dendaNominal,
      });

      return json({
        ok: true,
        sesiId,
        terlambat: true,
        menitTerlambat,
        tagihanId,
        tagihanBaru,
        notifikasiBaru: notifikasi.notifikasiBaru,
        pushBerhasil: notifikasi.pushBerhasil,
        pushGagal: notifikasi.pushGagal,
      });
    } catch (error) {
      if (error instanceof BackendError) {
        return json({ error: error.message }, error.status);
      }

      return json(
        { error: "Terjadi kesalahan pada fungsi hitung denda." },
        500,
      );
    }
  },
};
