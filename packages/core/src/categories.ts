import { z } from 'zod';

/** Expense categories group spending; income categories group money coming in. */
export const CATEGORY_KINDS = ['expense', 'income'] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

export function isCategoryKind(value: unknown): value is CategoryKind {
  return CATEGORY_KINDS.some((kind) => kind === value);
}

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

const categoryName = z.string().trim().min(1).max(60);

export const createCategoryInput = z.strictObject({
  name: categoryName,
  kind: z.enum(CATEGORY_KINDS),
});

/** The kind cannot change: past transactions would silently switch between income and expense. */
export const updateCategoryInput = z
  .strictObject({
    name: categoryName.optional(),
    archived: z.boolean().optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

export type CreateCategoryInput = z.input<typeof createCategoryInput>;
export type NewCategory = z.output<typeof createCategoryInput>;
export type CategoryChanges = z.output<typeof updateCategoryInput>;
