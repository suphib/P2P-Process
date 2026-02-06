import { z } from 'zod';

export const purchaseOrderLineItemSchema = z.object({
  position: z.number().int().positive(),
  description: z.string().min(1),
  quantity: z.number().positive(),
  unit: z.string().optional(),
  unitPrice: z.number().nonnegative(),
  totalPrice: z.number().nonnegative(),
  articleNumber: z.string().optional(),
});

export const purchaseOrderQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.string().optional(),
  supplier: z.string().optional(),
  sortBy: z.string().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type PurchaseOrderLineItemInput = z.infer<typeof purchaseOrderLineItemSchema>;
export type PurchaseOrderQueryInput = z.infer<typeof purchaseOrderQuerySchema>;
