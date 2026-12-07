import DetailKelasScreen from "@/screens/aslab/DetailKelasScreen";
import { useLocalSearchParams } from "expo-router";

export default function AslabDetailKelasRoute() {
  const { kelasId, praktikumId, praktikumNama, kelasNama } =
    useLocalSearchParams<{
      kelasId: string;
      praktikumId: string;
      praktikumNama?: string;
      kelasNama?: string;
    }>();

  return (
    <DetailKelasScreen
      kelasId={kelasId}
      praktikumId={praktikumId}
      praktikumNama={praktikumNama ?? ""}
      kelasNama={kelasNama ?? ""}
    />
  );
}
