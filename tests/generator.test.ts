import { describe, expect, it } from "vitest";
import { buildDemoDataset } from "../db/seed/generator.ts";

function manilaDateKey(date: Date): string {
  return new Date(date.getTime() + 8 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

describe("DemoData seed generator", () => {
  it("is deterministic and covers the Phase 2 demo requirements", () => {
    // 2026-12-30 20:00 in Asia/Manila.
    const now = new Date("2026-12-30T12:00:00.000Z");
    const dataset = buildDemoDataset(now);
    const same = buildDemoDataset(now);

    expect(dataset.summary).toEqual(same.summary);
    expect(dataset.sales[0].receiptNo).toBe(same.sales[0].receiptNo);
    expect(dataset.sales.at(-1)?.receiptNo).toBe(same.sales.at(-1)?.receiptNo);

    expect(dataset.products).toHaveLength(4200);
    expect(new Set(dataset.products.map((p) => p.sku)).size).toBe(4200);
    expect(dataset.customers).toHaveLength(501);
    expect(dataset.customers[0]).toMatchObject({
      id: "WALK-IN",
      type: "walk-in",
    });
    expect(dataset.sales.length).toBeGreaterThan(1000);
    expect(dataset.summary.voidedSales).toBeGreaterThanOrEqual(3);
    expect(dataset.summary.invoices).toBeGreaterThan(10);
    expect(dataset.summary.overdueInvoices).toBeGreaterThan(0);
    expect(dataset.summary.vatLines).toBeGreaterThan(0);

    const lastDate = dataset.sales.reduce(
      (latest, sale) => (sale.docDate > latest ? sale.docDate : latest),
      dataset.sales[0].docDate,
    );
    const firstDate = dataset.sales.reduce(
      (earliest, sale) => (sale.docDate < earliest ? sale.docDate : earliest),
      dataset.sales[0].docDate,
    );
    expect(manilaDateKey(lastDate)).toBe("2026-12-29");
    expect(manilaDateKey(firstDate)).toBe("2026-07-01");
  });
});
