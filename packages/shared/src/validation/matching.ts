import { z } from 'zod';

export const matchApproveSchema = z.object({
  note: z.string().optional(),
});

export const matchRejectSchema = z.object({
  note: z.string().min(1, 'Begründung ist erforderlich'),
});

export const matchQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.string().optional(),
  sortBy: z.string().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type MatchApproveInput = z.infer<typeof matchApproveSchema>;
export type MatchRejectInput = z.infer<typeof matchRejectSchema>;
export type MatchQueryInput = z.infer<typeof matchQuerySchema>;
