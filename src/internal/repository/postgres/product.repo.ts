import { ErrNotFound } from '../../domain/errors';
import {
  CreateProductInput,
  Product,
  UpdateProductInput,
} from '../../domain/product';
import { ProductRepository } from '../repository';
import { DBTX, mapPgError, normalizePagination } from './db';

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  category_id: string;
  min_stock_level: number;
  unit_of_measure: string;
  created_at: Date;
}

const ALLOWED_PRODUCT_SORT: Record<string, string> = {
  created_at: 'created_at DESC, id ASC',
  name: 'name ASC, id ASC',
  sku: 'sku ASC, id ASC',
};

function toDomainProduct(row: ProductRow): Product {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    categoryId: row.category_id,
    minStockLevel: row.min_stock_level,
    unitOfMeasure: row.unit_of_measure,
    createdAt: row.created_at,
  };
}

export class PostgresProductRepository implements ProductRepository {
  constructor(private readonly db: DBTX) {}

  async create(input: CreateProductInput): Promise<Product> {
    const q = `
      INSERT INTO products (sku, name, category_id, min_stock_level, unit_of_measure)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, sku, name, category_id, min_stock_level, unit_of_measure, created_at
    `;
    try {
      const res = await this.db.query<ProductRow>(q, [
        input.sku,
        input.name,
        input.categoryId,
        input.minStockLevel,
        input.unitOfMeasure,
      ]);
      return toDomainProduct(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getById(id: string): Promise<Product> {
    const q = `
      SELECT id, sku, name, category_id, min_stock_level, unit_of_measure, created_at
      FROM products
      WHERE id = $1
    `;
    try {
      const res = await this.db.query<ProductRow>(q, [id]);
      if (res.rows.length === 0) {
        throw new ErrNotFound('product not found');
      }
      return toDomainProduct(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getBySku(sku: string): Promise<Product> {
    const q = `
      SELECT id, sku, name, category_id, min_stock_level, unit_of_measure, created_at
      FROM products
      WHERE sku = $1
    `;
    try {
      const res = await this.db.query<ProductRow>(q, [sku]);
      if (res.rows.length === 0) {
        throw new ErrNotFound('product not found');
      }
      return toDomainProduct(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async list(limit: number, offset: number, sortBy = 'created_at'): Promise<Product[]> {
    const page = normalizePagination(limit, offset);
    const orderBy = Object.hasOwn(ALLOWED_PRODUCT_SORT, sortBy)
      ? ALLOWED_PRODUCT_SORT[sortBy]
      : ALLOWED_PRODUCT_SORT.created_at;
    const q = `
      SELECT id, sku, name, category_id, min_stock_level, unit_of_measure, created_at
      FROM products
      ORDER BY ${orderBy}
      LIMIT $1 OFFSET $2
    `;
    try {
      const res = await this.db.query<ProductRow>(q, [page.limit, page.offset]);
      return res.rows.map(toDomainProduct);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async update(input: UpdateProductInput): Promise<Product> {
    const q = `
      UPDATE products
      SET sku = $1, name = $2, category_id = $3, min_stock_level = $4, unit_of_measure = $5
      WHERE id = $6
      RETURNING id, sku, name, category_id, min_stock_level, unit_of_measure, created_at
    `;
    try {
      const res = await this.db.query<ProductRow>(q, [
        input.sku,
        input.name,
        input.categoryId,
        input.minStockLevel,
        input.unitOfMeasure,
        input.id,
      ]);
      if ((res.rowCount ?? 0) === 0) {
        throw new ErrNotFound('product not found');
      }
      return toDomainProduct(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async delete(id: string): Promise<void> {
    const q = `DELETE FROM products WHERE id = $1`;
    try {
      const res = await this.db.query(q, [id]);
      if ((res.rowCount ?? 0) === 0) {
        throw new ErrNotFound('product not found');
      }
    } catch (err) {
      throw mapPgError(err);
    }
  }
}
