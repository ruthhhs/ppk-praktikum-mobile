import EditLaboratoriumModal from "@/components/peta/EditLaboratoriumModal";
import PanelInfoLab from "@/components/peta/PanelInfoLab";
import PetaLab from "@/components/peta/PetaLab";
import Button from "@/components/ui/Button";
import HeaderPages from "@/components/ui/HeaderPages";
import { colors } from "@/constants/theme";
import type { LaboratoriumDoc, PerbaruiLaboratoriumInput } from "@/data/lokasi";
import type { Role } from "@/data/types";
import { useAuth } from "@/hooks/useAuth";
import { useLokasi } from "@/hooks/useLokasi";
import {
  pantauLaboratorium,
  pantauLaboratoriumAktif,
  pastikanLaboratoriumTetap,
  perbaruiLaboratorium,
  type WithId,
} from "@/services/firebase/firestore";
import {
  hitungAktivitasLab,
  type DataAktivitas,
} from "@/services/peta/aktivitasLab";
import { listenDataAktivitas } from "@/services/peta/aktivitasLabService";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type HasilLab = {
  kunci: number;
  uid: string;
  peran: Role;
  items: WithId<LaboratoriumDoc>[];
  galat: string;
};

type HasilAktivitas = {
  kunci: number;
  uid: string;
  peran: Role;
  data: DataAktivitas | null;
  galat: string;
};

type PilihanLaboratorium = {
  uid: string;
  id: string;
};

function pesanGalat(error: unknown, apa: string): string {
  const code =
    typeof error === "object" && error && "code" in error
      ? String((error as { code?: unknown }).code)
      : "unknown";

  if (code.includes("permission-denied")) {
    return `Akses ke ${apa} ditolak oleh Rules.`;
  }

  if (code.includes("unavailable") || code.includes("network")) {
    return "Tidak ada koneksi ke Firestore. Periksa jaringan lalu coba lagi.";
  }

  return `Gagal memuat ${apa} (${code}).`;
}

export default function PetaScreen({ peran }: { peran: Role }) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { status, koordinat, mintaIzin, segarkan } = useLokasi();

  const [percobaan, setPercobaan] = useState(0);
  const [hasilLab, setHasilLab] = useState<HasilLab | null>(null);
  const [hasilAktivitas, setHasilAktivitas] = useState<HasilAktivitas | null>(
    null,
  );
  const [pilihanLab, setPilihanLab] = useState<PilihanLaboratorium | null>(
    null,
  );
  const [editLabTerbuka, setEditLabTerbuka] = useState(false);
  const [sedangMenyimpanLab, setSedangMenyimpanLab] = useState(false);
  const [sekarang, setSekarang] = useState(() => new Date());

  const isAslab = peran === "aslab";

  useEffect(() => {
    if (!uid) return undefined;

    let masihTerpasang = true;
    const pantau = isAslab ? pantauLaboratorium : pantauLaboratoriumAktif;

    const berhentiPantau = pantau(
      (items) => {
        if (!masihTerpasang) return;

        setHasilLab({
          kunci: percobaan,
          uid,
          peran,
          items,
          galat: "",
        });
      },
      (error) => {
        if (!masihTerpasang) return;

        setHasilLab({
          kunci: percobaan,
          uid,
          peran,
          items: [],
          galat: pesanGalat(error, "laboratorium"),
        });
      },
    );

    if (isAslab) {
      void pastikanLaboratoriumTetap().catch((error) => {
        if (!masihTerpasang) return;

        setHasilLab({
          kunci: percobaan,
          uid,
          peran,
          items: [],
          galat: pesanGalat(error, "laboratorium"),
        });
      });
    }

    return () => {
      masihTerpasang = false;
      berhentiPantau();
    };
  }, [uid, peran, isAslab, percobaan]);

  useEffect(() => {
    if (!uid) return undefined;

    let masihTerpasang = true;

    const berhentiPantau = listenDataAktivitas(
      uid,
      peran,
      (data) => {
        if (!masihTerpasang) return;

        setHasilAktivitas({
          kunci: percobaan,
          uid,
          peran,
          data,
          galat: "",
        });
      },
      (error) => {
        if (!masihTerpasang) return;

        setHasilAktivitas({
          kunci: percobaan,
          uid,
          peran,
          data: null,
          galat: pesanGalat(error, "aktivitas laboratorium"),
        });
      },
    );

    return () => {
      masihTerpasang = false;
      berhentiPantau();
    };
  }, [uid, peran, percobaan]);

  useEffect(() => {
    const timer = setInterval(() => setSekarang(new Date()), 60 * 1000);

    return () => clearInterval(timer);
  }, []);

  const labSiap = Boolean(
    uid &&
    hasilLab?.uid === uid &&
    hasilLab.peran === peran &&
    hasilLab.kunci === percobaan,
  );

  const aktivitasSiap = Boolean(
    uid &&
    hasilAktivitas?.uid === uid &&
    hasilAktivitas.peran === peran &&
    hasilAktivitas.kunci === percobaan,
  );

  const memuatLab = Boolean(uid) && !labSiap;
  const memuatAktivitas = Boolean(uid) && !aktivitasSiap;

  const galatLab = labSiap ? (hasilLab?.galat ?? "") : "";
  const galatAktivitas = aktivitasSiap ? (hasilAktivitas?.galat ?? "") : "";

  const daftarLab = useMemo(() => {
    const semuaLab = labSiap ? (hasilLab?.items ?? []) : [];

    return [...semuaLab].sort((a, b) => a.nama.localeCompare(b.nama, "id-ID"));
  }, [hasilLab, labSiap]);

  const dataAktivitas = aktivitasSiap ? (hasilAktivitas?.data ?? null) : null;

  const labDalamCakupanIds = useMemo(() => {
    if (isAslab) {
      return daftarLab.map((lab) => lab.id);
    }

    if (!dataAktivitas) {
      return [];
    }

    return Array.from(
      new Set(
        dataAktivitas.kelas
          .map((kelas) => kelas.labId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
  }, [daftarLab, isAslab, dataAktivitas]);

  const labTerpilihId = uid && pilihanLab?.uid === uid ? pilihanLab.id : null;

  const labTerpilih = daftarLab.find((lab) => lab.id === labTerpilihId) ?? null;

  const aktivitas = useMemo(() => {
    if (!labTerpilih || !dataAktivitas) {
      return null;
    }

    return hitungAktivitasLab(labTerpilih.id, dataAktivitas, sekarang);
  }, [labTerpilih, dataAktivitas, sekarang]);

  async function simpanPerubahanLab(
    input: PerbaruiLaboratoriumInput,
  ): Promise<void> {
    if (!labTerpilih) return;

    setSedangMenyimpanLab(true);

    try {
      await perbaruiLaboratorium(labTerpilih.id, input);
      setEditLabTerbuka(false);
    } catch (error) {
      const code =
        typeof error === "object" && error && "code" in error
          ? String((error as { code?: unknown }).code)
          : "";

      if (code.includes("permission-denied")) {
        throw new Error(
          "Lokasi dan radius tidak bisa diubah saat sesi laboratorium sedang dibuka.",
        );
      }

      throw new Error(
        "Gagal menyimpan perubahan. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setSedangMenyimpanLab(false);
    }
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.layar}>
      <View style={styles.konten}>
        <View style={styles.headerSpace} />
        <PetaLab
          style={styles.peta}
          daftarLab={daftarLab}
          labDalamCakupanIds={labDalamCakupanIds}
          koordinatPengguna={koordinat}
          statusLokasi={status}
          onMintaIzin={mintaIzin}
          onSegarkan={segarkan}
          labTerpilihId={labTerpilihId}
          onPilihLab={(id) => {
            setPilihanLab(uid ? { uid, id } : null);
          }}
          memuat={memuatLab || memuatAktivitas}
          pesanGalat={galatLab || galatAktivitas || undefined}
        />
        <View style={styles.header}>
          <HeaderPages title="Peta Laboratorium" />
        </View>

        {galatLab || galatAktivitas ? (
          <View style={styles.coba}>
            <Button
              title="Coba lagi"
              variant="secondary"
              onPress={() => setPercobaan((n) => n + 1)}
            />
          </View>
        ) : null}

        {labTerpilih ? (
          <View style={styles.panelWadah}>
            <PanelInfoLab
              lab={labTerpilih}
              aktivitas={aktivitas}
              memuat={memuatAktivitas}
              galat={galatAktivitas || null}
              onTutup={() => {
                setPilihanLab(null);
                setEditLabTerbuka(false);
              }}
              onCobaLagi={() => setPercobaan((n) => n + 1)}
              onEdit={isAslab ? () => setEditLabTerbuka(true) : undefined}
            />
          </View>
        ) : null}

        {isAslab && labTerpilih && editLabTerbuka ? (
          <EditLaboratoriumModal
            laboratorium={{
              lat: labTerpilih.lat,
              lng: labTerpilih.lng,
              radiusMeter: labTerpilih.radiusMeter,
            }}
            sedangMenyimpan={sedangMenyimpanLab}
            onTutup={() => setEditLabTerbuka(false)}
            onSimpan={simpanPerubahanLab}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  layar: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  konten: {
    flex: 1,
  },
  headerSpace: {
    height: 52,
    backgroundColor: colors.bg,
  },
  header: {
    backgroundColor: colors.bg,
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    elevation: 10,
    shadowColor: "transparent",
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
  },
  peta: {
    flex: 1,
  },
  panelWadah: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 12,
  },
  coba: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 12,
  },
});
