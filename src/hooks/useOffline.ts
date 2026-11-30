import { useNetworkState } from 'expo-network';

export function useOffline() {
  const networkState = useNetworkState();

  return {
    isOffline:
      networkState.isConnected === false ||
      networkState.isInternetReachable === false,
    isChecking:
      networkState.isConnected == null &&
      networkState.isInternetReachable == null,
  };
}