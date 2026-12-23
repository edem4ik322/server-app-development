import { AlertStatus, CreateAlertRecordInput, ReorderAlert } from '../../domain/alert';
import { ErrNotFound } from '../../domain/errors';
import { AlertRepository } from '../repository';
import { DBTX, mapPgError } from './db';

interface AlertRow {
  id: string;
  product_id: string;
  current_qty: number;
  min_qty: number;
  status: AlertStatus;
  created_by: string | null;
  created_at: Date;
}

function toDomainAlert(row: AlertRow): ReorderAlert {
  return {
    id: row.id,
    productId: row.product_id,
    currentQty: row.current_qty,
    minQty: row.min_qty,
    status: row.status,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export class PostgresAlertRepository implements AlertRepository {
  constructor(private readonly db: DBTX) {}

  async create(input: CreateAlertRecordInput): Promise<ReorderAlert> {
    const q = `
      INSERT INTO reorder_alerts (product_id, current_qty, min_qty, status, created_by)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, product_id, current_qty, min_qty, status, created_by, created_at
    `;
    try {
      const res = await this.db.query<AlertRow>(q, [
        input.productId,
        input.currentQty,
        input.minQty,
        input.status,
        input.createdBy,
      ]);
      return toDomainAlert(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getById(id: string): Promise<ReorderAlert> {
    const q = `
      SELECT id, product_id, current_qty, min_qty, status, created_by, created_at
      FROM reorder_alerts
      WHERE id = $1
    `;
    try {
      const res = await this.db.query<AlertRow>(q, [id]);
      if (res.rows.length === 0) {
        throw new ErrNotFound('alert not found');
      }
      return toDomainAlert(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async hasActiveByProductId(productId: string): Promise<boolean> {
    const q = `
      SELECT 1
      FROM reorder_alerts
      WHERE product_id = $1 AND status <> 'RESOLVED'
      LIMIT 1
    `;
    try {
      const res = await this.db.query(q, [productId]);
      return res.rows.length > 0;
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async updateStatus(id: string, status: AlertStatus): Promise<ReorderAlert> {
    const q = `
      UPDATE reorder_alerts
      SET status = $1
      WHERE id = $2
      RETURNING id, product_id, current_qty, min_qty, status, created_by, created_at
    `;
    try {
      const res = await this.db.query<AlertRow>(q, [status, id]);
      if ((res.rowCount ?? 0) === 0) {
        throw new ErrNotFound('alert not found');
      }
      return toDomainAlert(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }
}
