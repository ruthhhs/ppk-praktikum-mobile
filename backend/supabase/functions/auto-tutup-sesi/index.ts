import {
  aksesTokenFirebase,
  ambilDokDenganVersi,
  ambilKoleksi,
  perbaruiDokumenSejakVersi,
} from "../_shared/firebase.ts";

type Dokumen = Record<string, unknown> & { id?: string };

const FIREBASE_PROJECT_ID = Deno.env.get("FIREBASE_PROJECT_ID");
const FIRESTORE_BASE = FIREBASE_PROJECT_ID
  ? `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`
  : "";

function waktu(value: unknown): Date | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  if (typeof value === "string") {
    const hasil = new Date(value);
    if (Number.isFinite(hasil.getTime())) return hasil;
  }
  return null;
}

function pathAman(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

async function hapusKunciSejakVersi(
  path: string,
  updateTime: string,
): Promise<boolean> {
  if (!FIREBASE_PROJECT_ID || !FIRESTORE_BASE) {
    throw new Error("FIREBASE_PROJECT_ID belum dikonfigurasi.");
  }

  const accessToken = await aksesTokenFirebase();
  const namaDokumen =
    `projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`;

  const response = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      writes: [{
        delete: namaDokumen,
        currentDocument: { updateTime },
      }],
    }),
  });

  if (response.ok || response.status === 404) return true;

  let statusError = "";
  try {
    const hasil = await response.json();
    statusError = hasil?.error?.status ?? "";
  } catch {
    // Abaikan respons error yang bukan JSON.
  }

  if (
    response.status === 409 ||
    statusError === "ABORTED" ||
    statusError === "FAILED_PRECONDITION" ||
    statusError === "NOT_FOUND"
  ) {
    return false;
  }

  throw new Error(`Gagal menghapus kunci Firestore (${response.status}).`);
}

async function hapusKunciSesi(
  koleksi: string,
  dokumen: Dokumen,
  sesiId: string,
): Promise<void> {
  if (typeof dokumen.id !== "string" || dokumen.sesiId !== sesiId) return;

  const path = `${koleksi}/${dokumen.id}`;
  const terbaru = await ambilDokDenganVersi(path);

  if (!terbaru || terbaru.data.sesiId !== sesiId) return;

  await hapusKunciSejakVersi(path, terbaru.updateTime);
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return Response.json({ error: "Method tidak didukung." }, { status: 405 });
  }

  const rahasia = Deno.env.get("AUTO_TUTUP_SESI_SECRET");
  if (!rahasia || request.headers.get("x-cron-secret") !== rahasia) {
    return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  }

  try {
    const sekarang = new Date();

    const [daftarSesi, kunciAsprak, kunciLab] = await Promise.all([
      ambilKoleksi("sesi"),
      ambilKoleksi("kunciSesiAsprak"),
      ambilKoleksi("kunciSesiLaboratorium"),
    ]);

    let jumlahDitutup = 0;
    let jumlahTerlewat = 0;

    for (const sesi of daftarSesi) {
      if (typeof sesi.id !== "string") continue;

      const selesaiAt = waktu(sesi.selesaiAt);
      if (!selesaiAt || selesaiAt.getTime() > sekarang.getTime()) continue;

      if (sesi.status !== "dibuka" && sesi.status !== "belum_dibuka") continue;
      if (sesi.status === "belum_dibuka" && sesi.terlewat === true) continue;

      const sesiId = sesi.id;
      const pathSesi = `sesi/${sesiId}`;
      const terbaru = await ambilDokDenganVersi(pathSesi);

      if (!terbaru) continue;

      const statusTerbaru = terbaru.data.status;
      const selesaiTerbaru = waktu(terbaru.data.selesaiAt);

      if (
        (statusTerbaru !== "dibuka" && statusTerbaru !== "belum_dibuka") ||
        !selesaiTerbaru ||
        selesaiTerbaru.getTime() > Date.now()
      ) {
        continue;
      }

      if (statusTerbaru === "belum_dibuka" && terbaru.data.terlewat === true) {
        continue;
      }

      const patch: Record<string, unknown> = {
        status: "ditutup",
        closedAt: sekarang,
      };

      if (statusTerbaru === "belum_dibuka") {
        patch.terlewat = true;
      }

      const berhasil = await perbaruiDokumenSejakVersi(
        pathSesi,
        patch,
        terbaru.updateTime,
      );

      if (!berhasil) continue;

      if (statusTerbaru === "dibuka") {
        await Promise.all([
          ...kunciAsprak.map((kunci) =>
            hapusKunciSesi("kunciSesiAsprak", kunci, sesiId)
          ),
          ...kunciLab.map((kunci) =>
            hapusKunciSesi("kunciSesiLaboratorium", kunci, sesiId)
          ),
        ]);
        jumlahDitutup += 1;
      } else {
        jumlahTerlewat += 1;
      }
    }

    return Response.json({
      berhasil: true,
      ditutup: jumlahDitutup,
      terlewat: jumlahTerlewat,
    });
  } catch (error) {
    console.error("Auto-tutup sesi gagal:", error);
    return Response.json({ error: "Auto-tutup sesi gagal." }, { status: 500 });
  }
});