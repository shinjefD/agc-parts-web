import { z } from "zod";

export const CUSTOMER_TYPE_VALUES = ["walk-in", "mechanic", "reseller"] as const;
export const PAYMENT_METHOD_VALUES = [
  "Cash",
  "GCash",
  "Maya",
  "Bank transfer",
] as const;

export type SortDir = "asc" | "desc";

export interface NormalizedSort {
  sortBy: string;
  sortDir: SortDir;
}

export function isValidDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

export function normalizeCustomerId(value: string): string | null {
  const id = value.trim().toUpperCase();
  if (!/^(WALK-IN|CUST-\d{1,8})$/.test(id)) return null;
  return id;
}

export function normalizeReceiptNo(value: string): string | null {
  const receiptNo = value.trim().toUpperCase();
  if (!/^AGC-\d{1,12}$/.test(receiptNo)) return null;
  return receiptNo;
}

function booleanQuery(defaultValue: boolean) {
  return z.preprocess((value) => {
    if (value === undefined || value === null || value === "") {
      return defaultValue;
    }
    if (typeof value === "boolean") return value;
    const text = String(value).trim().toLowerCase();
    if (["true", "1", "yes", "on"].includes(text)) return true;
    if (["false", "0", "no", "off"].includes(text)) return false;
    return value;
  }, z.boolean());
}

const pageQuery = z.preprocess((value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.max(1, Math.floor(number));
}, z.number().int().min(1));

const pageSizeQuery = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return 30;
  return Number(value) === 50 ? 50 : 30;
}, z.union([z.literal(30), z.literal(50)]));

function lowerEnumQuery<T extends readonly [string, ...string[]]>(
  values: T,
  fallback: T[number],
) {
  return z.preprocess((value) => {
    if (value === undefined || value === null || value === "") return fallback;
    return String(value).trim().toLowerCase();
  }, z.enum(values));
}

const shortTextQuery = z
  .string()
  .optional()
  .transform((value) => (value ?? "").trim().slice(0, 100));

const searchTextQuery = z
  .string()
  .optional()
  .transform((value) => (value ?? "").trim().slice(0, 100));

const optionalDateKeyQuery = z
  .string()
  .optional()
  .transform((value) => (value ?? "").trim())
  .refine((value) => value === "" || isValidDateKey(value), {
    message: "Invalid date filter.",
  });

const paymentQuery = z.preprocess(
  (value) => {
    if (value === undefined || value === null || value === "") return "all";
    const text = String(value).trim().toLowerCase();
    if (text === "all") return "all";
    if (text === "cash") return "Cash";
    if (text === "gcash") return "GCash";
    if (text === "maya") return "Maya";
    if (text === "bank transfer") return "Bank transfer";
    return value;
  },
  z.enum(["all", "Cash", "GCash", "Maya", "Bank transfer"]),
);

const docTypeQuery = z.preprocess(
  (value) => {
    if (value === undefined || value === null) return "all";
    const text = String(value).trim().toLowerCase();
    if (!text || text === "all") return "all";
    if (
      text === "receipt" ||
      text === "receipts" ||
      text === "sales receipt" ||
      text === "sales-receipt"
    ) {
      return "Sales Receipt";
    }
    if (text === "invoice" || text === "invoices") return "Invoice";
    return value;
  },
  z.enum(["all", "Sales Receipt", "Invoice"]),
);

const sortFields = {
  sort: z.string().max(100).optional(),
  sortBy: z.string().max(100).optional(),
  sortDir: z.string().max(20).optional(),
  dir: z.string().max(20).optional(),
};

export function parseSortInput(raw: {
  sort?: string;
  sortBy?: string;
  sortDir?: string;
  dir?: string;
}): NormalizedSort {
  let field = (raw.sortBy ?? "").trim();
  let direction = raw.sortDir ?? raw.dir ?? "";
  const sortText = (raw.sort ?? "").trim();

  if (sortText) {
    const match =
      /^([A-Za-z][A-Za-z0-9_]*)(?:[\s:,]+(asc|desc))?$/i.exec(sortText);
    if (match) {
      if (!field) field = match[1] ?? "";
      if (match[2] && !raw.sortDir && !raw.dir) direction = match[2];
    } else if (!field) {
      field = sortText.split(/[\s:,]+/)[0] ?? "";
    }
  }

  return {
    sortBy: field,
    sortDir:
      direction.trim().toLowerCase() === "desc" ? "desc" : "asc",
  };
}

export const productQuerySchema = z
  .object({
    query: searchTextQuery,
    category: shortTextQuery,
    brand: shortTextQuery,
    stock: lowerEnumQuery(
      ["all", "attention", "out", "available"] as const,
      "all",
    ),
    activeOnly: booleanQuery(false),
    page: pageQuery,
    pageSize: pageSizeQuery,
    ...sortFields,
  })
  .transform((raw) => {
    const sort = parseSortInput(raw);
    return {
      query: raw.query,
      category: raw.category,
      brand: raw.brand,
      stock: raw.stock,
      activeOnly: raw.activeOnly,
      page: raw.page,
      pageSize: raw.pageSize,
      ...sort,
    };
  });

export const customerQuerySchema = z
  .object({
    query: searchTextQuery,
    type: lowerEnumQuery(
      ["all", ...CUSTOMER_TYPE_VALUES] as const,
      "all",
    ),
    hideWalkIn: booleanQuery(false),
    page: pageQuery,
    pageSize: pageSizeQuery,
    ...sortFields,
  })
  .transform((raw) => {
    const sort = parseSortInput(raw);
    return {
      query: raw.query,
      type: raw.type,
      hideWalkIn: raw.hideWalkIn,
      page: raw.page,
      pageSize: raw.pageSize,
      ...sort,
    };
  });

export const salesQuerySchema = z
  .object({
    text: searchTextQuery,
    query: searchTextQuery,
    docType: docTypeQuery,
    status: lowerEnumQuery(
      ["all", "completed", "voided"] as const,
      "all",
    ),
    paymentStatus: lowerEnumQuery(
      ["all", "paid", "unpaid", "partial", "overdue", "voided"] as const,
      "all",
    ),
    payment: paymentQuery,
    fromDate: optionalDateKeyQuery,
    toDate: optionalDateKeyQuery,
    dateFrom: optionalDateKeyQuery,
    dateTo: optionalDateKeyQuery,
    page: pageQuery,
    pageSize: pageSizeQuery,
    ...sortFields,
  })
  .refine(
    (raw) => {
      const fromDate = raw.fromDate || raw.dateFrom;
      const toDate = raw.toDate || raw.dateTo;
      return !fromDate || !toDate || fromDate <= toDate;
    },
    { message: "The start date must be on or before the end date." },
  )
  .transform((raw) => {
    const sort = parseSortInput(raw);
    return {
      text: raw.text || raw.query,
      docType: raw.docType,
      status: raw.status,
      paymentStatus: raw.paymentStatus,
      payment: raw.payment,
      fromDate: raw.fromDate || raw.dateFrom,
      toDate: raw.toDate || raw.dateTo,
      page: raw.page,
      pageSize: raw.pageSize,
      ...sort,
    };
  });
