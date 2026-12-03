import { useLocalSearchParams } from 'expo-router';

import KelolaCsvScreen from '@/screens/aslab/KelolaCsvScreen';

export default function KelolaCsvRoute() {
  const { praktikumId, praktikumNama } = useLocalSearchParams<{
    praktikumId: string;
    praktikumNama?: string;
  }>();

  return (
    <KelolaCsvScreen
      praktikumId={praktikumId ?? ''}
      praktikumNama={praktikumNama ?? ''}
    />
  );
}
