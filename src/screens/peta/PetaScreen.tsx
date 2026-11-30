import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PanelInfoLab from '@/components/peta/PanelInfoLab';
import PetaLab from '@/components/peta/PetaLab';
import Button from '@/components/ui/Button';
import { colors } from '@/constants/theme';
import type { LaboratoriumDoc } from '@/data/lokasi';
import type { Role } from '@/data/types';
import { useAuth } from '@/hooks/useAuth';
import { useLokasi } from '@/hooks/useLokasi';
import {
  pantauLaboratorium,
  pantauLaboratoriumAktif,
  pastikanLaboratoriumTetap,
  type WithId,
} from '@/services/firebase/firestore';
import {
  hitungAktivitasLab,
  type DataAktivitas,
} from '@/services/peta/aktivitasLab';
import { listenDataAktivitas } from '@/services/peta/aktivitasLabService';

type HasilLab = {
  kunci: number;
  items: WithId<LaboratoriumDoc>[];
  galat: string;
};

type HasilAktivitas = {
  kunci: number;
  data: DataAktivitas | null;
  galat: string;
};

function pesanGalat(error: unknown, apa: string): string {
  const code =
    typeof error === 'object' && error && 'code' in error
      ? String((error as { code?: unknown }).code)
      : 'unknown';

  if (code.includes('permission-denied')) {
    return `Akses ke ${apa} ditolak oleh Rules.`;
  }

  if (code.includes('unavailable') || code.includes('network')) {
    return 'Tidak ada koneksi ke Firestore. Periksa jaringan lalu coba lagi.';
  }

  return `Gagal memuat ${apa} (${code}).`;
}

function roleAsprak(peran: Role): boolean {
  return peran === 'asprak' || peran === 'asisten';
}

export default function PetaScreen({ peran }: { peran: Role }) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { status, koordinat, mintaIzin, segarkan } = useLokasi();

  const [percobaan, setPercobaan] = useState(0);
  const [hasilLab, setHasilLab] = useState<HasilLab | null>(null);

  const [hasilAktivitas, setHasilAktivitas] =
    useState<HasilAktivitas | null>(null);

  const [labTerpilihId, setLabTerpilihId] =
    useState<string | null>(null);

  const [sekarang, setSekarang] = useState(() => new Date());

  const isAslab = peran === 'aslab';
  const isAsprak = roleAsprak(peran);

  // Memantau seluruh laboratorium sesuai hak akses role.
  useEffect(() => {
    if (!uid) {
      setHasilLab(null);
      return undefined;
    }

    let masihTerpasang = true;

    setHasilLab(null);
    setLabTerpilihId(null);

    const pantau = isAslab
      ? pantauLaboratorium
      : pantauLaboratoriumAktif;

    const berhentiPantau = pantau(
      (items) => {
        if (!masihTerpasang) return;

        setHasilLab({
          kunci: percobaan,
          items,
          galat: '',
        });
      },
      (error) => {
        if (!masihTerpasang) return;

        setHasilLab({
          kunci: percobaan,
          items: [],
          galat: pesanGalat(error, 'laboratorium'),
        });
      },
    );

    // Dokumen laboratorium tetap hanya dipastikan oleh Aslab.
    if (isAslab) {
      void pastikanLaboratoriumTetap().catch((error) => {
        if (!masihTerpasang) return;

        setHasilLab({
          kunci: percobaan,
          items: [],
          galat: pesanGalat(error, 'laboratorium'),
        });
      });
    }

    return () => {
      masihTerpasang = false;
      berhentiPantau();
    };
  }, [uid, isAslab, percobaan]);

  // Memantau aktivitas berdasarkan role.
  useEffect(() => {
    if (!uid) {
      setHasilAktivitas(null);
      return undefined;
    }

    let masihTerpasang = true;

    setHasilAktivitas(null);

    const berhentiPantau = listenDataAktivitas(
      uid,
      peran,
      (data) => {
        if (!masihTerpasang) return;

        setHasilAktivitas({
          kunci: percobaan,
          data,
          galat: '',
        });
      },
      (error) => {
        if (!masihTerpasang) return;

        setHasilAktivitas({
          kunci: percobaan,
          data: null,
          galat: pesanGalat(error, 'aktivitas laboratorium'),
        });
      },
    );

    return () => {
      masihTerpasang = false;
      berhentiPantau();
    };
  }, [uid, peran, percobaan]);

  // Memperbarui waktu setiap menit.
  useEffect(() => {
    const timer = setInterval(
      () => setSekarang(new Date()),
      60 * 1000,
    );

    return () => clearInterval(timer);
  }, []);

  const labSiap = hasilLab?.kunci === percobaan;
  const aktivitasSiap = hasilAktivitas?.kunci === percobaan;

  const memuatLab = !!uid && !labSiap;
  const memuatAktivitas = !!uid && !aktivitasSiap;

  const galatLab = labSiap ? hasilLab.galat : '';
  const galatAktivitas = aktivitasSiap
    ? hasilAktivitas.galat
    : '';

  // Semua laboratorium tetap ditampilkan pada peta.
  const daftarLab = useMemo(() => {
    const semuaLab = hasilLab?.items ?? [];

    return [...semuaLab].sort((a, b) =>
      a.nama.localeCompare(b.nama, 'id-ID'),
    );
  }, [hasilLab]);

  // Menentukan laboratorium yang termasuk cakupan pengguna.
  const labDalamCakupanIds = useMemo(() => {
    if (isAslab) {
      return daftarLab.map((lab) => lab.id);
    }

    if (!aktivitasSiap || !hasilAktivitas?.data) {
      return [];
    }

    return Array.from(
      new Set(
        hasilAktivitas.data.kelas
          .map((kelas) => kelas.labId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
  }, [
    daftarLab,
    isAslab,
    aktivitasSiap,
    hasilAktivitas,
  ]);

  const labTerpilih =
    daftarLab.find((lab) => lab.id === labTerpilihId) ?? null;

  // Menghitung aktivitas laboratorium terpilih.
  const aktivitas = useMemo(() => {
    if (!labTerpilih || !hasilAktivitas?.data) {
      return null;
    }

    return hitungAktivitasLab(
      labTerpilih.id,
      hasilAktivitas.data,
      sekarang,
    );
  }, [labTerpilih, hasilAktivitas, sekarang]);

  // Jika laboratorium tidak lagi tersedia, tutup panel sebelumnya.
  useEffect(() => {
    if (
      labTerpilihId &&
      !memuatLab &&
      !daftarLab.some((lab) => lab.id === labTerpilihId)
    ) {
      setLabTerpilihId(null);
    }
  }, [
    labTerpilihId,
    memuatLab,
    daftarLab,
  ]);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={styles.layar}
    >
      <PetaLab
        style={styles.peta}
        daftarLab={daftarLab}
        labDalamCakupanIds={labDalamCakupanIds}
        koordinatPengguna={koordinat}
        statusLokasi={status}
        onMintaIzin={mintaIzin}
        onSegarkan={segarkan}
        labTerpilihId={labTerpilihId}
        onPilihLab={setLabTerpilihId}
        memuat={memuatLab || memuatAktivitas}
        pesanGalat={galatLab || galatAktivitas || undefined}
      />

      {(galatLab || galatAktivitas) ? (
        <View style={styles.coba}>
          <Button
            title="Coba lagi"
            variant="secondary"
            onPress={() => {
              setLabTerpilihId(null);
              setPercobaan((n) => n + 1);
            }}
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
            onTutup={() => setLabTerpilihId(null)}
            onCobaLagi={() => setPercobaan((n) => n + 1)}
          />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  layar: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  peta: {
    flex: 1,
  },
  panelWadah: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
  },
  coba: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
  },
});
