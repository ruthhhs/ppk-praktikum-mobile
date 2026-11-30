import { useEffect, useState } from "react";
import type { Tagihan, UseTagihan } from "@/data/pembayaran";
import { subscribeTagihan } from "@/services/pembayaran";

type State = {
  uid: string;
  data: Tagihan[];
  loading: boolean;
  error: Error | null;
};

export const useTagihan: UseTagihan = (uid) => {
  const [state, setState] = useState<State>({
    uid: "",
    data: [],
    loading: true,
    error: null,
  });

  useEffect(() => {
    if (!uid) return undefined;
    return subscribeTagihan(uid, {
      onData: (data) => setState({ uid, data, loading: false, error: null }),
      onError: (error) =>
        setState((current) => ({
          uid,
          data: current.uid === uid ? current.data : [],
          loading: false,
          error,
        })),
    });
  }, [uid]);

  if (!uid) return { data: [], loading: false, error: null };
  if (state.uid !== uid) return { data: [], loading: true, error: null };
  return { data: state.data, loading: state.loading, error: state.error };
};
