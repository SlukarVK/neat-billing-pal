import { useEffect, useState, useSyncExternalStore } from "react";
import { createVatReportLoader, isCurrentVatReport, type ReportRange } from "./vat-report-state";

export function useVatReport<T>(from: string, to: string, fetchData: (range: ReportRange) => Promise<T>) {
  const [loader] = useState(() => createVatReportLoader<T>());
  const state = useSyncExternalStore(loader.subscribe, loader.getSnapshot, loader.getSnapshot);
  useEffect(() => {
    void loader.load({ from, to }, fetchData);
    return () => loader.invalidate();
  }, [loader, from, to, fetchData]);
  const ready = isCurrentVatReport(state, { from, to });
  return { ...state, data: ready ? state.data : null, ready, loading: state.status === "loading" || state.status === "idle", invalidate: loader.invalidate, reload: () => loader.load({ from, to }, fetchData) };
}