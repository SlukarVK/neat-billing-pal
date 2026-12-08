import { describe, expect, test } from "bun:test";
import { createVatReportLoader, isCurrentVatReport, REPORT_LOAD_ERROR } from "./vat-report-state";

const august = { from: "2026-08-01", to: "2026-08-31" };
const september = { from: "2026-09-01", to: "2026-09-30" };
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
};

describe("VAT returns and control statements: current-period-only results", () => {
  test("August is invalidated immediately and September reads only September bounds", async () => {
    const loader = createVatReportLoader();
    await loader.load(august, async () => ({ vat: 2625 }));
    expect(isCurrentVatReport(loader.getSnapshot(), august)).toBe(true);
    loader.invalidate();
    expect(loader.getSnapshot().data).toBeNull();
    expect(isCurrentVatReport(loader.getSnapshot(), september)).toBe(false);
    const pending = deferred();
    const read = loader.load(september, (range) => {
      expect(range).toEqual({ from: "2026-09-01", to: "2026-09-30" });
      return pending.promise;
    });
    expect(loader.getSnapshot().status).toBe("loading");
    expect(loader.getSnapshot().data).toBeNull();
    pending.resolve({ vat: 420 });
    await read;
    expect(loader.getSnapshot().data).toEqual({ vat: 420 });
    expect(loader.getSnapshot().range).toEqual(september);
    expect(isCurrentVatReport(loader.getSnapshot(), august)).toBe(false);
  });
  test("rapid switching ignores late successful responses", async () => {
    const loader = createVatReportLoader();
    const old = deferred();
    const stale = loader.load(august, () => old.promise);
    await loader.load(september, async () => ({ vat: 420 }));
    old.resolve({ vat: 2625 });
    await stale;
    expect(loader.getSnapshot().data).toEqual({ vat: 420 });
    expect(loader.getSnapshot().range).toEqual(september);
  });
  test("rapid switching ignores late errors", async () => {
    const loader = createVatReportLoader();
    const old = deferred();
    const stale = loader.load(august, () => old.promise);
    await loader.load(september, async () => ({ vat: 420 }));
    old.reject(new Error("network"));
    await stale;
    expect(loader.getSnapshot().status).toBe("ready");
    expect(loader.getSnapshot().data).toEqual({ vat: 420 });
  });
  test("failed reads clear data and prevent any current-period export", async () => {
    const loader = createVatReportLoader();
    await loader.load(august, async () => ({ vat: 2625 }));
    await loader.load(september, async () => { throw new Error("read failed"); });
    expect(loader.getSnapshot().status).toBe("error");
    expect(loader.getSnapshot().error).toBe(REPORT_LOAD_ERROR);
    expect(loader.getSnapshot().data).toBeNull();
    expect(isCurrentVatReport(loader.getSnapshot(), september)).toBe(false);
  });
  test("a successful empty period is distinct from a failure and can be retried", async () => {
    const loader = createVatReportLoader();
    await loader.load(september, async () => { throw new Error("offline"); });
    await loader.load(september, async () => ({ invoices: [], vat: 0 }));
    expect(loader.getSnapshot().status).toBe("ready");
    expect(loader.getSnapshot().error).toBeNull();
    expect(isCurrentVatReport(loader.getSnapshot(), september)).toBe(true);
  });
  test("manual results are invalidated along with the old period", async () => {
    const loader = createVatReportLoader();
    await loader.load(august, async () => ({ values: { vat: 9999 } }));
    loader.invalidate();
    expect(loader.getSnapshot().data).toBeNull();
    await loader.load(september, async () => ({ values: { vat: 420 } }));
    expect(loader.getSnapshot().data.values.vat).toBe(420);
  });
  test("invalid or reversed dates never query or export", async () => {
    const loader = createVatReportLoader();
    let queried = false;
    const range = { from: "2026-09-01", to: "2026-08-31" };
    await loader.load(range, async () => { queried = true; return []; });
    expect(queried).toBe(false);
    expect(loader.getSnapshot().status).toBe("error");
    expect(isCurrentVatReport(loader.getSnapshot(), range)).toBe(false);
  });
  test("invalidate cancels an in-flight result even before the next read begins", async () => {
    const loader = createVatReportLoader();
    const pending = deferred();
    const read = loader.load(august, () => pending.promise);
    loader.invalidate();
    pending.resolve({ vat: 2625 });
    await read;
    expect(loader.getSnapshot().data).toBeNull();
    expect(loader.getSnapshot().status).toBe("idle");
  });
});