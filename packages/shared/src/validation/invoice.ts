import { z } from 'zod';

export const invoiceLineItemSchema = z.object({
  position: z.number().int().positive(),
  description: z.string().min(1),
  quantity: z.number().positive(),
  unit: z.string().optional(),
  unitPrice: z.number().nonnegative(),
  totalPrice: z.number().nonnegative(),
  articleNumber: z.string().optional(),
});

export const invoiceExtractionSchema = z.object({
  invoiceNumber: z.string().nullable(),
  supplierName: z.string().nullable(),
  supplierVatId: z.string().nullable(),
  invoiceDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  currency: z.string().default('EUR'),
  netAmount: z.number().nullable(),
  vatAmount: z.number().nullable(),
  grossAmount: z.number().nullable(),
  vatRate: z.number().nullable(),
  lineItems: z.array(invoiceLineItemSchema).default([]),
});

export const invoiceUpdateSchema = z.object({
  invoiceNumber: z.string().optional(),
  supplierName: z.string().optional(),
  supplierVatId: z.string().optional(),
  invoiceDate: z.string().optional(),
  dueDate: z.string().optional(),
  currency: z.string().optional(),
  netAmount: z.number().optional(),
  vatAmount: z.number().optional(),
  grossAmount: z.number().optional(),
  vatRate: z.number().optional(),
  notes: z.string().optional(),
});

export const invoiceQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.string().optional(),
  supplier: z.string().optional(),
  sortBy: z.string().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type InvoiceLineItemInput = z.infer<typeof invoiceLineItemSchema>;
export type InvoiceExtractionInput = z.infer<typeof invoiceExtractionSchema>;
export type InvoiceUpdateInput = z.infer<typeof invoiceUpdateSchema>;
export type InvoiceQueryInput = z.infer<typeof invoiceQuerySchema>;
