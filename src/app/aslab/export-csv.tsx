import { useLocalSearchParams } from 'expo-router';
import ExportCSVScreen from '@/screens/aslab/exportCSVScreen';

export default function AslabExportCSVRoute() {
  const { praktikumId, praktikumNama } = useLocalSearchParams<{
    praktikumId: string;
    praktikumNama: string;
  }>();

  return (
    <ExportCSVScreen
      praktikumId={praktikumId}
      praktikumNama={praktikumNama}
    />
  );
}