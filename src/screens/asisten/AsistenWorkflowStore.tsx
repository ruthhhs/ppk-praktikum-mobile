import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Timestamp,
  query,
  where,
} from "@react-native-firebase/firestore";
import type {
  JadwalDoc,
  KelasDoc,
  PengajuanIzinDoc,
  PesertaDoc,
  PraktikumDoc,
  SesiDoc,
} from "../../data/firestoreType";
import type { SesiStatus } from "../../data/types";
import { useAuth } from "../../hooks/useAuth";
import { kirimNotifikasi } from "../../services/backend";
import {
  addDocument,
  firestoreRefs,
  listenCollection,
  listenDocument,
  readCollection,
  readDocument,
  serverTimestamp,
  updateDocument
} from "../../services/firebase/firestore";
import {
  SesiDiLuarJadwalError,
  SesiLainSedangDibukaError,
  SesiTidakDapatDitutupError,
  bukaSesiDenganKode,
  validasiDanSinkronkanWaktuSesiDiServer,
  tutupSesi,
} from "../../services/firebase/sesiJadwal";
import { rentangJadwalJakarta } from "../../services/validasi/sesi";

export type SesiAsisten = {
  id: string;
  praktikum: string;
  pertemuanKe: number;
  kelas: string;
  lab: string;
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  status: SesiStatus;
  catatan?: string;
  kodePresensi?: string;
  hadir: number;
  total: number;
  kelasId?: string;
  jadwalId?: string;
  praktikumId?: string;
};

export type DraftSesi = Omit<SesiAsisten, "id" | "status" | "hadir" | "total">;
export type StatusIzin = "menunggu" | "diterima" | "ditolak";

export type PengajuanIzin = {
  id: string;
  sesiId: string;
  praktikanId: string;
  nama: string;
  nim: string;
  alasan: string;
  kategoriAI?: string;
  statusKlasifikasi: "berhasil" | "gagal";
  status: StatusIzin;
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
};

type Result = { success: boolean; message: string };

function getFirestoreErrorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code)
    : "unknown";
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  const code = getFirestoreErrorCode(error);
  return code === "unknown" ? "Terjadi kesalahan yang tidak diketahui." : code;
}

type RawSesiItem = SesiDoc & {
  id: string;
  aktif?: boolean; // false = sesi diarsipkan (pengganti hapus, Rules melarang delete)
  praktikum?: string;
  namaPraktikum?: string;
  pertemuanKe?: number;
  kelas?: string;
  lab?: string;
  lokasi?: string;
  tanggal?: string;
  jamMulai?: string;
  jamSelesai?: string;
  praktikumId?: string;
};

export type JadwalSiap = {
  id: string;
  kelasId: string;
  kelas: string;
  praktikum: string;
  pertemuanKe: number;
  lab: string;
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
};

type AsistenWorkflowStoreValue = {
  sesi: SesiAsisten[];
  pengajuan: PengajuanIzin[];
  loading: boolean;
  error: string;
  simpanSesi: (draft: DraftSesi, id?: string) => Promise<Result>;
  hapusSesi: (id: string) => Promise<Result>;
  buka: (id: string, kode: string, catatan?: string) => Promise<Result>;
  tutup: (id: string) => Promise<Result>;
  putuskanIzin: (
    id: string,
    keputusan: "diterima" | "ditolak",
  ) => Promise<Result>;
  jadwalSiap: JadwalSiap[];
  bukaSesiDariJadwal: (
    jadwalId: string,
    kode: string,
    catatan?: string,
  ) => Promise<Result>;
};

const StoreContext = createContext<AsistenWorkflowStoreValue | null>(null);

// Cache user profile for fast lookup in pengajuan
const userCache = new Map<string, { nama: string; nim: string }>();

export function AsistenWorkflowStoreProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user, profile, role } = useAuth();
  const currentUser = profile ? { id: profile.uid, role: profile.role } : null;

  const [rawSesi, setRawSesi] = useState<RawSesiItem[]>([]);
  const [jadwalList, setJadwalList] = useState<(JadwalDoc & { id: string })[]>(
    [],
  );
  const [kelasList, setKelasList] = useState<(KelasDoc & { id: string })[]>([]);
  const praktikumList = useMemo<(PraktikumDoc & { id: string })[]>(() => [], []);

  const [presensiUidMap, setPresensiUidMap] = useState<
    Record<string, string[]>
  >({});
  const [izinDiterimaUidMap, setIzinDiterimaUidMap] = useState<
    Record<string, string[]>
  >({});
  const [kodePresensiMap, setKodePresensiMap] = useState<
    Record<string, string>
  >({});
  const [pengajuanMap, setPengajuanMap] = useState<
    Record<string, PengajuanIzin[]>
  >({});
  const [pesertaCountMap, setPesertaCountMap] = useState<
    Record<string, number>
  >({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const pembukaanSesiBerlangsungRef = useRef(false);

  // ---------------------------------------------------------------------
  // Turunan "milik saya".
  // Rules mengizinkan Asprak membaca praktikum/kelas/jadwal/sesi,
  // tetapi subkoleksi (peserta, presensi, pengajuanIzin, kodePresensi)
  // hanya untuk Asisten pemilik kelas. Karena itu semua listener
  // subkoleksi dan daftar sesi di UI dibatasi ke kelas milik Asisten ini.
  // Dependensi efek memakai key string agar listener tidak dibongkar
  // setiap kali satu dokumen sesi berubah.
  // ---------------------------------------------------------------------
  const uid = profile?.uid;

  const kelasSaya = useMemo(
    () =>
      uid
        ? kelasList.filter(
            (k) => Array.isArray(k.asistenUids) && k.asistenUids.includes(uid),
          )
        : [],
    [kelasList, uid],
  );

  const kelasSayaIdKey = useMemo(
    () =>
      kelasSaya
        .map((k) => k.id)
        .sort()
        .join(","),
    [kelasSaya],
  );

  const sesiSaya = useMemo(() => {
    const ids = new Set(kelasSaya.map((k) => k.id));
    // aktif === false berarti sesi sudah diarsipkan (dihapus dari tampilan)
    return rawSesi.filter((s) => ids.has(s.kelasId) && s.aktif !== false);
  }, [rawSesi, kelasSaya]);

  const sesiSayaIdKey = useMemo(
    () =>
      sesiSaya
        .map((s) => s.id)
        .sort()
        .join(","),
    [sesiSaya],
  );

  const sesiDibukaKey = useMemo(
    () =>
      sesiSaya
        .filter((s) => s.status === "dibuka")
        .map((s) => s.id)
        .sort()
        .join(","),
    [sesiSaya],
  );

  // Asprak query kelas yang ditugaskan saja. Firestore Rules tidak
  // menyaring hasil query; query global ditolak walau hasil difilter lokal.
  useEffect(() => {
    if (role !== "asprak" || !user || !uid) {
      return undefined;
    }

    setLoading(true);
    setError("");

    const unsubscribers: (() => void)[] = [];

    const onError = (err: unknown) => {
      setError(
        `Gagal memuat data dari Firestore (${getFirestoreErrorCode(err)})`,
      );
      setLoading(false);
    };

    unsubscribers.push(
      listenCollection(
        query(
          firestoreRefs.kelas(),
          where("asistenUids", "array-contains", uid),
        ),
        (items) => {
          setKelasList(items);
          setLoading(false);
        },
        onError,
      ),
    );

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [role, user, uid]);

  // Jadwal dan sesi juga dibatasi per kelas yang ditugaskan kepada Asprak.
  useEffect(() => {
    if (!kelasSayaIdKey) {
      return undefined;
    }

    const onError = (reason: unknown) => {
      setError(`Gagal memuat data dari Firestore (${getFirestoreErrorCode(reason)})`);
      setLoading(false);
    };
    const unsubs: (() => void)[] = [];
    for (const kelasId of kelasSayaIdKey.split(",")) {
      unsubs.push(
        listenCollection(
          query(firestoreRefs.jadwal(), where("kelasId", "==", kelasId)),
          (items) => setJadwalList((current) => [
            ...current.filter((item) => item.kelasId !== kelasId),
            ...items,
          ]),
          onError,
        ),
        listenCollection(
          query(firestoreRefs.sesi(), where("kelasId", "==", kelasId)),
          (items) => setRawSesi((current) => [
            ...current.filter((item) => item.kelasId !== kelasId),
            ...(items as RawSesiItem[]),
          ]),
          onError,
        ),
      );
    }
    return () => unsubs.forEach((unsubscribe) => unsubscribe());
  }, [kelasSayaIdKey]);

  // 2. Listen to class participant counts (hanya kelas milik saya)
  useEffect(() => {
    if (!kelasSayaIdKey) {
      setPesertaCountMap({});
      return undefined;
    }

    const unsubs = kelasSayaIdKey.split(",").map((kelasId) =>
      listenCollection(
        firestoreRefs.peserta(kelasId),
        (participants: (PesertaDoc & { id: string })[]) => {
          const activeCount = participants.filter(
            (p) => p.aktif !== false,
          ).length;
          setPesertaCountMap((prev) => ({
            ...prev,
            [kelasId]: activeCount,
          }));
        },
        (e) =>
          console.warn("listener peserta", kelasId, getFirestoreErrorCode(e)),
      ),
    );

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [kelasSayaIdKey]);

  // 3a. Subcollections presensi & pengajuanIzin (hanya sesi dari kelas milik saya)
  useEffect(() => {
    if (!sesiSayaIdKey) {
      setPresensiUidMap({});
      setIzinDiterimaUidMap({});
      setPengajuanMap({});
      return undefined;
    }

    const unsubs: (() => void)[] = [];

    for (const sesiId of sesiSayaIdKey.split(",")) {
      // Subcollection: presensi
      unsubs.push(
        listenCollection(
          firestoreRefs.presensi(sesiId),
          (attendees) => {
            setPresensiUidMap((prev) => ({
              ...prev,
              [sesiId]: attendees.map((item) => item.userId || item.id),
            }));
          },
          (e) =>
            console.warn("listener presensi", sesiId, getFirestoreErrorCode(e)),
        ),
      );

      // Subcollection: pengajuanIzin
      unsubs.push(
        listenCollection(
          firestoreRefs.pengajuanIzin(sesiId),
          async (reqs) => {
            setIzinDiterimaUidMap((previous) => ({
              ...previous,
              [sesiId]: reqs
                .filter((request) => request.status === "diterima")
                .map((request) => request.userId || request.id),
            }));

            // Enrich with user profile if missing
            const enriched: PengajuanIzin[] = [];
            for (const doc of reqs) {
              const rawData = doc as unknown as PengajuanIzinDoc & {
                nama?: string;
                nim?: string;
                praktikanId?: string;
              };
              const praktikanId =
                rawData.userId || rawData.praktikanId || doc.id;
              let nama = rawData.nama;
              let nim = rawData.nim;

              if (!nama || !nim) {
                const cached = userCache.get(praktikanId);
                if (cached) {
                  nama = nama || cached.nama;
                  nim = nim || cached.nim;
                } else {
                  try {
                    const uDoc = await readDocument(
                      firestoreRefs.user(praktikanId),
                    );
                    if (uDoc) {
                      userCache.set(praktikanId, {
                        nama: uDoc.nama,
                        nim: uDoc.nim ?? "",
                      });
                      nama = nama || uDoc.nama;
                      nim = nim || uDoc.nim;
                    }
                  } catch {
                    // ignore
                  }
                }
              }

              let createdAtStr = new Date().toISOString();
              if (rawData.createdAt) {
                try {
                  const ts = rawData.createdAt as any;
                  createdAtStr =
                    typeof ts.toDate === "function"
                      ? ts.toDate().toISOString()
                      : new Date(ts).toISOString();
                } catch {
                  createdAtStr = new Date().toISOString();
                }
              }

              let reviewedAtStr: string | undefined;
              if (rawData.reviewedAt) {
                try {
                  const ts = rawData.reviewedAt as any;
                  reviewedAtStr =
                    typeof ts.toDate === "function"
                      ? ts.toDate().toISOString()
                      : new Date(ts).toISOString();
                } catch {
                  reviewedAtStr = undefined;
                }
              }

              enriched.push({
                id: `${sesiId}_${praktikanId}`,
                sesiId,
                praktikanId,
                nama: nama || "Praktikan",
                nim: nim || "NIM tidak tersedia",
                alasan: rawData.alasan || "",
                kategoriAI: rawData.kategoriAI,
                statusKlasifikasi: rawData.statusKlasifikasi || "gagal",
                status: rawData.status || "menunggu",
                createdAt: createdAtStr,
                reviewedBy: rawData.reviewedBy,
                reviewedAt: reviewedAtStr,
              });
            }

            setPengajuanMap((prev) => ({
              ...prev,
              [sesiId]: enriched,
            }));
          },
          (e) =>
            console.warn("listener izin", sesiId, getFirestoreErrorCode(e)),
        ),
      );
    }

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [sesiSayaIdKey]);

  // 3b. kodePresensi hanya untuk sesi milik saya yang sedang dibuka.
  // Dipisah agar membuka/menutup satu sesi tidak membongkar listener presensi & izin.
  useEffect(() => {
    if (!sesiDibukaKey) return undefined;

    const unsubs = sesiDibukaKey.split(",").map((sesiId) =>
      listenDocument(
        firestoreRefs.kodePresensi(sesiId),
        (kodeDoc: any) => {
          if (kodeDoc?.kode) {
            setKodePresensiMap((prev) => ({
              ...prev,
              [sesiId]: kodeDoc.kode,
            }));
          }
        },
        (e) => console.warn("listener kode", sesiId, getFirestoreErrorCode(e)),
      ),
    );

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [sesiDibukaKey]);

  // 4. Construct SesiAsisten list (hanya sesi kelas milik saya)
  const sesi = useMemo<SesiAsisten[]>(() => {
    return sesiSaya.map((item) => {
      const jadwal = jadwalList.find((j) => j.id === item.jadwalId);
      const kelasId = item.kelasId || jadwal?.kelasId || "";
      const kelas = kelasList.find((k) => k.id === kelasId);
      const praktikumId = item.praktikumId || kelas?.praktikumId || "";
      const praktikum = praktikumList.find((p) => p.id === praktikumId);

      const resolvedPraktikum =
        item.praktikum || item.namaPraktikum || praktikum?.nama || "Praktikum";
      const resolvedPertemuanKe =
        typeof item.pertemuanKe === "number"
          ? item.pertemuanKe
          : typeof jadwal?.pertemuanKe === "number"
            ? jadwal.pertemuanKe
            : 1;
      const resolvedKelas = item.kelas || kelas?.nama || "A";
      const resolvedLab =
        item.lab || item.lokasi || jadwal?.lokasi || "Lab Komputer";
      const resolvedTanggal = item.tanggal || jadwal?.tanggal || "";
      const resolvedJamMulai = item.jamMulai || jadwal?.jamMulai || "";
      const resolvedJamSelesai = item.jamSelesai || jadwal?.jamSelesai || "";

      const uidHadir = new Set([
        ...(presensiUidMap[item.id] ?? []),
        ...(izinDiterimaUidMap[item.id] ?? []),
      ]);
      const hadir = uidHadir.size;
      const total = pesertaCountMap[kelasId] ?? 30;
      const kodePresensi = kodePresensiMap[item.id];

      return {
        id: item.id,
        praktikum: resolvedPraktikum,
        pertemuanKe: resolvedPertemuanKe,
        kelas: resolvedKelas,
        lab: resolvedLab,
        tanggal: resolvedTanggal,
        jamMulai: resolvedJamMulai,
        jamSelesai: resolvedJamSelesai,
        status: item.status || "belum_dibuka",
        catatan: item.catatan || "",
        kodePresensi,
        hadir,
        total: Math.max(total, hadir),
        kelasId,
        jadwalId: item.jadwalId,
        praktikumId,
      };
    });
  }, [
    sesiSaya,
    jadwalList,
    kelasList,
    praktikumList,
    presensiUidMap,
    izinDiterimaUidMap,
    pesertaCountMap,
    kodePresensiMap,
  ]);

  // Jadwal aktif milik kelas saya yang belum dipakai sesi dibuka/ditutup/terlewat.
  const jadwalSiap = useMemo<JadwalSiap[]>(() => {
    const dipakai = new Set(
      sesiSaya
        .filter(
          (s) =>
            s.jadwalId &&
            (s.status !== "belum_dibuka" || s.terlewat === true),
        )
        .map((s) => s.jadwalId),
    );
    return jadwalList
      .filter((j) => j.aktif && !dipakai.has(j.id))
      .flatMap((j) => {
        const kelas = kelasSaya.find((k) => k.id === j.kelasId);
        if (!kelas) return [];
        const praktikum = praktikumList.find((p) => p.id === kelas.praktikumId);
        return [
          {
            id: j.id,
            kelasId: kelas.id,
            kelas: kelas.nama,
            praktikum: praktikum?.nama ?? "Praktikum",
            pertemuanKe: j.pertemuanKe,
            lab: j.lokasi,
            tanggal: j.tanggal,
            jamMulai: j.jamMulai,
            jamSelesai: j.jamSelesai,
          },
        ];
      })
      .sort(
        (a, b) =>
          a.tanggal.localeCompare(b.tanggal) ||
          a.jamMulai.localeCompare(b.jamMulai),
      );
  }, [jadwalList, kelasSaya, praktikumList, sesiSaya]);

  // 5. Construct Pengajuan list across my sessions
  const pengajuan = useMemo<PengajuanIzin[]>(() => {
    const all = Object.values(pengajuanMap).flat();
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [pengajuanMap]);

  function requireAsprak(): Result | null {
    return currentUser?.role === "asprak" || currentUser?.role === "asisten"
      ? null
      : {
          success: false,
          message: "Aksi ini hanya tersedia untuk Asprak.",
        };
  }

  function periksaSesiLainDibuka(sesiId: string): Result | null {
    if (pembukaanSesiBerlangsungRef.current) {
        return {
          success: false,
          message: "Pembukaan sesi lain sedang diproses. Tunggu hingga selesai.",
        };
    }

    const sesiDibuka = sesi.find(
        (item) => item.id !== sesiId && item.status === "dibuka",
    );

    return sesiDibuka
        ? {
            success: false,
            message: "Tutup sesi yang sedang dibuka sebelum membuka sesi lain.",
          }
        : null;
  }

  async function simpanSesi(draft: DraftSesi, id?: string): Promise<Result> {
    const authError = requireAsprak();
    if (authError) return authError;

    if (!draft.praktikum.trim() || !draft.kelas.trim() || !draft.lab.trim()) {
      return {
        success: false,
        message: "Praktikum, kelas, dan lokasi wajib diisi.",
      };
    }
    if (!Number.isInteger(draft.pertemuanKe) || draft.pertemuanKe < 1) {
      return {
        success: false,
        message: "Pertemuan harus berupa angka mulai dari 1.",
      };
    }

    // Kelas dicari hanya dari kelas yang dikelola Asisten ini (Rules: assistantOwnsClass)
    const matchingKelas = kelasSaya.find(
      (k) => k.nama.trim().toLowerCase() === draft.kelas.trim().toLowerCase(),
    );
    if (!matchingKelas) {
      return {
        success: false,
        message: "Kelas tidak ditemukan di kelas yang Anda kelola.",
      };
    }

    const matchingPraktikum = praktikumList.find(
      (p) =>
        p.nama.trim().toLowerCase() === draft.praktikum.trim().toLowerCase(),
    );
    const matchingJadwal = jadwalList.find(
      (j) =>
        j.kelasId === matchingKelas.id &&
        j.pertemuanKe === draft.pertemuanKe &&
        j.aktif,
    );
    if (!matchingJadwal) {
      return {
        success: false,
        message: "Tidak ada jadwal aktif untuk pertemuan ini.",
      };
    }

    if (
      matchingJadwal.tanggal !== draft.tanggal.trim() ||
      matchingJadwal.jamMulai !== draft.jamMulai.trim() ||
      matchingJadwal.jamSelesai !== draft.jamSelesai.trim()
    ) {
      return {
        success: false,
        message: "Tanggal dan jam sesi harus sama dengan jadwal aktif.",
      };
    }

    const rentangJadwal = rentangJadwalJakarta(matchingJadwal);
    if (!rentangJadwal) {
      return {
        success: false,
        message: "Tanggal atau rentang jam jadwal tidak valid.",
      };
    }

    const payload = {
      jadwalId: matchingJadwal.id,
      kelasId: matchingKelas.id,
      praktikumId: matchingPraktikum?.id || draft.praktikumId || "",
      praktikum: draft.praktikum.trim(),
      pertemuanKe: draft.pertemuanKe,
      kelas: draft.kelas.trim(),
      lab: draft.lab.trim(),
      tanggal: draft.tanggal.trim(),
      jamMulai: draft.jamMulai.trim(),
      jamSelesai: draft.jamSelesai.trim(),
      catatan: draft.catatan?.trim() || "",
      mulaiAt: Timestamp.fromDate(rentangJadwal.mulai),
      selesaiAt: Timestamp.fromDate(rentangJadwal.selesai),
    };

    try {
      if (id) {
        await updateDocument(firestoreRefs.sesiDoc(id), payload);
        return { success: true, message: "Sesi berhasil diperbarui." };
      } else {
        await addDocument(firestoreRefs.sesi(), {
          ...payload,
          status: "belum_dibuka",
          openedAt: null,
          closedAt: null,
        });
        return { success: true, message: "Sesi berhasil ditambahkan." };
      }
    } catch (error) {
      return {
        success: false,
        message: `Gagal menyimpan sesi (${getFirestoreErrorCode(error)}).`,
      };
    }
  }

  // "Hapus" = arsipkan (aktif:false). Rules melarang delete pada sesi dan kodePresensi.
  async function hapusSesi(id: string): Promise<Result> {
    const authError = requireAsprak();
    if (authError) return authError;

    const item = sesi.find((entry) => entry.id === id);
    if (!item) return { success: false, message: "Sesi tidak ditemukan." };

    if (item.status !== "belum_dibuka") {
      return {
        success: false,
        message: "Hanya sesi berstatus belum dibuka yang dapat dihapus.",
      };
    }

    try {
      // Check attendance history
      const attendees = await readCollection(firestoreRefs.presensi(id));
      if (attendees.length > 0) {
        return {
          success: false,
          message: "Sesi memiliki riwayat presensi; sesi tidak dapat dihapus.",
        };
      }

      // Check permission request history
      const requests = await readCollection(firestoreRefs.pengajuanIzin(id));
      if (requests.length > 0) {
        return {
          success: false,
          message: "Sesi memiliki pengajuan izin; sesi tidak dapat dihapus.",
        };
      }

      // Hanya field `aktif` yang boleh berubah (validSessionArchive di Rules)
      await updateDocument(firestoreRefs.sesiDoc(id), { aktif: false } as any);

      return { success: true, message: "Sesi berhasil dihapus." };
    } catch (error) {
      return {
        success: false,
        message: `Gagal menghapus sesi (${getFirestoreErrorCode(error)}).`,
      };
    }
  }

  async function sinkronkanWaktuSesiJikaPerlu(
    sesiId: string,
    sesiSaatIni?: Pick<RawSesiItem, "mulaiAt" | "selesaiAt">,
    rentangJadwal?: { mulai: Date; selesai: Date },
    wajibValidasiServer = false,
  ): Promise<boolean> {
    const mulaiSesi = sesiSaatIni?.mulaiAt?.toDate?.();
    const selesaiSesi = sesiSaatIni?.selesaiAt?.toDate?.();
    const punyaWaktuSesi = Boolean(
      mulaiSesi &&
      selesaiSesi &&
      selesaiSesi.getTime() > mulaiSesi.getTime(),
    );
    const waktuCocokDenganJadwal =
      punyaWaktuSesi &&
      (!rentangJadwal ||
        (mulaiSesi!.getTime() === rentangJadwal.mulai.getTime() &&
          selesaiSesi!.getTime() === rentangJadwal.selesai.getTime()));

    if (waktuCocokDenganJadwal) {
      return true;
    }

    try {
      await validasiDanSinkronkanWaktuSesiDiServer(sesiId);
      return true;
    } catch (syncError) {
      if (wajibValidasiServer) {
        throw syncError;
      }

      if (syncError instanceof SesiDiLuarJadwalError) {
        throw syncError;
      }

      if (punyaWaktuSesi) {
        console.warn(
          "[PERINGATAN SINKRONISASI SESI] Lanjut dengan waktu sesi tersimpan:",
          syncError,
        );
        return false;
      }

      throw new SesiDiLuarJadwalError(
        "Waktu sesi belum tersinkron dengan server. Minta Aslab memperbarui jadwal sesi ini.",
        "WAKTU_SESI_TIDAK_VALID",
      );
    }
  }

  async function buka(
    id: string,
    kode: string,
    catatan?: string,
  ): Promise<Result> {
    const authError = requireAsprak();
    if (authError) return authError;

    if (!currentUser?.id) {
      return { success: false, message: "Identitas Asprak tidak ditemukan." };
    }

    if (!/^\d{4}$/.test(kode)) {
      return { success: false, message: "Kode presensi harus tepat 4 digit." };
    }

    const item = sesi.find((entry) => entry.id === id);
    if (!item || item.status !== "belum_dibuka") {
      return {
        success: false,
        message: "Hanya sesi yang belum dibuka yang dapat dimulai.",
      };
    }

    const sesiLainDibuka = periksaSesiLainDibuka(id);
    if (sesiLainDibuka) return sesiLainDibuka;

    const rawSesiItem = sesiSaya.find((entry) => entry.id === id);
    const jadwalTerkait = item.jadwalId
      ? jadwalList.find((j) => j.id === item.jadwalId)
      : undefined;
    const rentangJadwal = jadwalTerkait
      ? rentangJadwalJakarta(jadwalTerkait) ?? undefined
      : undefined;

    pembukaanSesiBerlangsungRef.current = true;
    try {
      const gunakanValidasiWaktuFirestore = await sinkronkanWaktuSesiJikaPerlu(
        id,
        rawSesiItem,
        rentangJadwal,
        Boolean(item.jadwalId),
      );
      await bukaSesiDenganKode({
        sesiId: id,
        asprakUid: currentUser.id,
        kode: kode.trim(),
        catatan: catatan?.trim() || item.catatan || "",
        gunakanValidasiWaktuFirestore,
      });

      // Perubahan sesi di Firestore adalah transaksi utama.
      // Kegagalan notifikasi tidak boleh membuat operasi sesi dianggap gagal.
      try {
        await kirimNotifikasi("sesi_dibuka", id);
      } catch (notificationError) {
        console.warn(
          "Sesi berhasil dibuka, tetapi notifikasi gagal dikirim:",
          notificationError,
        );
      }
      setKodePresensiMap((prev) => ({ ...prev, [id]: kode.trim() }));

      return { success: true, message: "Sesi berhasil dibuka." };
    } catch (error) {
      console.error("[ERROR BUKA SESI]", error);
      return {
        success: false,
        message:
          error instanceof SesiLainSedangDibukaError
            ? error.message
            : error instanceof SesiDiLuarJadwalError
              ? error.message
              : `Sesi gagal dibuka: ${getErrorMessage(error)}`,
      };
    } finally {
      pembukaanSesiBerlangsungRef.current = false;
    }
  }

  async function tutup(id: string): Promise<Result> {
    const authError = requireAsprak();
    if (authError) return authError;

    if (!currentUser?.id) {
      return { success: false, message: "Identitas Asprak tidak ditemukan." };
    }

    const item = sesi.find((entry) => entry.id === id);
    if (!item || item.status !== "dibuka") {
      return {
        success: false,
        message: "Hanya sesi yang dibuka yang dapat ditutup.",
      };
    }

    try {
      await tutupSesi({ sesiId: id, asprakUid: currentUser.id });

      // Kirim pemberitahuan setelah status sesi tersimpan di Firestore.
      await kirimNotifikasi("sesi_ditutup", id);

      return { success: true, message: "Sesi berhasil ditutup." };
    } catch (error) {
      return {
        success: false,
        message:
          error instanceof SesiTidakDapatDitutupError
            ? error.message
            : `Sesi gagal ditutup (${getFirestoreErrorCode(error)}).`,
      };
    }
  }

  async function bukaSesiDariJadwal(
    jadwalId: string,
    kode: string,
    catatan?: string,
  ): Promise<Result> {
    const authError = requireAsprak();
    if (authError) return authError;

    if (!currentUser?.id) {
      return { success: false, message: "Identitas Asprak tidak ditemukan." };
    }

    if (!/^\d{4}$/.test(kode)) {
      return { success: false, message: "Kode presensi harus tepat 4 digit." };
    }

    const jadwal = jadwalList.find((j) => j.id === jadwalId);
    if (!jadwal || !jadwal.aktif) {
      return {
        success: false,
        message: "Jadwal tidak aktif atau tidak ditemukan.",
      };
    }
    const kelas = kelasSaya.find((k) => k.id === jadwal.kelasId);
    if (!kelas) {
      return {
        success: false,
        message: "Kelas tidak ditemukan di kelas yang Anda kelola.",
      };
    }
    const praktikum = praktikumList.find((p) => p.id === kelas.praktikumId);

    const sesiAda = sesi.find((s) => s.jadwalId === jadwalId);
    const rawSesiAda = sesiSaya.find((s) => s.jadwalId === jadwalId);
    if (sesiAda && sesiAda.status !== "belum_dibuka") {
      return {
        success: false,
        message:
          "Jadwal ini sudah dipakai untuk sesi yang dibuka atau ditutup.",
      };
    }

    const sesiLainDibuka = periksaSesiLainDibuka(sesiAda?.id ?? "");
    if (sesiLainDibuka) return sesiLainDibuka;

    const rentangJadwal = rentangJadwalJakarta(jadwal);
    if (!rentangJadwal) {
      return {
        success: false,
        message: "Tanggal atau rentang jam jadwal tidak valid.",
      };
    }

    const catatanBersih = catatan?.trim() || "";
    const payload = {
      jadwalId,
      kelasId: kelas.id,
      praktikumId: kelas.praktikumId,
      praktikum: praktikum?.nama ?? "Praktikum",
      pertemuanKe: jadwal.pertemuanKe,
      kelas: kelas.nama,
      lab: jadwal.lokasi,
      tanggal: jadwal.tanggal,
      jamMulai: jadwal.jamMulai,
      jamSelesai: jadwal.jamSelesai,
      mulaiAt: Timestamp.fromDate(rentangJadwal.mulai),
      selesaiAt: Timestamp.fromDate(rentangJadwal.selesai),
      catatan: catatanBersih,
    };

    pembukaanSesiBerlangsungRef.current = true;
    try {
      // Sesi belum_dibuka yang sudah ada dipakai ulang (mis. percobaan
      // sebelumnya putus di tengah), supaya tidak muncul sesi ganda.
      let sesiId = sesiAda?.id;
      if (!sesiId) {
        try {
          sesiId = await addDocument(firestoreRefs.sesi(), {
            ...payload,
            status: "belum_dibuka",
            openedAt: null,
            closedAt: null,
          });
        } catch (createError) {
          if (getFirestoreErrorCode(createError).includes("permission-denied")) {
            throw new SesiDiLuarJadwalError(
              "Dokumen sesi belum tersedia untuk jadwal ini. Minta Aslab membuat ulang atau sinkronkan jadwal.",
              "WAKTU_SESI_TIDAK_VALID",
            );
          }
          throw createError;
        }
      }

      const waktuSesiDibuat = !sesiAda
        ? { mulaiAt: payload.mulaiAt, selesaiAt: payload.selesaiAt }
        : undefined;
      const gunakanValidasiWaktuFirestore = await sinkronkanWaktuSesiJikaPerlu(
        sesiId,
        rawSesiAda ?? waktuSesiDibuat,
        rentangJadwal,
        true,
      );
      await bukaSesiDenganKode({
        sesiId,
        asprakUid: currentUser.id,
        kode: kode.trim(),
        catatan: catatanBersih,
        gunakanValidasiWaktuFirestore,
      });
      // Kegagalan notifikasi tidak membatalkan sesi yang sudah tersimpan.
      try {
        await kirimNotifikasi("sesi_dibuka", sesiId);
      } catch (notificationError) {
        console.warn(
          "Sesi berhasil dibuka, tetapi notifikasi gagal dikirim:",
          notificationError,
        );
      }
      setKodePresensiMap((prev) => ({ ...prev, [sesiId]: kode.trim() }));

      return { success: true, message: "Sesi berhasil dibuka." };
    } catch (error) {
      console.error("[ERROR BUKA SESI DARI JADWAL]", error);
      return {
        success: false,
        message:
          error instanceof SesiLainSedangDibukaError
            ? error.message
            : error instanceof SesiDiLuarJadwalError
              ? error.message
              : `Sesi gagal dibuka: ${getErrorMessage(error)}`,
      };
    } finally {
      pembukaanSesiBerlangsungRef.current = false;
    }
  }

  async function putuskanIzin(
    id: string,
    keputusan: "diterima" | "ditolak",
  ): Promise<Result> {
    if (
      !currentUser ||
      (currentUser.role !== "asprak" && currentUser.role !== "asisten")
    ) {
      return {
        success: false,
        message: "Aksi ini hanya tersedia untuk Asprak.",
      };
    }

    const item = pengajuan.find((entry) => entry.id === id);
    if (!item) return { success: false, message: "Pengajuan tidak ditemukan." };

    if (item.status !== "menunggu") {
      return { success: false, message: "Pengajuan sudah diputuskan." };
    }

    // Check if the student has already attended
    try {
      const attendance = await readDocument(
        firestoreRefs.presensiDoc(item.sesiId, item.praktikanId),
      );
      if (keputusan === "diterima" && attendance !== null) {
        return {
          success: false,
          message: "Izin tidak dapat diterima karena praktikan sudah presensi.",
        };
      }

      await updateDocument(
        firestoreRefs.pengajuanIzinDoc(item.sesiId, item.praktikanId),
        {
          status: keputusan,
          reviewedBy: currentUser.id,
          reviewedAt: serverTimestamp(),
        },
      );

      return {
        success: true,
        message:
          keputusan === "diterima"
            ? "Pengajuan izin diterima."
            : "Pengajuan izin ditolak.",
      };
    } catch (error) {
      return {
        success: false,
        message: `Keputusan izin gagal disimpan (${getFirestoreErrorCode(error)}).`,
      };
    }
  }

  return (
    <StoreContext.Provider
      value={{
        sesi,
        pengajuan,
        loading,
        error,
        simpanSesi,
        hapusSesi,
        buka,
        tutup,
        putuskanIzin,
        jadwalSiap,
        bukaSesiDariJadwal,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useAsistenWorkflowStore() {
  const store = useContext(StoreContext);
  if (!store) {
    throw new Error("Gunakan hook di dalam AsistenWorkflowStoreProvider.");
  }
  return store;
}
