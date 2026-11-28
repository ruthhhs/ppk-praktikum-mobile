import { useLocalSearchParams } from 'expo-router';
import DetailKelasScreen from '@/screens/aslab/DetailKelasScreen';

export default function AslabDetailKelasRoute() {
  const { kelasId, praktikumId, kelasNama } = useLocalSearchParams<{
    kelasId: string;
    praktikumId: string;
    kelasNama?: string;
  }>();

  return (
    <DetailKelasScreen
      kelasId={kelasId}
      praktikumId={praktikumId}
      kelasNama={kelasNama ?? ''}
    />
  );
}