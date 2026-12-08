import { isValidVatRange } from "./vat-period";

export type ReportRange = { from: string; to: string };
export type ReportState<T> = { status: "idle" | "loading" | "ready" | "error"; range: ReportRange; data: T | null; error: string | null };
export const REPORT_LOAD_ERROR = "Faktury pro zvolené období se nepodařilo načíst. Zkuste načtení zopakovat. Přiznání ani hlášení nelze exportovat, dokud se data úspěšně nenačtou.";

/** Only the newest request may publish data; failed requests never become empty reports. */
export function createVatReportLoader<T>() {
  let version = 0;
  let state: ReportState<T> = { status: "idle", range: { from: "", to: "" }, data: null, error: null };
  const listeners = new Set<() => void>();
  const publish = (next: ReportState<T>) => { state = next; listeners.forEach((listener) => listener()); };
  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    invalidate: () => { version++; publish({ ...state, status: "idle", data: null, error: null }); },
    async load(range: ReportRange, fetchData: (range: ReportRange) => Promise<T>) {
      const request = ++version;
      if (!isValidVatRange(range.from, range.to)) {
        publish({ status: "error", range, data: null, error: "Zadejte platné období: datum Od nesmí být pozdější než datum Do." });
        return;
      }
      publish({ status: "loading", range, data: null, error: null });
      try {
        const data = await fetchData(range);
        if (request === version) publish({ status: "ready", range, data, error: null });
      } catch {
        if (request === version) publish({ status: "error", range, data: null, error: REPORT_LOAD_ERROR });
      }
    },
  };
}

export function isCurrentVatReport<T>(state: ReportState<T>, range: ReportRange): boolean {
  return state.status === "ready" && state.data !== null && state.range.from === range.from && state.range.to === range.to;
}