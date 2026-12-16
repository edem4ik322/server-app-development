import { Pool } from 'pg';
import { ErrConflict, ErrInvalidInput, ErrNotFound } from '../../domain/errors';
import {
  CreateStockItemInput,
  IssueStockInput,
  StockItem,
  StockTransaction,
  StockTxType,
} from '../../domain/stock';
import { StockRepository } from '../repository';
import { mapPgError, normalizePagination, withTx } from './db';

interface StockItemRow {
  id: string;
  product_id: string;
  warehouse_id: string;
  quantity: number;
  bin_location: string;
  updated_at: Date;
}

interface StockTransactionRow {
  id: string;
  product_id: string;
  warehouse_id: string;
  user_id: string;
  tx_type: StockTxType;
  quantity: number;
  created_at: Date;
}

function toDomainStockItem(row: StockItemRow): StockItem {
  return {
    id: row.id,
    productId: row.product_id,
    warehouseId: row.warehouse_id,
    quantity: row.quantity,
    binLocation: row.bin_location,
    updatedAt: row.updated_at,
  };
}

function toDomainStockTransaction(row: StockTransactionRow): StockTransaction {
  return {
    id: row.id,
    productId: row.product_id,
    warehouseId: row.warehouse_id,
    userId: row.user_id,
    txType: row.tx_type,
    quantity: row.quantity,
    createdAt: row.created_at,
  };
}

export class PostgresStockRepository implements StockRepository {
  constructor(private readonly pool: Pool) {}

  async createItem(input: CreateStockItemInput): Promise<StockItem> {
    const q = `
      INSERT INTO stock_items (product_id, warehouse_id, quantity, bin_location)
      VALUES ($1, $2, $3, $4)
      RETURNING id, product_id, warehouse_id, quantity, bin_location, updated_at
    `;
    try {
      const res = await this.pool.query<StockItemRow>(q, [
        input.productId,
        input.warehouseId,
        input.quantity,
        input.binLocation,
      ]);
      return toDomainStockItem(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getItemById(id: string): Promise<StockItem> {
    const q = `
      SELECT id, product_id, warehouse_id, quantity, bin_location, updated_at
      FROM stock_items
      WHERE id = $1
    `;
    try {
      const res = await this.pool.query<StockItemRow>(q, [id]);
      if (res.rows.length === 0) {
        throw new ErrNotFound('stock item not found');
      }
      return toDomainStockItem(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async listItemsByWarehouse(
    warehouseId: string,
    limit: number,
    offset: number
  ): Promise<StockItem[]> {
    const page = normalizePagination(limit, offset);
    const q = `
      SELECT id, product_id, warehouse_id, quantity, bin_location, updated_at
      FROM stock_items
      WHERE warehouse_id = $1
      ORDER BY updated_at DESC, id ASC
      LIMIT $2 OFFSET $3
    `;
    try {
      const res = await this.pool.query<StockItemRow>(q, [
        warehouseId,
        page.limit,
        page.offset,
      ]);
      return res.rows.map(toDomainStockItem);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async deleteItem(id: string): Promise<void> {
    const q = `DELETE FROM stock_items WHERE id = $1`;
    try {
      const res = await this.pool.query(q, [id]);
      if ((res.rowCount ?? 0) === 0) {
        throw new ErrNotFound('stock item not found');
      }
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async issueStock(input: IssueStockInput): Promise<StockTransaction> {
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      throw new ErrInvalidInput('issue quantity must be a positive integer');
    }

    try {
      return await withTx(this.pool, async (tx) => {
        const lockQuery = `
          SELECT id, quantity
          FROM stock_items
          WHERE product_id = $1 AND warehouse_id = $2 AND bin_location = $3
          FOR UPDATE
        `;
        const lockRes = await tx.query<{ id: string; quantity: number }>(lockQuery, [
          input.productId,
          input.warehouseId,
          input.binLocation,
        ]);

        if (lockRes.rows.length === 0) {
          throw new ErrNotFound('stock item not found');
        }

        const item = lockRes.rows[0];
        if (item.quantity < input.quantity) {
          throw new ErrConflict('insufficient stock quantity');
        }

        await tx.query(
          `UPDATE stock_items SET quantity = quantity - $1, updated_at = now() WHERE id = $2`,
          [input.quantity, item.id]
        );

        const txQuery = `
          INSERT INTO stock_transactions (product_id, warehouse_id, user_id, tx_type, quantity)
          VALUES ($1, $2, $3, 'ISSUE', $4)
          RETURNING id, product_id, warehouse_id, user_id, tx_type, quantity, created_at
        `;
        const txRes = await tx.query<StockTransactionRow>(txQuery, [
          input.productId,
          input.warehouseId,
          input.userId,
          input.quantity,
        ]);

        return toDomainStockTransaction(txRes.rows[0]);
      });
    } catch (err) {
      throw mapPgError(err);
    }
  }
}
