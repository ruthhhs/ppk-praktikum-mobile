import { useLocalSearchParams } from 'expo-router';

import BulkImportScreen from '@/screens/aslab/BulkImportScreen';

export default function BulkLaboratoriumRoute() {
  const { praktikumId, praktikumNama } = useLocalSearchParams<{
    praktikumId: string;
    praktikumNama?: string;
  }>();

  return (
    <BulkImportScreen
      kind="laboratorium"
      praktikumId={praktikumId ?? ''}
      praktikumNama={praktikumNama ?? ''}
    />
  );
}