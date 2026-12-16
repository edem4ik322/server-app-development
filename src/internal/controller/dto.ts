import { ReorderAlert } from '../domain/alert';
import { ErrInvalidInput } from '../domain/errors';
import { CreateProductInput, Product } from '../domain/product';
import { CreateAlertInput } from '../service/alert.service';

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
  created_at: string;
}

export interface ErrorResponse {
  code: string;
  message: string;
  timestamp: string;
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
    created_at: alert.createdAt.toISOString(),
  };
}

export function parseProductBody(body: unknown): CreateProductInput {
  if (typeof body !== 'object' || body === null) {
    throw new ErrInvalidInput('request body must be a JSON object');
  }
  const b = body as Record<string, unknown>;

  if (typeof b.sku !== 'string') {
    throw new ErrInvalidInput('sku must be a string');
  }
  if (typeof b.name !== 'string') {
    throw new ErrInvalidInput('name must be a string');
  }
  if (typeof b.category_id !== 'string') {
    throw new ErrInvalidInput('category_id must be a string');
  }
  if (typeof b.unit_of_measure !== 'string') {
    throw new ErrInvalidInput('unit_of_measure must be a string');
  }
  if (typeof b.min_stock_level !== 'number' || Number.isNaN(b.min_stock_level)) {
    throw new ErrInvalidInput('min_stock_level must be a number');
  }

  return {
    sku: b.sku,
    name: b.name,
    categoryId: b.category_id,
    minStockLevel: b.min_stock_level,
    unitOfMeasure: b.unit_of_measure,
  };
}

export function parseAlertBody(body: unknown): CreateAlertInput {
  if (typeof body !== 'object' || body === null) {
    throw new ErrInvalidInput('request body must be a JSON object');
  }
  const b = body as Record<string, unknown>;

  if (typeof b.product_id !== 'string') {
    throw new ErrInvalidInput('product_id must be a string');
  }
  if (typeof b.current_qty !== 'number' || Number.isNaN(b.current_qty)) {
    throw new ErrInvalidInput('current_qty must be a number');
  }

  let observedAt: Date | undefined;
  if (b.observed_at !== undefined) {
    if (typeof b.observed_at !== 'string') {
      throw new ErrInvalidInput('observed_at must be an ISO date string');
    }
    observedAt = new Date(b.observed_at);
  }

  return {
    productId: b.product_id,
    currentQty: b.current_qty,
    observedAt,
  };
}

export function parseQueryInt(raw: unknown, fallback: number): number {
  if (raw === undefined || raw === '') {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed)) {
    throw new ErrInvalidInput('query parameter must be an integer');
  }
  return parsed;
}
