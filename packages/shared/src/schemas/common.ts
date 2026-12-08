import { z } from 'zod';

export const uuid = z.uuid();
export const isoDate = z.iso.date();
export const isoDateTime = z.iso.datetime({ offset: true });
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const richTextDoc = z
  .object({ type: z.literal('doc'), content: z.array(z.unknown()).optional() })
  .loose();

export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().max(200).optional(),
});
