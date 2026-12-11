import DetailPraktikumScreen from "@/screens/aslab/DetailPraktikumScreen";
import { useLocalSearchParams } from "expo-router";

export default function AslabDetailPraktikumRoute() {
  const {
    praktikumId,
    praktikumNama,
    praktikumDeskripsi,
    graceMenit,
    dendaNominal,
  } = useLocalSearchParams<{
    praktikumId: string;
    praktikumNama?: string;
    praktikumDeskripsi?: string;
    graceMenit?: string;
    dendaNominal?: string;
  }>();

  return (
    <DetailPraktikumScreen
      key={praktikumId}
      praktikumId={praktikumId}
      praktikumNama={praktikumNama ?? ""}
      praktikumDeskripsi={praktikumDeskripsi}
      graceMenit={Number(graceMenit ?? 0)}
      dendaNominal={Number(dendaNominal ?? 0)}
    />
  );
}
