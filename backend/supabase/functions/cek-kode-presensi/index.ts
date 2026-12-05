import {
  ambilDok,
  ambilDokDenganVersi,
  BackendError,
  buatDokumenBaru,
  json,
  perbaruiDokumenSejakVersi,
  verifikasiToken,
} from "../_shared/firebase.ts";

const BATAS_PERCOBAAN = 5;
const DURASI_BLOKIR_MS = 15 * 60 * 1000;
const MASA_BERLAKU_TIKET_MS = 60 * 1000;
const MAKS_PERCobaan_TULIS = 6;

function teks(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function tanggal(value: unknown): Date | null {
  return value instanceof Date && Number.isFinite(value.getTime())
    ? value
    : null;
}

async function catatKodeSalah(
  path: string,
  sesiId: string,
  uid: string,
): Promise<{ dibatasi: boolean; sisaPercobaan: number; diblokirSampai: Date | null }> {
  for (let percobaan = 0; percobaan < MAKS_PERCobaan_TULIS; percobaan += 1) {
    const sekarang = new Date();
    const dokumen = await ambilDokDenganVersi(path);

    if (dokumen) {
      const blokirLama = tanggal(dokumen.data.diblokirSampai);

      if (blokirLama && blokirLama.getTime() > sekarang.getTime()) {
        return {
          dibatasi: true,
          sisaPercobaan: 0,
          diblokirSampai: blokirLama,
        };
      }

      const jumlahLama =
        typeof dokumen.data.jumlahGagal === "number" &&
          Number.isInteger(dokumen.data.jumlahGagal)
          ? dokumen.data.jumlahGagal
          : 0;
      const blokirKedaluwarsa = blokirLama !== null;
      const jumlahGagal = blokirKedaluwarsa ? 1 : jumlahLama + 1;
      const dibatasi = jumlahGagal >= BATAS_PERCOBAAN;
      const diblokirSampai = dibatasi
        ? new Date(sekarang.getTime() + DURASI_BLOKIR_MS)
        : null;

      const berhasil = await perbaruiDokumenSejakVersi(
        path,
        {
          sesiId,
          uid,
          jumlahGagal,
          diblokirSampai,
          updatedAt: sekarang,
        },
        dokumen.updateTime,
      );

      if (berhasil) {
        return {
          dibatasi,
          sisaPercobaan: Math.max(0, BATAS_PERCOBAAN - jumlahGagal),
          diblokirSampai,
        };
      }

      continue;
    }

    const berhasil = await buatDokumenBaru(path, {
      sesiId,
      uid,
      jumlahGagal: 1,
      diblokirSampai: null,
      updatedAt: sekarang,
    });

    if (berhasil) {
      return {
        dibatasi: false,
        sisaPercobaan: BATAS_PERCOBAAN - 1,
        diblokirSampai: null,
      };
    }
  }

  throw new BackendError(
    503,
    "Percobaan kode sedang ramai. Tunggu sebentar lalu coba lagi.",
  );
}

async function resetPercobaanJikaTidakDiblokir(
  path: string,
): Promise<Date | null> {
  for (let percobaan = 0; percobaan < MAKS_PERCobaan_TULIS; percobaan += 1) {
    const sekarang = new Date();
    const dokumen = await ambilDokDenganVersi(path);

    if (!dokumen) return null;

    const diblokirSampai = tanggal(dokumen.data.diblokirSampai);
    if (diblokirSampai && diblokirSampai.getTime() > sekarang.getTime()) {
      return diblokirSampai;
    }

    const berhasil = await perbaruiDokumenSejakVersi(
      path,
      {
        jumlahGagal: 0,
        diblokirSampai: null,
        updatedAt: sekarang,
      },
      dokumen.updateTime,
    );

    if (berhasil) return null;
  }

  throw new BackendError(
    503,
    "Percobaan kode sedang ramai. Tunggu sebentar lalu coba lagi.",
  );
}

async function simpanTiket(
  path: string,
  data: Record<string, unknown>,
): Promise<void> {
  for (let percobaan = 0; percobaan < MAKS_PERCobaan_TULIS; percobaan += 1) {
    const dokumen = await ambilDokDenganVersi(path);

    if (dokumen) {
      const berhasil = await perbaruiDokumenSejakVersi(
        path,
        data,
        dokumen.updateTime,
      );

      if (berhasil) return;
      continue;
    }

    if (await buatDokumenBaru(path, data)) return;
  }

  throw new BackendError(503, "Tiket verifikasi gagal disimpan.");
}

export default {
  fetch: async (req: Request): Promise<Response> => {
    if (req.method !== "POST") {
      return json({ error: "Method tidak didukung." }, 405);
    }

    let body: Record<string, unknown>;

    try {
      const parsed: unknown = await req.json();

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
    const kode = teks(body.kode).trim();

    if (!sesiId || sesiId.includes("/")) {
      return json({ error: "sesiId tidak valid." }, 400);
    }

    if (!/^\d{4}$/.test(kode)) {
      return json({ error: "Kode harus terdiri dari 4 digit angka." }, 400);
    }

    try {
      const uid = await verifikasiToken(req);
      const pengguna = await ambilDok(`users/${uid}`);

      if (pengguna?.role !== "praktikan") {
        throw new BackendError(403, "Akun ini bukan akun Praktikan.");
      }

      const sesi = await ambilDok(`sesi/${sesiId}`);

      if (!sesi || sesi.status !== "dibuka") {
        throw new BackendError(409, "Sesi praktikum tidak sedang dibuka.");
      }

      const selesaiAt = tanggal(sesi.selesaiAt);
      if (!selesaiAt || selesaiAt.getTime() <= Date.now()) {
        throw new BackendError(409, "Waktu presensi pada sesi ini sudah lewat.");
      }

      const kelasId = teks(sesi.kelasId);
      if (!kelasId) {
        throw new BackendError(409, "Data kelas pada sesi tidak lengkap.");
      }

      const peserta = await ambilDok(`kelas/${kelasId}/peserta/${uid}`);
      if (!peserta || peserta.aktif !== true || peserta.uid !== uid) {
        throw new BackendError(403, "Akun ini bukan peserta aktif di kelas tersebut.");
      }

      const pathPercobaan = `sesi/${sesiId}/percobaanKode/${uid}`;
      const statusPercobaan = await ambilDok(pathPercobaan);
      const blokirSaatIni = tanggal(statusPercobaan?.diblokirSampai);

      if (blokirSaatIni && blokirSaatIni.getTime() > Date.now()) {
        return json({
          ok: false,
          reason: "dibatasi",
          diblokirSampai: blokirSaatIni.toISOString(),
          pesan: "Terlalu banyak percobaan salah. Coba lagi setelah 15 menit.",
        }, 429);
      }

      const dokumenKode = await ambilDok(`kodePresensi/${sesiId}`);
      const kodeBenar = teks(dokumenKode?.kode);

      if (!/^\d{4}$/.test(kodeBenar)) {
        throw new BackendError(409, "Kode presensi sesi belum tersedia.");
      }

      if (kode !== kodeBenar) {
        const hasil = await catatKodeSalah(pathPercobaan, sesiId, uid);

        if (hasil.dibatasi) {
          return json({
            ok: false,
            reason: "dibatasi",
            sisaPercobaan: 0,
            diblokirSampai: hasil.diblokirSampai?.toISOString() ?? null,
            pesan: "Batas percobaan tercapai. Coba lagi setelah 15 menit.",
          }, 429);
        }

        return json({
          ok: false,
          reason: "kode_salah",
          sisaPercobaan: hasil.sisaPercobaan,
          pesan: "Kode presensi tidak sesuai.",
        });
      }

      const diblokirSampai = await resetPercobaanJikaTidakDiblokir(
        pathPercobaan,
      );

      if (diblokirSampai) {
        return json({
          ok: false,
          reason: "dibatasi",
          diblokirSampai: diblokirSampai.toISOString(),
          pesan: "Terlalu banyak percobaan salah. Coba lagi setelah 15 menit.",
        }, 429);
      }

      const berlakuSampai = new Date(Date.now() + MASA_BERLAKU_TIKET_MS);
      await simpanTiket(`sesi/${sesiId}/kodeLolos/${uid}`, {
        sesiId,
        uid,
        berlakuSampai,
        createdAt: new Date(),
      });

      return json({
        ok: true,
        reason: "kode_benar",
        berlakuSampai: berlakuSampai.toISOString(),
      });
    } catch (error) {
      if (error instanceof BackendError) {
        return json({ error: error.message }, error.status);
      }

      return json({ error: "Gagal memeriksa kode presensi." }, 500);
    }
  },
};