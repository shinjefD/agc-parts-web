import { z } from "zod";

export const PAYMENT_METHOD_VALUES = [
  "Cash",
  "GCash",
  "Maya",
  "Bank transfer",
] as const;

export const DOC_TYPE_VALUES = ["Sales Receipt", "Invoice"] as const;
export const TERMS_VALUES = [
  "Due on receipt",
  "Net 7",
  "Net 15",
  "Net 30",
  "Custom",
] as const;
export const TAX_MODE_VALUES = ["Non-VAT", "VAT"] as const;
export const TAX_CODE_VALUES = ["VAT", "Exempt"] as const;
export const DISCOUNT_TYPE_VALUES = ["amount", "percent"] as const;

const uuidQuery = z.string().uuid({ message: "Invalid client request ID." });

export const saleLineInputSchema = z.object({
  sku: z.string().min(1).max(40),
  qty: z.number().int().min(1).max(10000),
  unit_price: z.number().positive().max(1000000).optional(),
  description: z.string().min(1).max(200).optional(),
  tax_code: z.enum(TAX_CODE_VALUES).optional().default("VAT"),
});

export const salesCreateSchema = z.object({
  clientRequestId: uuidQuery,
  docType: z.enum(DOC_TYPE_VALUES).optional().default("Sales Receipt"),
  docNumber: z.string().min(1).max(40).optional(),
  docDate: z.string().optional(),
  customerId: z.string().min(1),
  terms: z.enum(TERMS_VALUES).optional().default("Due on receipt"),
  dueDate: z.string().optional(),
  taxMode: z.enum(TAX_MODE_VALUES).optional().default("Non-VAT"),
  discountType: z.enum(DISCOUNT_TYPE_VALUES).optional().default("amount"),
  discountValue: z
    .number()
    .nonnegative()
    .max(1000000)
    .optional()
    .default(0),
  paymentMethod: z.string().optional(),
  lines: z.array(saleLineInputSchema).min(1).max(40),
});

export const salesEditSchema = z.object({
  clientRequestId: uuidQuery,
  reason: z.string().min(3).max(160),
  docNumber: z.string().min(1).max(40).optional(),
  docDate: z.string().optional(),
  terms: z.enum(TERMS_VALUES).optional(),
  dueDate: z.string().optional(),
  taxMode: z.enum(TAX_MODE_VALUES).optional(),
  discountType: z.enum(DISCOUNT_TYPE_VALUES).optional(),
  discountValue: z.number().nonnegative().max(1000000).optional(),
  paymentMethod: z.string().optional(),
  lines: z.array(saleLineInputSchema).min(1).max(40).optional(),
});

export const salesVoidSchema = z.object({
  clientRequestId: uuidQuery,
  reason: z.string().min(3).max(160),
});

export const stockReceiveSchema = z.object({
  clientRequestId: uuidQuery,
  sku: z.string().min(1).max(40),
  qty: z.number().int().min(1).max(10000),
  unitCost: z.number().positive().max(1000000),
  supplier: z.string().min(1).max(100),
});

export const stockAdjustSchema = z.object({
  clientRequestId: uuidQuery,
  sku: z.string().min(1).max(40),
  qtyChange: z
    .number()
    .int()
    .refine((v) => v !== 0, "Quantity change must be non-zero.")
    .refine((v) => v >= -10000 && v <= 10000, "Quantity change within +/-10,000."),
  reason: z.string().min(3).max(160),
});

export const customerCreateSchema = z.object({
  clientRequestId: uuidQuery,
  name: z.string().min(2).max(100),
  type: z.enum(["walk-in", "mechanic", "reseller"]),
  mobile: z
    .string()
    .max(30)
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : "N/A")),
  address: z
    .string()
    .max(200)
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : "Not provided")),
});

