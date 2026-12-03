import { useLocalSearchParams } from 'expo-router';

import BulkImportScreen from '@/screens/aslab/BulkImportScreen';

export default function BulkPraktikanRoute() {
  const { kelasId, praktikumId, kelasNama } = useLocalSearchParams<{
    kelasId: string;
    praktikumId: string;
    kelasNama?: string;
  }>();

  return (
    <BulkImportScreen
      kelasId={kelasId ?? ''}
      kelasNama={kelasNama ?? ''}
      kind="praktikan"
      praktikumId={praktikumId ?? ''}
    />
  );
}