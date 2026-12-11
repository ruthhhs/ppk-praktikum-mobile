import { useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";

import JadwalKelasScreen from "../../screens/aslab/JadwalKelasScreen";

export default function JadwalKelasRoute() {
  const params = useLocalSearchParams<{
    kelasId: string;
    kelasNama: string;
    praktikumId?: string;
    praktikumNama?: string;
  }>();

  if (!params.kelasId) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <Text>Data kelas tidak ditemukan.</Text>
      </View>
    );
  }

  return (
    <JadwalKelasScreen
      kelasId={params.kelasId}
      kelasNama={params.kelasNama ?? "Detail Kelas"}
      praktikumId={params.praktikumId ?? ""}
      praktikumNama={params.praktikumNama ?? ""}
    />
  );
}
