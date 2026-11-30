import DetailAsprakScreen from "@/screens/aslab/DetailAsprakScreen";
import { useLocalSearchParams } from "expo-router";

export default function AslabDetailAsprakRoute() {
  const { asprakUid, asprakNama } = useLocalSearchParams<{
    asprakUid: string;
    asprakNama?: string;
  }>();

  return (
    <DetailAsprakScreen asprakUid={asprakUid} asprakNama={asprakNama ?? ""} />
  );
}
