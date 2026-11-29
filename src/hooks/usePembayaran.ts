import { useEffect, useState } from "react";
import type { Pembayaran, UsePembayaran, UsePembayaranParams } from "@/data/pembayaran";
import { subscribePembayaran } from "@/services/pembayaran";

type State = {
  key: string;
  data: Pembayaran[];
  loading: boolean;
  error: Error | null;
};

function kunci(params: UsePembayaranParams): string {
  return `${params.uid ?? ""}:${params.tagihanId ?? ""}`;
}

export const usePembayaran: UsePembayaran = (params) => {
  const uid = params.uid;
  const tagihanId = params.tagihanId;
  const key = kunci({ uid, tagihanId });
  const [state, setState] = useState<State>({
    key: "",
    data: [],
    loading: true,
    error: null,
  });

  useEffect(() => {
    if (!uid && !tagihanId) return undefined;
    return subscribePembayaran({ uid, tagihanId }, {
      onData: (data) => setState({ key, data, loading: false, error: null }),
      onError: (error) =>
        setState((current) => ({
          key,
          data: current.key === key ? current.data : [],
          loading: false,
          error,
        })),
    });
  }, [key, uid, tagihanId]);

  if (!uid && !tagihanId) {
    return { data: [], loading: false, error: null };
  }
  if (state.key !== key) return { data: [], loading: true, error: null };
  return { data: state.data, loading: state.loading, error: state.error };
};
