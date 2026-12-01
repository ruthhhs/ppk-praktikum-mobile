import {
  aksesTokenFirebase,
  ambilDok,
  ambilKoleksi,
  BackendError,
  buatDokumenBaru,
  json,
  kirimFcm,
  verifikasiToken,
} from "../_shared/firebase.ts";

type JenisNotifikasi =
  | "sesi_dibuka"
  | "sesi_ditutup"
  | "jadwal_berubah"
  | "izin_diterima"
  | "izin_ditolak";

type KonteksNotifikasi = {
  jenis: JenisNotifikasi;
  refId: string;
  kelasId: string;
  sesiId?: string;
  jadwalId?: string;
  praktikanUid?: string;
  pertemuanKe?: number;
  judul: string;
  isi: string;
  penerimaUids: string[];
};

function teks(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function daftarTeks(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function angka(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

async function buatKonteks(
  uid: string,
  jenis: JenisNotifikasi,
  refId: string,
): Promise<KonteksNotifikasi> {
  let kelasId = "";
  let sesiId: string | undefined;
  let jadwalId: string | undefined;
  let praktikanUid: string | undefined;
  let pertemuanKe: number | undefined;
  let judul = "";
  let isi = "";
  let penerimaUids: string[] = [];

  if (jenis === "sesi_dibuka" || jenis === "sesi_ditutup") {
    const sesi = await ambilDok(`sesi/${refId}`);
    if (!sesi) throw new BackendError(404, "Sesi tidak ditemukan.");

    const statusYangDiharapkan = jenis === "sesi_dibuka" ? "dibuka" : "ditutup";
    if (sesi.status !== statusYangDiharapkan) {
      throw new BackendError(
        409,
        jenis === "sesi_dibuka"
          ? "Sesi tidak sedang dibuka."
          : "Sesi belum ditutup.",
      );
    }

    sesiId = refId;
    kelasId = teks(sesi.kelasId);
    jadwalId = teks(sesi.jadwalId) || undefined;

    const jadwal = jadwalId ? await ambilDok(`jadwal/${jadwalId}`) : null;
    pertemuanKe = angka(jadwal?.pertemuanKe);

    if (jenis === "sesi_dibuka") {
      judul = "Sesi praktikum dibuka";
      isi = pertemuanKe
        ? `Sesi pertemuan ${pertemuanKe} sudah dibuka. Silakan lakukan presensi.`
        : "Sesi praktikum sudah dibuka. Silakan lakukan presensi.";
    } else {
      judul = "Sesi praktikum ditutup";
      isi = pertemuanKe
        ? `Sesi pertemuan ${pertemuanKe} sudah ditutup.`
        : "Sesi praktikum sudah ditutup.";
    }
  } else if (jenis === "jadwal_berubah") {
    const jadwal = await ambilDok(`jadwal/${refId}`);
    if (!jadwal) throw new BackendError(404, "Jadwal tidak ditemukan.");

    jadwalId = refId;
    kelasId = teks(jadwal.kelasId);
    pertemuanKe = angka(jadwal.pertemuanKe);

    const waktu = [teks(jadwal.jamMulai), teks(jadwal.jamSelesai)]
      .filter(Boolean)
      .join("–");
    const lokasi = teks(jadwal.lokasi);
    const detail = [
      teks(jadwal.tanggal),
      waktu ? `pukul ${waktu}` : "",
      lokasi ? `di ${lokasi}` : "",
    ].filter(Boolean).join(", ");

    judul = "Jadwal praktikum berubah";
    isi = `Jadwal${pertemuanKe ? ` pertemuan ${pertemuanKe}` : ""} diperbarui${
      detail ? ` menjadi ${detail}` : ""
    }.`;
  } else {
    const separator = refId.lastIndexOf("_");
    if (separator <= 0 || separator === refId.length - 1) {
      throw new BackendError(400, "ID pengajuan izin tidak valid.");
    }

    sesiId = refId.slice(0, separator);
    praktikanUid = refId.slice(separator + 1);

    const sesi = await ambilDok(`sesi/${sesiId}`);
    if (!sesi) throw new BackendError(404, "Sesi izin tidak ditemukan.");

    kelasId = teks(sesi.kelasId);
    jadwalId = teks(sesi.jadwalId) || undefined;

    const izin = await ambilDok(
      `sesi/${sesiId}/pengajuanIzin/${praktikanUid}`,
    );
    if (!izin) throw new BackendError(404, "Pengajuan izin tidak ditemukan.");

    const statusYangDiharapkan = jenis === "izin_diterima"
      ? "diterima"
      : "ditolak";

    if (
      teks(izin.userId) !== praktikanUid ||
      teks(izin.status) !== statusYangDiharapkan
    ) {
      throw new BackendError(409, "Status pengajuan izin belum sesuai.");
    }

    const jadwal = jadwalId ? await ambilDok(`jadwal/${jadwalId}`) : null;
    pertemuanKe = angka(jadwal?.pertemuanKe);
    penerimaUids = [praktikanUid];

    judul = jenis === "izin_diterima"
      ? "Pengajuan izin diterima"
      : "Pengajuan izin ditolak";
    isi = `Pengajuan izin${
      pertemuanKe ? ` untuk pertemuan ${pertemuanKe}` : ""
    } ${statusYangDiharapkan}.`;
  }

  if (!kelasId) {
    throw new BackendError(400, "Kelas pada data acuan tidak ditemukan.");
  }

  const kelas = await ambilDok(`kelas/${kelasId}`);
  if (!kelas) throw new BackendError(404, "Kelas tidak ditemukan.");

  const praktikumId = teks(kelas.praktikumId);
  const praktikum = praktikumId
    ? await ambilDok(`praktikum/${praktikumId}`)
    : null;

  const profilPemanggil = await ambilDok(`users/${uid}`);
  const role = teks(profilPemanggil?.role);

  const asprakDitugaskan = (role === "asprak" || role === "asisten") &&
    daftarTeks(kelas.asistenUids).includes(uid);

  const aslabDitugaskan = role === "aslab" &&
    daftarTeks(praktikum?.aslabUids).includes(uid);

  if (!asprakDitugaskan && !aslabDitugaskan) {
    throw new BackendError(
      403,
      "Akun ini tidak ditugaskan pada kelas tersebut.",
    );
  }

  if (penerimaUids.length === 0) {
    const peserta = await ambilKoleksi(`kelas/${kelasId}/peserta`);
    penerimaUids = peserta
      .filter((item) => item.aktif === true)
      .map((item) => teks(item.uid) || teks(item.id))
      .filter(Boolean);
  }

  return {
    jenis,
    refId,
    kelasId,
    sesiId,
    jadwalId,
    praktikanUid,
    pertemuanKe,
    judul,
    isi,
    penerimaUids: [...new Set(penerimaUids)],
  };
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
        typeof parsed !== "object" || parsed === null || Array.isArray(parsed)
      ) {
        return json({ error: "Body permintaan tidak valid." }, 400);
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return json({ error: "Body permintaan bukan JSON yang valid." }, 400);
    }

    const jenis = teks(body.jenis);
    const refId = teks(body.refId).trim();
    const jenisDiizinkan: JenisNotifikasi[] = [
      "sesi_dibuka",
      "sesi_ditutup",
      "jadwal_berubah",
      "izin_diterima",
      "izin_ditolak",
    ];

    if (!jenisDiizinkan.includes(jenis as JenisNotifikasi) || !refId) {
      return json({ error: "Jenis atau refId notifikasi tidak valid." }, 400);
    }

    try {
      const uid = await verifikasiToken(req);
      const konteks = await buatKonteks(
        uid,
        jenis as JenisNotifikasi,
        refId,
      );

      // Pastikan konfigurasi service account dan access token tersedia.
      await aksesTokenFirebase();

      let dibuat = 0;
      let duplikat = 0;
      let pushBerhasil = 0;
      let pushGagal = 0;

      for (const penerimaUid of konteks.penerimaUids) {
        const notifikasiId = `${konteks.jenis}_${konteks.refId}_${penerimaUid}`;

        const dataNotifikasi: Record<string, unknown> = {
          tipe: konteks.jenis,
          judul: konteks.judul,
          isi: konteks.isi,
          dibaca: false,
          createdAt: new Date(),
          kelasId: konteks.kelasId,
          sesiId: konteks.sesiId,
          jadwalId: konteks.jadwalId,
        };

        const baru = await buatDokumenBaru(
          `users/${penerimaUid}/notifikasi/${notifikasiId}`,
          dataNotifikasi,
        );

        if (!baru) {
          duplikat += 1;
          continue;
        }

        dibuat += 1;

        try {
          const perangkat = await ambilKoleksi(
            `users/${penerimaUid}/perangkat`,
          );

          for (const item of perangkat) {
            const tokenFcm = teks(item.tokenFcm);
            if (!tokenFcm) continue;

            try {
              await kirimFcm(tokenFcm, konteks.judul, konteks.isi, {
                jenis: konteks.jenis,
                refId: konteks.refId,
                ...(konteks.sesiId ? { sesiId: konteks.sesiId } : {}),
                ...(konteks.jadwalId ? { jadwalId: konteks.jadwalId } : {}),
                kelasId: konteks.kelasId,
              });
              pushBerhasil += 1;
            } catch {
              pushGagal += 1;
            }
          }
        } catch {
          pushGagal += 1;
        }
      }

      return json({
        ok: true,
        penerima: konteks.penerimaUids.length,
        notifikasiBaru: dibuat,
        duplikat: duplikat,
        pushBerhasil,
        pushGagal,
      });
    } catch (error) {
      if (error instanceof BackendError) {
        return json({ error: error.message }, error.status);
      }

      return json({ error: "Terjadi kesalahan pada fungsi notifikasi." }, 500);
    }
  },
};
