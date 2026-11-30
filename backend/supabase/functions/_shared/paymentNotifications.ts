import { ambilKoleksi, buatDokumenBaru, kirimFcm } from "./firebase.ts";

export async function kirimNotifikasiPembayaran(args: {
  uid: string;
  orderId: string;
  tagihanId: string;
  sesiId: string;
  kelasId: string;
  status: "success" | "failed";
  nominal: number;
}): Promise<void> {
  const { uid, orderId, tagihanId, sesiId, kelasId, status, nominal } = args;
  const tipe = status === "success"
    ? "pembayaran_berhasil"
    : "pembayaran_gagal";
  const judul = status === "success"
    ? "Pembayaran berhasil"
    : "Pembayaran gagal";
  const nominalRupiah = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(nominal);
  const isi = status === "success"
    ? `Pembayaran denda sebesar ${nominalRupiah} berhasil.`
    : `Pembayaran denda sebesar ${nominalRupiah} gagal. Silakan coba lagi.`;
  const notifId = `${tipe}_${orderId}`;
  const baru = await buatDokumenBaru(
    `users/${uid}/notifikasi/${notifId}`,
    {
      tipe,
      judul,
      isi,
      dibaca: false,
      createdAt: new Date(),
      kelasId,
      sesiId,
    },
  );

  if (!baru) return;

  const perangkat = await ambilKoleksi(`users/${uid}/perangkat`);
  for (const item of perangkat) {
    if (typeof item.tokenFcm !== "string" || !item.tokenFcm) continue;
    try {
      await kirimFcm(item.tokenFcm, judul, isi, {
        jenis: tipe,
        refId: tagihanId,
        orderId,
        tagihanId,
        sesiId,
        kelasId,
      });
    } catch {
      // Dokumen notifikasi tetap tersedia jika push gagal.
    }
  }
}
