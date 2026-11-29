Deno.env.set("FIREBASE_PROJECT_ID", "sip-sprint-2-kelompok-6");
Deno.env.set("MIDTRANS_SERVER_KEY", "local-test-server-key");
Deno.env.set(
  "FIREBASE_SERVICE_ACCOUNT",
  JSON.stringify({
    project_id: "sip-sprint-2-kelompok-6",
    client_email: "local-test@example.invalid",
    private_key: "not-used-by-these-tests",
  }),
);
Deno.env.set("MIDTRANS_SIGNATURE_KEY", "local-test-signature-key");

const { default: buatTransaksi, cekStatusMidtrans } = await import(
  "./buat-transaksi/index.ts"
);
const { default: webhookMidtrans } = await import(
  "./webhook-midtrans/index.ts"
);

Deno.test(
  "cekStatusMidtrans mengembalikan null saat Snap belum punya status",
  async () => {
    const fetchAsli = globalThis.fetch;
    globalThis.fetch = () =>
      Promise.resolve(new Response(null, { status: 404 }));

    try {
      const status = await cekStatusMidtrans("SIP-local-test-order");
      if (status !== null) {
        throw new Error("Status 404 seharusnya menghasilkan null.");
      }
    } finally {
      globalThis.fetch = fetchAsli;
    }
  },
);

Deno.test("buat-transaksi menolak permintaan tanpa token Firebase", async () => {
  const response = await buatTransaksi.fetch(
    new Request("http://localhost/buat-transaksi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tagihanId: "sesi-test_uid-test" }),
    }),
  );

  if (response.status !== 401) {
    throw new Error(`Status yang diharapkan 401, diterima ${response.status}.`);
  }
});

Deno.test("webhook-midtrans menolak signature yang tidak valid", async () => {
  const response = await webhookMidtrans.fetch(
    new Request("http://localhost/webhook-midtrans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: "SIP-local-test-order",
        status_code: "200",
        gross_amount: "5000.00",
        signature_key: "signature-palsu",
      }),
    }),
  );

  if (response.status !== 401) {
    throw new Error(`Status yang diharapkan 401, diterima ${response.status}.`);
  }
});
