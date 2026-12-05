import { query, where } from "@react-native-firebase/firestore";
import { firestoreRefs, readCollection } from "../firebase/firestore";
import { ValidasiError } from "../validasi/jadwal";

/**
 * Memeriksa apakah salah satu kelas memiliki sesi berstatus "dibuka"
 * yang masih aktif (tidak diarsipkan).
 */
export async function kelasMemilikiSesiDibuka(
  kelasIds: readonly string[],
): Promise<boolean> {
  const unik = [...new Set(kelasIds.filter((id) => id.trim().length > 0))];
  if (unik.length === 0) return false;

  const sesiPerKelas = await Promise.all(
    unik.map((kelasId) =>
      readCollection(
        query(firestoreRefs.sesi(), where("kelasId", "==", kelasId)),
      ),
    ),
  );

  return sesiPerKelas.flat().some((sesi) => {
    const aktif = (sesi as { aktif?: boolean }).aktif;
    return sesi.status === "dibuka" && aktif !== false;
  });
}

/**
 * Melempar ValidasiError bila ada sesi berstatus "dibuka" pada kelas terkait.
 */
export async function pastikanTidakAdaSesiDibuka(
  kelasIds: string | readonly string[],
  pesan: string,
): Promise<void> {
  const daftarKelasId = Array.isArray(kelasIds) ? kelasIds : [kelasIds];
  if (await kelasMemilikiSesiDibuka(daftarKelasId)) {
    throw new ValidasiError("SESI_DIBUKA", pesan);
  }
}
