import {
  ambilDok,
  ambilDokDenganVersi,
  BackendError,
  buatDokumenBaru,
  cariDokumenDenganField,
  json,
  perbaruiDokumenSejakVersi,
  verifikasiToken,
} from "../_shared/firebase.ts";

const MIDTRANS_SERVER_KEY = Deno.env.get("MIDTRANS_SERVER_KEY");
const MIDTRANS_API = "https://api.sandbox.midtrans.com";
const MIDTRANS_SNAP = "https://app.sandbox.midtrans.com";
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function teks(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function otorisasiMidtrans(): string {
  if (!MIDTRANS_SERVER_KEY) {
    throw new BackendError(500, "Secret Midtrans belum dikonfigurasi.");
  }
  return `Basic ${btoa(`${MIDTRANS_SERVER_KEY}:`)}`;
}

export async function cekStatusMidtrans(orderId: string): Promise<
  {
    transaction_status?: string;
    gross_amount?: string;
  } | null
> {
  const response = await fetch(
    `${MIDTRANS_API}/v2/${encodeURIComponent(orderId)}/status`,
    {
      headers: {
        Authorization: otorisasiMidtrans(),
        Accept: "application/json",
      },
    },
  );

  if (response.status === 404) return null;

  if (!response.ok) {
    throw new BackendError(502, "Status transaksi Midtrans gagal diperiksa.");
  }

  return await response.json() as {
    transaction_status?: string;
    gross_amount?: string;
  };
}

const LOCK_MAX_AGE_MS = 5 * 60 * 1000;

type KlaimPembayaran = {
  path: string;
  owner: string;
};

async function klaimPembuatanPembayaran(
  tagihanId: string,
  uid: string,
): Promise<KlaimPembayaran | null> {
  const path = `pembayaranLocks/${tagihanId}`;
  const owner = crypto.randomUUID();

  const data = {
    tagihanId,
    userId: uid,
    owner,
    status: "processing",
    startedAt: new Date(),
  };

  if (await buatDokumenBaru(path, data)) return { path, owner };

  for (let percobaan = 0; percobaan < 3; percobaan += 1) {
    const lock = await ambilDokDenganVersi(path);

    if (!lock) {
      if (await buatDokumenBaru(path, data)) return { path, owner };
      continue;
    }

    if (lock.data.status === "needs_review") return null;

    const mulai = lock.data.startedAt instanceof Date
      ? lock.data.startedAt.getTime()
      : new Date(String(lock.data.startedAt ?? "")).getTime();

    const masihDiproses = lock.data.status === "processing" &&
      Number.isFinite(mulai) &&
      Date.now() - mulai < LOCK_MAX_AGE_MS;

    if (masihDiproses) return null;

    const berhasilDiambil = await perbaruiDokumenSejakVersi(
      path,
      data,
      lock.updateTime,
    );

    if (berhasilDiambil) return { path, owner };
  }

  return null;
}

async function lepaskanKlaimPembayaran(
  klaim: KlaimPembayaran,
  status: "ready" | "failed" | "needs_review",
): Promise<void> {
  const lock = await ambilDokDenganVersi(klaim.path);

  if (!lock || lock.data.owner !== klaim.owner) return;

  await perbaruiDokumenSejakVersi(
    klaim.path,
    { status, finishedAt: new Date() },
    lock.updateTime,
  );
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

    const tagihanId = teks(body.tagihanId).trim();
    if (!tagihanId || tagihanId.includes("/") || tagihanId.length > 500) {
      return json({ error: "tagihanId tidak valid." }, 400);
    }

    try {
      const uid = await verifikasiToken(req);
      const [profil, tagihan] = await Promise.all([
        ambilDok(`users/${uid}`),
        ambilDok(`tagihan/${tagihanId}`),
      ]);

      if (!tagihan || teks(tagihan.userId) !== uid) {
        throw new BackendError(404, "Tagihan tidak ditemukan.");
      }
      if (teks(profil?.role) !== "praktikan") {
        throw new BackendError(
          403,
          "Hanya Praktikan yang dapat membayar tagihan.",
        );
      }
      if (teks(tagihan.status) === "lunas") {
        throw new BackendError(409, "Tagihan sudah lunas.");
      }
      if (teks(tagihan.status) !== "belum_dibayar") {
        throw new BackendError(409, "Status tagihan tidak dapat dibayar.");
      }

      const nominal = tagihan.nominal;
      if (
        typeof nominal !== "number" || !Number.isSafeInteger(nominal) ||
        nominal <= 0
      ) {
        throw new BackendError(500, "Nominal tagihan tidak valid.");
      }

      const pembayaranLama = await cariDokumenDenganField(
        "pembayaran",
        "tagihanId",
        tagihanId,
      );
      if (
        pembayaranLama.some((item) =>
          item.userId === uid && item.status === "success"
        )
      ) {
        throw new BackendError(
          409,
          "Tagihan sudah memiliki pembayaran berhasil.",
        );
      }
      const pending = pembayaranLama.find((item) =>
        item.status === "pending" && item.userId === uid
      );

      if (pending) {
        const orderIdLama = teks(pending.id);
        const redirectUrlLama = teks(pending.redirectUrl);
        const dibuat = pending.createdAt instanceof Date
          ? pending.createdAt.getTime()
          : new Date(teks(pending.createdAt)).getTime();
        const masihBerlaku = Number.isFinite(dibuat) &&
          Date.now() - dibuat < PENDING_MAX_AGE_MS;

        if (!orderIdLama || !masihBerlaku || !redirectUrlLama) {
          throw new BackendError(
            409,
            "Transaksi sebelumnya kedaluwarsa atau tidak memiliki URL pembayaran. Tunggu pembaruan status sebelum mencoba lagi.",
          );
        }

        const status = await cekStatusMidtrans(orderIdLama);

        // 404 berarti Snap sudah dibuat, tetapi metode pembayaran belum dipilih.
        // Gunakan URL transaksi lama; jangan membuat order baru.
        if (status === null) {
          return json({
            redirectUrl: redirectUrlLama,
            orderId: orderIdLama,
          });
        }

        if (
          status.transaction_status === "pending" &&
          Number(status.gross_amount) === nominal
        ) {
          return json({
            redirectUrl: redirectUrlLama,
            orderId: orderIdLama,
          });
        }

        if (
          ["settlement", "capture"].includes(status.transaction_status ?? "")
        ) {
          throw new BackendError(
            409,
            "Pembayaran sedang dikonfirmasi. Muat ulang status tagihan sebentar lagi.",
          );
        }

        if (
          ["deny", "cancel", "expire", "failure"].includes(
            status.transaction_status ?? "",
          )
        ) {
          throw new BackendError(
            409,
            "Transaksi lama menunggu pembaruan webhook. Coba lagi setelah status tagihan berubah.",
          );
        }

        throw new BackendError(
          409,
          "Transaksi lama masih diproses Midtrans.",
        );
      }

      const klaim = await klaimPembuatanPembayaran(tagihanId, uid);
      if (!klaim) {
        throw new BackendError(
          409,
          "Permintaan pembayaran sedang diproses atau menunggu pemeriksaan. Coba lagi nanti.",
        );
      }

      let snapBerhasil = false;
      let pembayaranTersimpan = false;

      try {
        const orderId = `SIP${Date.now().toString(36)}${
          crypto.randomUUID().replaceAll("-", "").slice(0, 16)
        }`;

        const response = await fetch(
          `${MIDTRANS_SNAP}/snap/v1/transactions`,
          {
            method: "POST",
            headers: {
              Authorization: otorisasiMidtrans(),
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({
              transaction_details: {
                order_id: orderId,
                gross_amount: nominal,
              },
            }),
            signal: AbortSignal.timeout(60_000),
          },
        );

        const snap = await response.json() as {
          redirect_url?: string;
          error_messages?: string[];
        };

        if (!response.ok || typeof snap.redirect_url !== "string") {
          throw new BackendError(502, "Midtrans gagal membuat transaksi.");
        }

        snapBerhasil = true;

        const baru = await buatDokumenBaru(`pembayaran/${orderId}`, {
          tagihanId,
          userId: uid,
          nominal,
          status: "pending",
          redirectUrl: snap.redirect_url,
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        if (!baru) {
          throw new BackendError(502, "ID transaksi pembayaran bertabrakan.");
        }

        pembayaranTersimpan = true;
        return json({ redirectUrl: snap.redirect_url, orderId });
      } finally {
        await lepaskanKlaimPembayaran(
          klaim,
          pembayaranTersimpan
            ? "ready"
            : snapBerhasil
            ? "needs_review"
            : "failed",
        );
      }
    } catch (error) {
      if (error instanceof BackendError) {
        return json({ error: error.message }, error.status);
      }
      return json({ error: "Terjadi kesalahan saat membuat transaksi." }, 500);
    }
  },
};
