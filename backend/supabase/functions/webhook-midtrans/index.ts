import {
  ambilDok,
  ambilDokDenganVersi,
  BackendError,
  json,
  perbaruiDokumen,
  perbaruiDokumenSejakVersi,
} from "../_shared/firebase.ts";
import { kirimNotifikasiPembayaran } from "../_shared/paymentNotifications.ts";

const MIDTRANS_SERVER_KEY = Deno.env.get("MIDTRANS_SERVER_KEY");
const MIDTRANS_SIGNATURE_KEY = Deno.env.get("MIDTRANS_SIGNATURE_KEY");
const MIDTRANS_API = "https://api.sandbox.midtrans.com";
const STATUS_GAGAL = new Set(["deny", "cancel", "expire", "failure"]);

type NotifikasiMidtrans = {
  order_id?: unknown;
  status_code?: unknown;
  gross_amount?: unknown;
  signature_key?: unknown;
};

function samaKonstanWaktu(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let beda = 0;
  for (let i = 0; i < a.length; i += 1) {
    beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return beda === 0;
}

async function signatureMidtrans(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  key: string,
): Promise<string> {
  const bytes = new TextEncoder().encode(
    orderId + statusCode + grossAmount + key,
  );
  const hash = await crypto.subtle.digest("SHA-512", bytes);
  return [...new Uint8Array(hash)]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function otorisasiMidtrans(): string {
  if (!MIDTRANS_SERVER_KEY) {
    throw new BackendError(500, "Secret server Midtrans belum dikonfigurasi.");
  }
  return `Basic ${btoa(`${MIDTRANS_SERVER_KEY}:`)}`;
}

async function kirimNotifikasiUntukStatus(
  orderId: string,
  status: "success" | "failed",
  bayar: Record<string, unknown>,
): Promise<void> {
  const tagihanId = typeof bayar.tagihanId === "string" ? bayar.tagihanId : "";
  const tagihan = tagihanId ? await ambilDok(`tagihan/${tagihanId}`) : null;
  if (!tagihan) {
    throw new BackendError(500, "Tagihan pembayaran tidak ditemukan.");
  }

  await kirimNotifikasiPembayaran({
    uid: String(bayar.userId),
    orderId,
    tagihanId,
    sesiId: String(tagihan.sesiId),
    kelasId: String(tagihan.kelasId),
    status,
    nominal: Number(bayar.nominal),
  });
}

export default {
  fetch: async (req: Request) => {
    if (req.method !== "POST") {
      return new Response("method not allowed", { status: 405 });
    }
    if (!MIDTRANS_SIGNATURE_KEY) {
      return json(
        { error: "Secret signature Midtrans belum dikonfigurasi." },
        500,
      );
    }

    let notice: NotifikasiMidtrans;
    try {
      notice = await req.json() as NotifikasiMidtrans;
    } catch {
      return json({ error: "Body webhook bukan JSON yang valid." }, 400);
    }

    const orderId = typeof notice.order_id === "string" ? notice.order_id : "";
    const statusCode = typeof notice.status_code === "string" ||
        typeof notice.status_code === "number"
      ? String(notice.status_code)
      : "";
    const grossAmount = typeof notice.gross_amount === "string" ||
        typeof notice.gross_amount === "number"
      ? String(notice.gross_amount)
      : "";
    const signatureKey = typeof notice.signature_key === "string"
      ? notice.signature_key.toLowerCase()
      : "";

    if (!orderId || !statusCode || !grossAmount || !signatureKey) {
      return json({ error: "Data webhook Midtrans tidak lengkap." }, 400);
    }

    try {
      const expectedSignature = await signatureMidtrans(
        orderId,
        statusCode,
        grossAmount,
        MIDTRANS_SIGNATURE_KEY,
      );
      if (!samaKonstanWaktu(signatureKey, expectedSignature)) {
        return json({ error: "Signature webhook tidak valid." }, 401);
      }

      const statusResponse = await fetch(
        `${MIDTRANS_API}/v2/${encodeURIComponent(orderId)}/status`,
        {
          headers: {
            Authorization: otorisasiMidtrans(),
            Accept: "application/json",
          },
        },
      );
      if (!statusResponse.ok) {
        throw new BackendError(
          502,
          "Status transaksi gagal diverifikasi ke Midtrans.",
        );
      }

      const statusMidtrans = await statusResponse.json() as {
        order_id?: string;
        transaction_status?: string;
        fraud_status?: string;
        gross_amount?: string;
        payment_type?: string;
      };
      if (statusMidtrans.order_id !== orderId) {
        return json({ error: "Order ID hasil verifikasi tidak cocok." }, 400);
      }

      const versiPembayaran = await ambilDokDenganVersi(
        `pembayaran/${orderId}`,
      );
      if (!versiPembayaran) {
        return json({ error: "Pembayaran tidak ditemukan." }, 404);
      }

      const bayar = versiPembayaran.data;
      const nominal = bayar.nominal;
      if (
        typeof nominal !== "number" ||
        !Number.isSafeInteger(nominal) ||
        Number(grossAmount) !== nominal ||
        Number(statusMidtrans.gross_amount) !== nominal
      ) {
        return json(
          { error: "Nominal transaksi tidak cocok dengan tagihan." },
          400,
        );
      }

      const transactionStatus = statusMidtrans.transaction_status ?? "";
      const finalStatus: "success" | "failed" | null =
        transactionStatus === "settlement" ||
          (transactionStatus === "capture" &&
            statusMidtrans.fraud_status === "accept")
          ? "success"
          : STATUS_GAGAL.has(transactionStatus)
          ? "failed"
          : null;

      if (!finalStatus) {
        if (bayar.status === "pending") {
          await perbaruiDokumenSejakVersi(
            `pembayaran/${orderId}`,
            {
              statusMidtrans: transactionStatus,
              updatedAt: new Date(),
            },
            versiPembayaran.updateTime,
          );
        }
        return new Response("ok");
      }

      let pembayaranTerbaru = versiPembayaran;
      let statusTersimpan = bayar.status;

      for (let coba = 0; coba < 3; coba += 1) {
        if (statusTersimpan === "success") break;
        if (statusTersimpan === "failed" && finalStatus === "failed") break;

        const menang = await perbaruiDokumenSejakVersi(
          `pembayaran/${orderId}`,
          {
            status: finalStatus,
            statusMidtrans: transactionStatus,
            metode: typeof statusMidtrans.payment_type === "string"
              ? statusMidtrans.payment_type
              : undefined,
            updatedAt: new Date(),
            ...(finalStatus === "success" ? { paidAt: new Date() } : {}),
          },
          pembayaranTerbaru.updateTime,
        );
        if (menang) {
          statusTersimpan = finalStatus;
          break;
        }

        const versiBaru = await ambilDokDenganVersi(`pembayaran/${orderId}`);
        if (!versiBaru) {
          throw new BackendError(500, "Dokumen pembayaran menghilang.");
        }
        pembayaranTerbaru = versiBaru;
        statusTersimpan = versiBaru.data.status;
      }

      if (statusTersimpan === "success") {
        const tagihanId = typeof bayar.tagihanId === "string"
          ? bayar.tagihanId
          : "";
        const tagihan = tagihanId
          ? await ambilDok(`tagihan/${tagihanId}`)
          : null;
        if (!tagihan) {
          throw new BackendError(500, "Tagihan pembayaran tidak ditemukan.");
        }
        if (tagihan.nominal !== nominal) {
          throw new BackendError(
            409,
            "Nominal tagihan berubah; status lunas tidak diperbarui.",
          );
        }
        await perbaruiDokumen(`tagihan/${tagihanId}`, {
          status: "lunas",
          paidAt: new Date(),
        });
        await kirimNotifikasiUntukStatus(orderId, "success", bayar);
      } else if (statusTersimpan === "failed") {
        await kirimNotifikasiUntukStatus(orderId, "failed", bayar);
      } else {
        throw new BackendError(503, "Status pembayaran sedang diproses ulang.");
      }

      return new Response("ok");
    } catch (error) {
      if (error instanceof BackendError) {
        return json({ error: error.message }, error.status);
      }
      return json({ error: "Terjadi kesalahan saat memproses webhook." }, 500);
    }
  },
};
