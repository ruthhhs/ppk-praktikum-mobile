import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  PengajuanIzinDoc,
  PesertaDoc,
  PresensiDoc,
} from "../../data/firestoreType";
import {
  firestoreRefs,
  listenCollection,
} from "../../services/firebase/firestore";
import { useAsistenWorkflowStore } from "./AsistenWorkflowStore";

type WithId<T> = T & { id: string };
type PresensiRekap = PresensiDoc & {
  id: string;
  jarakMeter?: number;
  akurasi?: number;
};
type StatusKehadiran =
  | "hadir"
  | "terlambat"
  | "izin"
  | "sakit"
  | "izin_menunggu"
  | "belum";

const EMPTY_PRESENSI: PresensiRekap[] = [];
const EMPTY_PESERTA: WithId<PesertaDoc>[] = [];
const EMPTY_PENGAJUAN: WithId<PengajuanIzinDoc>[] = [];

export type BarisRekapAsprak = {
  id: string;
  nama: string;
  nim: string;
  waktu: string;
  jarakMeter: number | null;
  akurasi: number | null;
  status: StatusKehadiran;
  menitTerlambat: number | null;
  catatanIzin?: string;
};

export type StatusMuatRekap = "loading" | "error" | "ready";

type SnapshotRekap = {
  sesiId: string;
  presensi: PresensiRekap[];
  peserta: WithId<PesertaDoc>[];
  pengajuan: WithId<PengajuanIzinDoc>[];
  loaded: string[];
  error: string;
  offline: boolean;
};

function angkaAtauNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function formatWaktu(value: PresensiDoc["recordedAt"]): string {
  if (!value) return "—";
  try {
    const date =
      typeof value === "object" &&
      "toDate" in value &&
      typeof value.toDate === "function"
        ? value.toDate()
        : new Date(String(value));
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
      hour12: false,
    });
  } catch {
    return "—";
  }
}

function kategoriIzin(
  pengajuan?: WithId<PengajuanIzinDoc>,
): "izin_menunggu" | null {
  if (!pengajuan) return null;
  if (pengajuan.status === "menunggu") return "izin_menunggu";
  return null;
}

export function useRekapPresensiAsprak(sesiId?: string) {
  const { sesi, loading: loadingSesi, tutup } = useAsistenWorkflowStore();
  const [snapshot, setSnapshot] = useState<SnapshotRekap | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const session = useMemo(
    () => (sesiId ? sesi.find((item) => item.id === sesiId) : sesi[0]),
    [sesi, sesiId],
  );
  const sessionId = session?.id;
  const kelasId = session?.kelasId;

  useEffect(() => {
    if (!sessionId || !kelasId) return undefined;

    const selesai = new Set<string>();
    const ubahSnapshot = (
      perubahan: Partial<
        Pick<SnapshotRekap, "presensi" | "peserta" | "pengajuan" | "error" | "offline">
      >,
      selesaiMemuat?: string,
    ) => {
      if (selesaiMemuat) selesai.add(selesaiMemuat);
      setSnapshot((current) => {
        const base =
          current?.sesiId === sessionId
            ? current
            : {
                sesiId: sessionId,
                presensi: [],
                peserta: [],
                pengajuan: [],
                loaded: [],
                error: "",
                offline: false,
              };
        return {
          ...base,
          ...perubahan,
          loaded: [...selesai],
        };
      });
    };
    const onError = (listenerError: Error) => {
      const message = listenerError.message;
      ubahSnapshot({
        error: `Gagal memuat rekap (${message}).`,
        offline:
          message.toLowerCase().includes("unavailable") ||
          message.toLowerCase().includes("network"),
      });
    };

    const unsubscribers = [
      listenCollection(
        firestoreRefs.peserta(kelasId),
        (items) => {
          ubahSnapshot({ peserta: items, error: "", offline: false }, "peserta");
        },
        onError,
      ),
      listenCollection(
        firestoreRefs.presensi(sessionId),
        (items) => {
          ubahSnapshot(
            { presensi: items as PresensiRekap[], error: "", offline: false },
            "presensi",
          );
        },
        onError,
      ),
      listenCollection(
        firestoreRefs.pengajuanIzin(sessionId),
        (items) => {
          ubahSnapshot(
            { pengajuan: items, error: "", offline: false },
            "izin",
          );
        },
        onError,
      ),
    ];

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [sessionId, kelasId, retryKey]);

  const currentSnapshot =
    snapshot?.sesiId === sessionId ? snapshot : null;
  const presensi = currentSnapshot?.presensi ?? EMPTY_PRESENSI;
  const peserta = currentSnapshot?.peserta ?? EMPTY_PESERTA;
  const pengajuan = currentSnapshot?.pengajuan ?? EMPTY_PENGAJUAN;
  const status: StatusMuatRekap = !session
    ? loadingSesi
      ? "loading"
      : "error"
    : !kelasId
      ? "error"
      : currentSnapshot?.error
        ? "error"
        : currentSnapshot?.loaded.length === 3
          ? "ready"
          : "loading";
  const error =
    currentSnapshot?.error ||
    (!session && !loadingSesi
      ? "Sesi tidak ditemukan."
      : session && !kelasId
        ? "Kelas sesi tidak tersedia untuk memuat rekap."
        : "");
  const offline = currentSnapshot?.offline ?? false;

  const daftar = useMemo<BarisRekapAsprak[]>(() => {
    const presensiByUid = new Map(
      presensi.map((item) => [item.userId || item.id, item]),
    );
    const izinByUid = new Map(
      pengajuan.map((item) => [item.userId || item.id, item]),
    );

    return peserta
      .filter((item) => item.aktif !== false)
      .map((item) => {
        const attendance = presensiByUid.get(item.uid || item.id);
        const permit = izinByUid.get(item.uid || item.id);
        let attendanceStatus: StatusKehadiran = "belum";
        if (attendance) {
          attendanceStatus =
            attendance.terlambat === true ? "terlambat" : "hadir";
        } else if (permit?.status === "diterima") {
          // Izin yang disetujui dihitung hadir secara administratif.
          // Tidak membuat dokumen presensi, jadi tetap tidak memicu denda.
          attendanceStatus = "hadir";
        } else {
          attendanceStatus = kategoriIzin(permit) ?? "belum";
        }

        return {
          id: item.uid || item.id,
          nama: item.nama || "Praktikan",
          nim: item.nim || "NIM tidak tersedia",
          waktu: attendance ? formatWaktu(attendance.recordedAt) : "—",
          jarakMeter: angkaAtauNull(attendance?.jarakMeter),
          akurasi: angkaAtauNull(attendance?.akurasi),
          status: attendanceStatus,
          catatanIzin:
            permit?.status === "diterima" ? permit.alasan : undefined,
          menitTerlambat:
            attendanceStatus === "terlambat"
              ? angkaAtauNull(attendance?.menitTerlambat)
              : null,
        };
      })
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }, [peserta, pengajuan, presensi]);

  const retry = useCallback(() => setRetryKey((current) => current + 1), []);

  return { session, daftar, status, error, offline, retry, tutup };
}
