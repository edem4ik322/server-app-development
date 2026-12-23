import { z } from 'zod';
import { ReorderAlert } from '../domain/alert';
import { Product } from '../domain/product';
import { User } from '../domain/user';

export const RegisterRequestSchema = z
  .object({
    email: z.string().trim().email('must be a valid email').max(255),
    password: z
      .string()
      .min(8, 'must be between 8 and 72 characters')
      .max(72, 'must be between 8 and 72 characters'),
    full_name: z
      .string()
      .trim()
      .min(2, 'must be between 2 and 150 characters')
      .max(150, 'must be between 2 and 150 characters')
      .optional(),
  })
  .strict();

export const LoginRequestSchema = z
  .object({
    email: z.string().trim().email('must be a valid email').max(255),
    password: z.string().min(1, 'must not be blank').max(72),
  })
  .strict();

export const ProductRequestSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(2, 'must be between 2 and 64 characters')
      .max(64, 'must be between 2 and 64 characters'),
    name: z
      .string()
      .trim()
      .min(2, 'must be between 2 and 255 characters')
      .max(255, 'must be between 2 and 255 characters'),
    category_id: z.string().uuid('must be a valid UUID'),
    min_stock_level: z
      .number()
      .int('must be an integer')
      .min(0, 'must be greater than or equal to 0')
      .max(1000000, 'must be less than or equal to 1000000'),
    unit_of_measure: z
      .string()
      .trim()
      .min(1, 'must not be blank')
      .max(20, 'must be at most 20 characters'),
  })
  .strict();

export const CreateAlertRequestSchema = z
  .object({
    product_id: z.string().uuid('must be a valid UUID'),
    current_qty: z
      .number()
      .int('must be an integer')
      .min(0, 'must be greater than or equal to 0')
      .max(1000000, 'must be less than or equal to 1000000'),
    observed_at: z
      .string()
      .datetime({ offset: true, message: 'must be a valid ISO 8601 datetime' })
      .optional(),
    reorder_by: z
      .string()
      .datetime({ offset: true, message: 'must be a valid ISO 8601 datetime' })
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.observed_at && data.reorder_by) {
      if (new Date(data.reorder_by).getTime() <= new Date(data.observed_at).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['reorder_by'],
          message: 'must be later than observed_at',
        });
      }
    }
  });

export const UuidParamSchema = z.object({
  id: z.string().uuid('must be a valid UUID'),
});

function queryIntSchema(defaultVal: number, min: number, max?: number) {
  let numSchema = z.number().int('must be an integer').min(min, `must be at least ${min}`);
  if (max !== undefined) {
    numSchema = numSchema.max(max, `must be at most ${max}`);
  }
  return z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (v === undefined || v === '') {
        return defaultVal;
      }
      const n = Number(v);
      if (!Number.isInteger(n)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'must be an integer' });
        return z.NEVER;
      }
      return n;
    })
    .pipe(numSchema);
}

export const ListQuerySchema = z.object({
  limit: queryIntSchema(20, 1, 100),
  offset: queryIntSchema(0, 0),
});

export interface UserResponse {
  id: string;
  email: string;
  full_name: string;
  role: string;
  created_at: string;
}

export interface ProductResponse {
  id: string;
  sku: string;
  name: string;
  category_id: string;
  min_stock_level: number;
  unit_of_measure: string;
  created_at: string;
}

export interface ProductListResponse {
  items: ProductResponse[];
  limit: number;
  offset: number;
}

export interface AlertResponse {
  id: string;
  product_id: string;
  current_qty: number;
  min_qty: number;
  status: string;
  created_by: string | null;
  created_at: string;
}

export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    full_name: user.fullName,
    role: user.roleCode ?? 'STOREKEEPER',
    created_at: user.createdAt.toISOString(),
  };
}

export function toProductResponse(product: Product): ProductResponse {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    category_id: product.categoryId,
    min_stock_level: product.minStockLevel,
    unit_of_measure: product.unitOfMeasure,
    created_at: product.createdAt.toISOString(),
  };
}

export function toAlertResponse(alert: ReorderAlert): AlertResponse {
  return {
    id: alert.id,
    product_id: alert.productId,
    current_qty: alert.currentQty,
    min_qty: alert.minQty,
    status: alert.status,
    created_by: alert.createdBy,
    created_at: alert.createdAt.toISOString(),
  };
}
