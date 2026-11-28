import { useLocalSearchParams } from 'expo-router';
import DetailPraktikumScreen from '@/screens/aslab/DetailPraktikumScreen';

export default function AslabDetailPraktikumRoute() {
  const { praktikumId, praktikumNama } = useLocalSearchParams<{
    praktikumId: string;
    praktikumNama?: string;
  }>();

  return (
    <DetailPraktikumScreen
      praktikumId={praktikumId}
      praktikumNama={praktikumNama ?? ''}
    />
  );
}