import { ErrNotFound } from '../../domain/errors';
import {
  CreateWarehouseInput,
  UpdateWarehouseInput,
  Warehouse,
} from '../../domain/warehouse';
import { WarehouseRepository } from '../repository';
import { DBTX, mapPgError, normalizePagination } from './db';

interface WarehouseRow {
  id: string;
  name: string;
  address: string;
  is_active: boolean;
  created_at: Date;
}

const ALLOWED_WAREHOUSE_SORT: Record<string, string> = {
  created_at: 'created_at DESC, id ASC',
  name: 'name ASC, id ASC',
};

function toDomainWarehouse(row: WarehouseRow): Warehouse {
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

export class PostgresWarehouseRepository implements WarehouseRepository {
  constructor(private readonly db: DBTX) {}

  async create(input: CreateWarehouseInput): Promise<Warehouse> {
    const q = `
      INSERT INTO warehouses (name, address, is_active)
      VALUES ($1, $2, $3)
      RETURNING id, name, address, is_active, created_at
    `;
    try {
      const res = await this.db.query<WarehouseRow>(q, [
        input.name,
        input.address,
        input.isActive ?? true,
      ]);
      return toDomainWarehouse(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getById(id: string): Promise<Warehouse> {
    const q = `
      SELECT id, name, address, is_active, created_at
      FROM warehouses
      WHERE id = $1
    `;
    try {
      const res = await this.db.query<WarehouseRow>(q, [id]);
      if (res.rows.length === 0) {
        throw new ErrNotFound('warehouse not found');
      }
      return toDomainWarehouse(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async list(limit: number, offset: number, sortBy = 'created_at'): Promise<Warehouse[]> {
    const page = normalizePagination(limit, offset);
    const orderBy = Object.hasOwn(ALLOWED_WAREHOUSE_SORT, sortBy)
      ? ALLOWED_WAREHOUSE_SORT[sortBy]
      : ALLOWED_WAREHOUSE_SORT.created_at;
    const q = `
      SELECT id, name, address, is_active, created_at
      FROM warehouses
      ORDER BY ${orderBy}
      LIMIT $1 OFFSET $2
    `;
    try {
      const res = await this.db.query<WarehouseRow>(q, [page.limit, page.offset]);
      return res.rows.map(toDomainWarehouse);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async update(input: UpdateWarehouseInput): Promise<Warehouse> {
    const q = `
      UPDATE warehouses
      SET name = $1, address = $2, is_active = $3
      WHERE id = $4
      RETURNING id, name, address, is_active, created_at
    `;
    try {
      const res = await this.db.query<WarehouseRow>(q, [
        input.name,
        input.address,
        input.isActive,
        input.id,
      ]);
      if ((res.rowCount ?? 0) === 0) {
        throw new ErrNotFound('warehouse not found');
      }
      return toDomainWarehouse(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async delete(id: string): Promise<void> {
    const q = `DELETE FROM warehouses WHERE id = $1`;
    try {
      const res = await this.db.query(q, [id]);
      if ((res.rowCount ?? 0) === 0) {
        throw new ErrNotFound('warehouse not found');
      }
    } catch (err) {
      throw mapPgError(err);
    }
  }
}
