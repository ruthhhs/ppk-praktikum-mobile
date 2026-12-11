import {
    assertFails,
    assertSucceeds,
    initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    query,
    serverTimestamp,
    setDoc,
    Timestamp,
    updateDoc,
    where,
    writeBatch,
} from "firebase/firestore";
import { readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const PROJECT_ID = "demo-sip";

const LAB_ID = "lab-b";
const LAB_OTHER_ID = "lab-c";

const PRAKTIKUM_ID = "praktikum-a";
const PRAKTIKUM_OTHER_ID = "praktikum-b";

const KELAS_ID = "kelas-a";
const KELAS_OTHER_ID = "kelas-b";

const SESI_OPEN_ID = "sesi-dibuka";
const SESI_SECOND_ID = "sesi-kedua";
const SESI_PENDING_ID = "sesi-belum-dibuka";
const SESI_OTHER_ID = "sesi-kelas-lain";

const JADWAL_ID = "jadwal-a";
const JADWAL_PENDING_ID = "jadwal-belum-dibuka";
const PRAKTIKAN_UID = "praktikan-1";
const PRAKTIKAN_OTHER_UID = "praktikan-2";

const ASLAB_UID = "aslab-1";
const ASLAB_OTHER_UID = "aslab-2";
const ASPRAK_UID = "asprak-1";
const ASPRAK_OTHER_UID = "asprak-2";
const ASPRAK_UNASSIGNED_UID = "asprak-3";
const ASPRAK_LEGACY_UID = "asisten-lama";

const TAGIHAN_ID = `${SESI_OPEN_ID}_${PRAKTIKAN_UID}`;
const TAGIHAN_OTHER_ID = `${SESI_OTHER_ID}_${PRAKTIKAN_OTHER_UID}`;
const PAYMENT_ID = "order-praktikan-1";

const TOKEN_FCM = "token-uji-1";

const rulesPath = fileURLToPath(new URL("../firestore.rules", import.meta.url));

let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: readFileSync(rulesPath, "utf8"),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const now = Timestamp.now();
    const mulaiAt = Timestamp.fromMillis(now.toMillis() + 5 * 60_000);
    const selesaiAt = Timestamp.fromMillis(now.toMillis() + 2 * 60 * 60_000);
    const tiketSampai = Timestamp.fromMillis(now.toMillis() + 10 * 60_000);

    await setDoc(doc(db, "users", ASLAB_UID), {
      role: "aslab",
    });

    await setDoc(doc(db, "users", ASLAB_OTHER_UID), {
      role: "aslab",
    });

    await setDoc(doc(db, "users", ASPRAK_UID), {
      role: "asprak",
    });

    await setDoc(doc(db, "users", ASPRAK_OTHER_UID), {
      role: "asprak",
    });

    await setDoc(doc(db, "users", ASPRAK_UNASSIGNED_UID), {
      role: "asprak",
    });

    await setDoc(doc(db, "users", ASPRAK_LEGACY_UID), {
      role: "asisten",
    });

    await setDoc(doc(db, "users", PRAKTIKAN_UID), {
      role: "praktikan",
    });

    await setDoc(doc(db, "users", PRAKTIKAN_OTHER_UID), {
      role: "praktikan",
    });

    await setDoc(doc(db, "praktikum", PRAKTIKUM_ID), {
      aktif: true,
      aslabUids: [ASLAB_UID],
      praktikanUids: [PRAKTIKAN_UID],
    });

    await setDoc(doc(db, "praktikum", PRAKTIKUM_OTHER_ID), {
      aktif: true,
      aslabUids: [ASLAB_OTHER_UID],
      praktikanUids: [PRAKTIKAN_OTHER_UID],
    });

    await setDoc(doc(db, "laboratorium", LAB_ID), {
      nama: "Lab B",
      deskripsi: "Data lab untuk pengujian emulator",
      lat: -7.0482375,
      lng: 110.440765625,
      cosLat: Math.cos((-7.0482375 * Math.PI) / 180),
      radiusMeter: 100,
      aktif: true,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "laboratorium", LAB_OTHER_ID), {
      nama: "Lab C",
      deskripsi: "Lab lain untuk pengujian lintas kelas",
      lat: -7.05,
      lng: 110.45,
      cosLat: Math.cos((-7.05 * Math.PI) / 180),
      radiusMeter: 100,
      aktif: true,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "kelas", KELAS_ID), {
      praktikumId: PRAKTIKUM_ID,
      nama: "Kelas A",
      labId: LAB_ID,
      asistenUids: [ASPRAK_UID],
      praktikanUids: [PRAKTIKAN_UID],
      aktif: true,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "kelas", KELAS_OTHER_ID), {
      praktikumId: PRAKTIKUM_OTHER_ID,
      nama: "Kelas B",
      labId: LAB_OTHER_ID,
      asistenUids: [ASPRAK_OTHER_UID],
      praktikanUids: [PRAKTIKAN_OTHER_UID],
      aktif: true,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "kelas", KELAS_ID, "peserta", PRAKTIKAN_UID), {
      uid: PRAKTIKAN_UID,
      nama: "Praktikan Uji",
      aktif: true,
      joinedAt: now,
    });

    await setDoc(
      doc(db, "kelas", KELAS_OTHER_ID, "peserta", PRAKTIKAN_OTHER_UID),
      {
        uid: PRAKTIKAN_OTHER_UID,
        nama: "Praktikan Lain",
        aktif: true,
        joinedAt: now,
      },
    );

    await setDoc(doc(db, "jadwal", JADWAL_ID), {
      kelasId: KELAS_ID,
      pertemuanKe: 1,
      tanggal: "2026-11-28",
      jamMulai: "08:00",
      jamSelesai: "10:00",
      lokasi: "Lab B",
      mulaiAt,
      selesaiAt,
      aktif: true,
    });

    await setDoc(doc(db, "jadwal", JADWAL_PENDING_ID), {
      kelasId: KELAS_ID,
      pertemuanKe: 2,
      tanggal: "2026-11-28",
      jamMulai: "08:00",
      jamSelesai: "10:00",
      lokasi: "Lab B",
      mulaiAt,
      selesaiAt,
      aktif: true,
    });

    await setDoc(doc(db, "sesi", SESI_OPEN_ID), {
      jadwalId: JADWAL_ID,
      kelasId: KELAS_ID,
      status: "dibuka",
      catatan: "",
      openedAt: now,
      closedAt: null,
      mulaiAt,
      selesaiAt,
      aktif: true,
    });

    await setDoc(doc(db, "sesi", SESI_SECOND_ID), {
      jadwalId: "jadwal-kedua",
      kelasId: KELAS_ID,
      status: "dibuka",
      catatan: "",
      openedAt: now,
      closedAt: null,
      mulaiAt,
      selesaiAt,
      aktif: true,
    });

    await setDoc(doc(db, "sesi", SESI_PENDING_ID), {
      jadwalId: "jadwal-belum-dibuka",
      kelasId: KELAS_ID,
      status: "belum_dibuka",
      catatan: "",
      openedAt: null,
      closedAt: null,
      mulaiAt,
      selesaiAt,
      aktif: true,
    });

    await setDoc(doc(db, "sesi", SESI_OTHER_ID), {
      jadwalId: "jadwal-kelas-lain",
      kelasId: KELAS_OTHER_ID,
      status: "dibuka",
      catatan: "",
      openedAt: now,
      closedAt: null,
      mulaiAt,
      selesaiAt,
      aktif: true,
    });

    await setDoc(doc(db, "kodePresensi", SESI_OPEN_ID), {
      kode: "1234",
      updatedAt: now,
    });

    await setDoc(doc(db, "kodePresensi", SESI_SECOND_ID), {
      kode: "5678",
      updatedAt: now,
    });

    await setDoc(doc(db, "kodePresensi", SESI_OTHER_ID), {
      kode: "4321",
      updatedAt: now,
    });

    for (const sesiId of [SESI_OPEN_ID, SESI_SECOND_ID]) {
      await setDoc(doc(db, "sesi", sesiId, "kodeLolos", PRAKTIKAN_UID), {
        sesiId,
        uid: PRAKTIKAN_UID,
        berlakuSampai: tiketSampai,
        createdAt: now,
      });
    }

    await setDoc(doc(db, "tagihan", TAGIHAN_ID), {
      userId: PRAKTIKAN_UID,
      sesiId: SESI_OPEN_ID,
      kelasId: KELAS_ID,
      praktikumId: PRAKTIKUM_ID,
      nominal: 5000,
      menitTerlambat: 5,
      status: "belum_dibayar",
      createdAt: now,
    });

    await setDoc(doc(db, "tagihan", TAGIHAN_OTHER_ID), {
      userId: PRAKTIKAN_OTHER_UID,
      sesiId: SESI_OTHER_ID,
      kelasId: KELAS_OTHER_ID,
      praktikumId: PRAKTIKUM_OTHER_ID,
      nominal: 5000,
      menitTerlambat: 5,
      status: "belum_dibayar",
      createdAt: now,
    });

    await setDoc(doc(db, "pembayaran", PAYMENT_ID), {
      tagihanId: TAGIHAN_ID,
      userId: PRAKTIKAN_UID,
      nominal: 5000,
      status: "pending",
      redirectUrl: "https://example.invalid/checkout",
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, "users", PRAKTIKAN_UID, "notifikasi", "notif-1"), {
      tipe: "sesi_dibuka",
      judul: "Sesi dibuka",
      isi: "Sesi praktikum sudah dibuka.",
      sesiId: SESI_OPEN_ID,
      dibaca: false,
      createdAt: now,
    });
  });
});

after(async () => {
  await testEnv.cleanup();
});

function dataPresensi(overrides = {}) {
  return {
    userId: PRAKTIKAN_UID,
    recordedAt: serverTimestamp(),
    kode: "1234",
    labId: LAB_ID,
    lat: -7.0482375,
    lng: 110.440765625,
    akurasi: 10,
    mocked: false,
    ...overrides,
  };
}

function dataLaboratorium(overrides = {}) {
  return {
    nama: "Lab Uji",
    deskripsi: "Laboratorium untuk tes Rules",
    lat: -7.0482375,
    lng: 110.440765625,
    cosLat: Math.cos((-7.0482375 * Math.PI) / 180),
    radiusMeter: 150,
    aktif: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

function dataJadwal(overrides = {}) {
  return {
    kelasId: KELAS_ID,
    pertemuanKe: 2,
    tanggal: "2026-12-05",
    jamMulai: "08:00",
    jamSelesai: "10:00",
    lokasi: "Lab B",
    aktif: true,
    ...overrides,
  };
}

function referensiPresensi(db, sesiId = SESI_OPEN_ID, uid = PRAKTIKAN_UID) {
  return doc(db, "sesi", sesiId, "presensi", uid);
}

async function bukaSesiUji(db, sesiId, asprakUid) {
  const waktuBuka = serverTimestamp();
  const batch = writeBatch(db);

  batch.update(doc(db, "sesi", sesiId), {
    status: "dibuka",
    openedAt: waktuBuka,
    dibukaPada: waktuBuka,
  });

  batch.set(doc(db, "kunciSesiAsprak", asprakUid), {
    sesiId,
    dibukaPada: waktuBuka,
  });

  batch.set(doc(db, "kunciSesiLaboratorium", LAB_ID), {
    sesiId,
    dibukaPada: waktuBuka,
  });

  return batch.commit();
}

async function tutupSesiUji(db, sesiId, asprakUid) {
  const waktuTutup = serverTimestamp();
  const batch = writeBatch(db);

  batch.update(doc(db, "sesi", sesiId), {
    status: "ditutup",
    closedAt: waktuTutup,
  });

  batch.delete(doc(db, "kunciSesiAsprak", asprakUid));
  batch.delete(doc(db, "kunciSesiLaboratorium", LAB_ID));

  return batch.commit();
}

test("praktikan boleh presensi di dalam radius pada sesi yang dibuka", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertSucceeds(setDoc(referensiPresensi(db), dataPresensi()));
});

test("praktikan ditolak jika koordinat di luar radius lab", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertFails(
    setDoc(referensiPresensi(db), dataPresensi({ lat: -7.052 })),
  );
});

test("praktikan ditolak jika lokasi ditandai mock", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertFails(
    setDoc(referensiPresensi(db), dataPresensi({ mocked: true })),
  );
});

test("praktikan ditolak jika akurasi GPS lebih dari 50 meter", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertFails(
    setDoc(referensiPresensi(db), dataPresensi({ akurasi: 51 })),
  );
});

test("praktikan boleh presensi dengan akurasi GPS tepat 50 meter", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertSucceeds(
    setDoc(referensiPresensi(db), dataPresensi({ akurasi: 50 })),
  );
});

test("praktikan ditolak jika memakai kode presensi yang salah", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertFails(
    setDoc(referensiPresensi(db), dataPresensi({ kode: "9999" })),
  );
});

test("praktikan ditolak jika mengirim labId yang salah", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertFails(
    setDoc(
      referensiPresensi(db),
      dataPresensi({ labId: "lab-tidak-terdaftar" }),
    ),
  );
});

test("praktikan tidak dapat presensi dua kali pada sesi yang sama", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();
  const presensiRef = referensiPresensi(db);

  await assertSucceeds(setDoc(presensiRef, dataPresensi()));
  await assertFails(setDoc(presensiRef, dataPresensi()));
});

test("presensi pada satu sesi tidak memblokir sesi lain", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertSucceeds(
    setDoc(referensiPresensi(db, SESI_OPEN_ID), dataPresensi()),
  );

  await assertSucceeds(
    setDoc(
      referensiPresensi(db, SESI_SECOND_ID),
      dataPresensi({ kode: "5678" }),
    ),
  );
});

test("praktikan ditolak jika sesi sudah ditutup", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "sesi", SESI_OPEN_ID), {
      jadwalId: JADWAL_ID,
      kelasId: KELAS_ID,
      status: "ditutup",
      catatan: "",
      openedAt: Timestamp.now(),
      closedAt: Timestamp.now(),
      aktif: true,
    });
  });

  await assertFails(
    setDoc(referensiPresensi(db, SESI_OPEN_ID), dataPresensi()),
  );
});

test("Asprak hanya dapat membaca kelas yang ditugaskan", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertSucceeds(getDoc(doc(db, "kelas", KELAS_ID)));

  await assertFails(getDoc(doc(db, "kelas", KELAS_OTHER_ID)));
});

test("Asprak dapat membaca dokumen praktikum tanpa dapat melisting koleksi", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertSucceeds(getDoc(doc(db, "praktikum", PRAKTIKUM_ID)));
  await assertFails(getDocs(collection(db, "praktikum")));
});

test("Aslab dapat membuat query praktikum miliknya", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(
    getDocs(
      query(
        collection(db, "praktikum"),
        where("aslabUids", "array-contains", ASLAB_UID),
      ),
    ),
  );
});

test("Aslab dapat membuat query akun Asprak termasuk role lama", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(
    getDocs(
      query(
        collection(db, "users"),
        where("role", "in", ["asprak", "asisten"]),
      ),
    ),
  );
});

test("Aslab dapat membuat query kelas praktikum miliknya", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(
    getDocs(
      query(collection(db, "kelas"), where("praktikumId", "==", PRAKTIKUM_ID)),
    ),
  );
});

test("Aslab dapat membuat query jadwal dan sesi kelas miliknya", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(
    getDocs(query(collection(db, "jadwal"), where("kelasId", "==", KELAS_ID))),
  );

  await assertSucceeds(
    getDocs(query(collection(db, "sesi"), where("kelasId", "==", KELAS_ID))),
  );
});

test("Aslab dapat membuat query tagihan dan pembayaran praktikum miliknya", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(
    getDocs(
      query(
        collection(db, "tagihan"),
        where("praktikumId", "==", PRAKTIKUM_ID),
      ),
    ),
  );

  await assertSucceeds(
    getDocs(
      query(collection(db, "pembayaran"), where("tagihanId", "==", TAGIHAN_ID)),
    ),
  );
});

test("Aslab hanya dapat memperbarui kelas pada praktikumnya sendiri", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(
    updateDoc(doc(db, "kelas", KELAS_ID), {
      updatedAt: serverTimestamp(),
    }),
  );

  await assertFails(
    updateDoc(doc(db, "kelas", KELAS_OTHER_ID), {
      updatedAt: serverTimestamp(),
    }),
  );
});

test("Asprak tidak dapat mengubah data kelas", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertFails(
    updateDoc(doc(db, "kelas", KELAS_ID), {
      updatedAt: serverTimestamp(),
    }),
  );
});

test("Aslab dapat menambahkan Asprak kedua ke kelas", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(
    updateDoc(doc(db, "kelas", KELAS_ID), {
      asistenUids: [ASPRAK_UID, ASPRAK_OTHER_UID],
      updatedAt: serverTimestamp(),
    }),
  );
});

test("Asprak kedua dapat membaca kelas setelah ditugaskan", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), "kelas", KELAS_ID), {
      asistenUids: [ASPRAK_UID, ASPRAK_OTHER_UID],
    });
  });

  const db = testEnv.authenticatedContext(ASPRAK_OTHER_UID).firestore();

  await assertSucceeds(getDoc(doc(db, "kelas", KELAS_ID)));
});

test("Asprak dapat mengubah tanggal jadwal kelasnya", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertSucceeds(
    updateDoc(doc(db, "jadwal", JADWAL_ID), {
      tanggal: "2026-12-12",
    }),
  );
});

test("Asprak tidak dapat mengubah nomor pertemuan jadwal", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertFails(
    updateDoc(doc(db, "jadwal", JADWAL_ID), {
      pertemuanKe: 2,
    }),
  );
});

test("Asprak tidak dapat membuat jadwal", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertFails(setDoc(doc(db, "jadwal", "jadwal-asprak"), dataJadwal()));
});

test("Asprak tidak dapat menghapus jadwal", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertFails(deleteDoc(doc(db, "jadwal", JADWAL_ID)));
});

test("Aslab pemilik kelas dapat membuat jadwal", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(setDoc(doc(db, "jadwal", "jadwal-aslab"), dataJadwal()));
});

test("Asprak dapat membuka sesi kelasnya", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertSucceeds(bukaSesiUji(db, SESI_PENDING_ID, ASPRAK_UID));
});

test("Asprak dapat membuka sesi setelah mulai memakai waktu jadwal, bukan timestamp sesi lama", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const sekarang = Date.now();

    await updateDoc(doc(db, "jadwal", JADWAL_PENDING_ID), {
      mulaiAt: new Date(sekarang - 5 * 60_000),
      selesaiAt: new Date(sekarang + 30 * 60_000),
    });
    await updateDoc(doc(db, "sesi", SESI_PENDING_ID), {
      mulaiAt: new Date(sekarang - 60 * 60_000),
      selesaiAt: new Date(sekarang - 30 * 60_000),
    });
  });

  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertSucceeds(bukaSesiUji(db, SESI_PENDING_ID, ASPRAK_UID));
});

test("Asprak dapat menutup sesi dan tidak dapat membukanya kembali", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertSucceeds(bukaSesiUji(db, SESI_PENDING_ID, ASPRAK_UID));

  await assertSucceeds(tutupSesiUji(db, SESI_PENDING_ID, ASPRAK_UID));

  await assertFails(
    updateDoc(doc(db, "sesi", SESI_PENDING_ID), {
      status: "dibuka",
      closedAt: null,
    }),
  );
});

test("Asprak yang tidak ditugaskan tidak dapat membuka sesi kelas lain", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertFails(
    updateDoc(doc(db, "sesi", SESI_OTHER_ID), {
      status: "ditutup",
      closedAt: serverTimestamp(),
    }),
  );
});

test("Aslab dapat menonaktifkan sesi yang belum dibuka", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(
    updateDoc(doc(db, "sesi", SESI_PENDING_ID), {
      aktif: false,
    }),
  );
});

test("klien tidak dapat menghapus sesi", async () => {
  const aslabDb = testEnv.authenticatedContext(ASLAB_UID).firestore();
  const asprakDb = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertFails(deleteDoc(doc(aslabDb, "sesi", SESI_PENDING_ID)));

  await assertFails(deleteDoc(doc(asprakDb, "sesi", SESI_PENDING_ID)));
});

test("praktikan hanya dapat membaca tagihannya sendiri", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertSucceeds(getDoc(doc(db, "tagihan", TAGIHAN_ID)));

  await assertFails(getDoc(doc(db, "tagihan", TAGIHAN_OTHER_ID)));
});

test("Aslab hanya dapat membaca tagihan praktikum miliknya", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(getDoc(doc(db, "tagihan", TAGIHAN_ID)));

  await assertFails(getDoc(doc(db, "tagihan", TAGIHAN_OTHER_ID)));
});

test("praktikan hanya dapat membaca pembayaran miliknya", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertSucceeds(getDoc(doc(db, "pembayaran", PAYMENT_ID)));

  await assertFails(getDoc(doc(db, "pembayaran", "pembayaran-lain")));
});

test("Aslab dapat membaca pembayaran dari praktikum miliknya", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(getDoc(doc(db, "pembayaran", PAYMENT_ID)));
});

test("klien tidak dapat menulis tagihan atau pembayaran", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertFails(
    setDoc(doc(db, "tagihan", "tagihan-palsu"), {
      userId: PRAKTIKAN_UID,
      praktikumId: PRAKTIKUM_ID,
    }),
  );

  await assertFails(
    updateDoc(doc(db, "pembayaran", PAYMENT_ID), {
      status: "success",
    }),
  );
});

test("praktikan dapat membaca laboratorium aktif", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertSucceeds(getDoc(doc(db, "laboratorium", LAB_ID)));
});

test("klien tidak dapat membuat laboratorium", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertFails(
    setDoc(doc(db, "laboratorium", "lab-baru"), dataLaboratorium()),
  );
});

test("Aslab dapat memperbarui laboratorium yang ada", async () => {
  const db = testEnv.authenticatedContext(ASLAB_UID).firestore();

  await assertSucceeds(
    updateDoc(doc(db, "laboratorium", LAB_ID), {
      deskripsi: "Laboratorium diperbarui",
      updatedAt: serverTimestamp(),
    }),
  );
});

test("pengguna dapat membaca notifikasinya sendiri", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertSucceeds(
    getDoc(doc(db, "users", PRAKTIKAN_UID, "notifikasi", "notif-1")),
  );
});

test("pengguna tidak dapat membaca notifikasi akun lain", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_OTHER_UID).firestore();

  await assertFails(
    getDoc(doc(db, "users", PRAKTIKAN_UID, "notifikasi", "notif-1")),
  );
});

test("pengguna dapat mendaftarkan token perangkat miliknya", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertSucceeds(
    setDoc(doc(db, "users", PRAKTIKAN_UID, "perangkat", TOKEN_FCM), {
      tokenFcm: TOKEN_FCM,
      platform: "android",
      updatedAt: serverTimestamp(),
    }),
  );
});

test("pengguna tidak dapat mendaftarkan token ke akun orang lain", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertFails(
    setDoc(doc(db, "users", PRAKTIKAN_OTHER_UID, "perangkat", TOKEN_FCM), {
      tokenFcm: TOKEN_FCM,
      platform: "android",
      updatedAt: serverTimestamp(),
    }),
  );
});

test("pengguna dapat menandai notifikasinya sebagai dibaca", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertSucceeds(
    updateDoc(doc(db, "users", PRAKTIKAN_UID, "notifikasi", "notif-1"), {
      dibaca: true,
    }),
  );
});

test("akses tanpa login ditolak", async () => {
  const db = testEnv.unauthenticatedContext().firestore();

  await assertFails(getDoc(doc(db, "sesi", SESI_OPEN_ID)));

  await assertFails(getDoc(doc(db, "tagihan", TAGIHAN_ID)));
});

test("perhitungan jarak memakai cosLat untuk selisih bujur", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await setDoc(doc(db, "laboratorium", "lab-coslat"), {
      nama: "Lab Pengujian cosLat",
      deskripsi: "Menguji koreksi jarak bujur",
      lat: 60,
      lng: 10,
      cosLat: 0.5,
      radiusMeter: 100,
      aktif: true,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    await updateDoc(doc(db, "kelas", KELAS_ID), {
      labId: "lab-coslat",
    });
  });

  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertSucceeds(
    setDoc(
      referensiPresensi(db, SESI_OPEN_ID),
      dataPresensi({
        labId: "lab-coslat",
        lat: 60,
        lng: 10.0012,
      }),
    ),
  );
});

test("pengguna tidak dapat membuat dokumen notifikasi sendiri", async () => {
  const db = testEnv.authenticatedContext(PRAKTIKAN_UID).firestore();

  await assertFails(
    setDoc(doc(db, "users", PRAKTIKAN_UID, "notifikasi", "notif-baru"), {
      tipe: "sesi_dibuka",
      judul: "Notifikasi palsu",
      isi: "Dibuat oleh client.",
      dibaca: false,
      createdAt: serverTimestamp(),
    }),
  );
});

test("role asisten lama tetap dapat mengakses kelas sebagai Asprak", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), "kelas", KELAS_ID), {
      asistenUids: [ASPRAK_UID, ASPRAK_LEGACY_UID],
    });
  });

  const db = testEnv.authenticatedContext(ASPRAK_LEGACY_UID).firestore();

  await assertSucceeds(getDoc(doc(db, "kelas", KELAS_ID)));

  await assertSucceeds(bukaSesiUji(db, SESI_PENDING_ID, ASPRAK_LEGACY_UID));
});

test("Asprak tidak dapat mengubah status aktif jadwal", async () => {
  const db = testEnv.authenticatedContext(ASPRAK_UID).firestore();

  await assertFails(updateDoc(doc(db, "jadwal", JADWAL_ID), { aktif: false }));
});
