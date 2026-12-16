import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  ErrAlreadyExists,
  ErrConflict,
  ErrInvalidInput,
  ErrNotFound,
} from '../../domain/errors';
import { PostgresProductRepository } from './product.repo';
import { PostgresStockRepository } from './stock.repo';
import { PostgresUserRepository } from './user.repo';
import { PostgresWarehouseRepository } from './warehouse.repo';

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

function uniq(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

describe.skipIf(!TEST_DATABASE_URL)('Postgres repositories integration tests', () => {
  let pool: Pool;
  let userRepo: PostgresUserRepository;
  let warehouseRepo: PostgresWarehouseRepository;
  let productRepo: PostgresProductRepository;
  let stockRepo: PostgresStockRepository;
  const cleanups: Array<() => Promise<void>> = [];

  beforeAll(async () => {
    pool = new Pool({ connectionString: TEST_DATABASE_URL });
    await pool.query('SELECT 1');
    userRepo = new PostgresUserRepository(pool);
    warehouseRepo = new PostgresWarehouseRepository(pool);
    productRepo = new PostgresProductRepository(pool);
    stockRepo = new PostgresStockRepository(pool);
  });

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn().catch(() => undefined);
    }
  });

  afterAll(async () => {
    await pool.end();
  });

  async function ensureRoleId(): Promise<string> {
    const res = await pool.query<{ id: string }>(
      `INSERT INTO roles (code, name)
       VALUES ('STOREKEEPER', 'Storekeeper')
       ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`
    );
    return res.rows[0].id;
  }

  async function createCategory(name: string): Promise<string> {
    const res = await pool.query<{ id: string }>(
      `INSERT INTO categories (name) VALUES ($1) RETURNING id`,
      [name]
    );
    const id = res.rows[0].id;
    cleanups.push(async () => {
      await pool.query(`DELETE FROM categories WHERE id = $1`, [id]);
    });
    return id;
  }

  it('creates, reads, updates and deletes a warehouse', async () => {
    const name = uniq('wh');
    const created = await warehouseRepo.create({
      name,
      address: 'Moscow, Lenina 1',
      isActive: true,
    });
    cleanups.push(async () => {
      await warehouseRepo.delete(created.id);
    });

    expect(created.id).toBeTruthy();
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.name).toBe(name);

    const fetched = await warehouseRepo.getById(created.id);
    expect(fetched.id).toBe(created.id);
    expect(fetched.address).toBe('Moscow, Lenina 1');

    const updated = await warehouseRepo.update({
      id: created.id,
      name: `${name}-upd`,
      address: 'Moscow, Tverskaya 5',
      isActive: false,
    });
    expect(updated.name).toBe(`${name}-upd`);
    expect(updated.isActive).toBe(false);

    await warehouseRepo.delete(created.id);
    await expect(warehouseRepo.getById(created.id)).rejects.toBeInstanceOf(ErrNotFound);
  });

  it('returns ErrNotFound for missing UUID and ErrInvalidInput for malformed UUID', async () => {
    await expect(
      warehouseRepo.getById('00000000-0000-0000-0000-000000000000')
    ).rejects.toBeInstanceOf(ErrNotFound);

    await expect(warehouseRepo.getById('invalid-uuid')).rejects.toBeInstanceOf(
      ErrInvalidInput
    );
  });

  it('returns ErrAlreadyExists when creating a warehouse with duplicate name', async () => {
    const name = uniq('dup-wh');
    const first = await warehouseRepo.create({ name, address: 'Addr 1' });
    cleanups.push(async () => {
      await warehouseRepo.delete(first.id);
    });

    await expect(
      warehouseRepo.create({ name, address: 'Addr 2' })
    ).rejects.toBeInstanceOf(ErrAlreadyExists);
  });

  it('paginates products and protects sortBy with whitelist', async () => {
    const categoryId = await createCategory(uniq('cat'));

    for (let i = 0; i < 3; i++) {
      const p = await productRepo.create({
        sku: uniq(`SKU-${i}`),
        name: `Product ${i}`,
        categoryId,
        minStockLevel: 5,
        unitOfMeasure: 'pcs',
      });
      cleanups.push(async () => {
        await productRepo.delete(p.id);
      });
    }

    const page1 = await productRepo.list(2, 0, 'name');
    expect(page1.length).toBeLessThanOrEqual(2);
    expect(page1.length).toBe(2);

    const safeList = await productRepo.list(2, 0, 'name; DROP TABLE products--');
    expect(safeList.length).toBe(2);
  });

  it('hides passwordHash in JSON and rejects SQL injection in getByEmail', async () => {
    const roleId = await ensureRoleId();
    const email = `${uniq('user')}@example.com`;
    const user = await userRepo.create({
      email,
      passwordHash: 'super-secret-hash',
      fullName: 'Ivan Ivanov',
      roleId,
    });
    cleanups.push(async () => {
      await userRepo.delete(user.id);
    });

    const serialized = JSON.stringify(user);
    expect(serialized).not.toContain('super-secret-hash');
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('password_hash');

    await expect(userRepo.getByEmail("' OR '1'='1")).rejects.toBeInstanceOf(
      ErrNotFound
    );
  });

  it('returns ErrConflict when deleting warehouse referenced by stock items', async () => {
    const categoryId = await createCategory(uniq('cat-fk'));
    const warehouse = await warehouseRepo.create({
      name: uniq('wh-fk'),
      address: 'Addr FK',
    });
    cleanups.push(async () => {
      await warehouseRepo.delete(warehouse.id);
    });

    const product = await productRepo.create({
      sku: uniq('SKU-FK'),
      name: 'Drill',
      categoryId,
      minStockLevel: 2,
      unitOfMeasure: 'pcs',
    });
    cleanups.push(async () => {
      await productRepo.delete(product.id);
    });

    const stockItem = await stockRepo.createItem({
      productId: product.id,
      warehouseId: warehouse.id,
      quantity: 10,
      binLocation: 'A-01-01',
    });
    cleanups.push(async () => {
      await stockRepo.deleteItem(stockItem.id);
    });

    await expect(warehouseRepo.delete(warehouse.id)).rejects.toBeInstanceOf(ErrConflict);
  });

  it('issues stock inside transaction and rejects insufficient balance', async () => {
    const roleId = await ensureRoleId();
    const categoryId = await createCategory(uniq('cat-tx'));
    const user = await userRepo.create({
      email: `${uniq('tx-user')}@example.com`,
      passwordHash: 'hash',
      fullName: 'Storekeeper',
      roleId,
    });
    cleanups.push(async () => {
      await userRepo.delete(user.id);
    });

    const warehouse = await warehouseRepo.create({
      name: uniq('wh-tx'),
      address: 'Addr TX',
    });
    cleanups.push(async () => {
      await warehouseRepo.delete(warehouse.id);
    });

    const product = await productRepo.create({
      sku: uniq('SKU-TX'),
      name: 'Hammer',
      categoryId,
      minStockLevel: 3,
      unitOfMeasure: 'pcs',
    });
    cleanups.push(async () => {
      await productRepo.delete(product.id);
    });

    const item = await stockRepo.createItem({
      productId: product.id,
      warehouseId: warehouse.id,
      quantity: 5,
      binLocation: 'B-02-03',
    });
    cleanups.push(async () => {
      await stockRepo.deleteItem(item.id);
    });

    const tx = await stockRepo.issueStock({
      productId: product.id,
      warehouseId: warehouse.id,
      userId: user.id,
      binLocation: 'B-02-03',
      quantity: 3,
    });
    cleanups.push(async () => {
      await pool.query(`DELETE FROM stock_transactions WHERE id = $1`, [tx.id]);
    });

    expect(tx.txType).toBe('ISSUE');
    expect(tx.quantity).toBe(3);

    const afterIssue = await stockRepo.getItemById(item.id);
    expect(afterIssue.quantity).toBe(2);

    await expect(
      stockRepo.issueStock({
        productId: product.id,
        warehouseId: warehouse.id,
        userId: user.id,
        binLocation: 'B-02-03',
        quantity: 10,
      })
    ).rejects.toBeInstanceOf(ErrConflict);

    const afterFailed = await stockRepo.getItemById(item.id);
    expect(afterFailed.quantity).toBe(2);
  });

  it('prevents negative stock under concurrent issueStock calls via FOR UPDATE', async () => {
    const roleId = await ensureRoleId();
    const categoryId = await createCategory(uniq('cat-conc'));
    const user = await userRepo.create({
      email: `${uniq('conc-user')}@example.com`,
      passwordHash: 'hash',
      fullName: 'Storekeeper',
      roleId,
    });
    cleanups.push(async () => {
      await userRepo.delete(user.id);
    });

    const warehouse = await warehouseRepo.create({
      name: uniq('wh-conc'),
      address: 'Addr Conc',
    });
    cleanups.push(async () => {
      await warehouseRepo.delete(warehouse.id);
    });

    const product = await productRepo.create({
      sku: uniq('SKU-CONC'),
      name: 'Saw',
      categoryId,
      minStockLevel: 1,
      unitOfMeasure: 'pcs',
    });
    cleanups.push(async () => {
      await productRepo.delete(product.id);
    });

    const item = await stockRepo.createItem({
      productId: product.id,
      warehouseId: warehouse.id,
      quantity: 5,
      binLocation: 'C-01-01',
    });
    cleanups.push(async () => {
      await pool.query(
        `DELETE FROM stock_transactions WHERE product_id = $1 AND warehouse_id = $2`,
        [product.id, warehouse.id]
      );
      await stockRepo.deleteItem(item.id);
    });

    const results = await Promise.allSettled([
      stockRepo.issueStock({
        productId: product.id,
        warehouseId: warehouse.id,
        userId: user.id,
        binLocation: 'C-01-01',
        quantity: 4,
      }),
      stockRepo.issueStock({
        productId: product.id,
        warehouseId: warehouse.id,
        userId: user.id,
        binLocation: 'C-01-01',
        quantity: 4,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    if (rejected[0].status === 'rejected') {
      expect(rejected[0].reason).toBeInstanceOf(ErrConflict);
    }

    const finalItem = await stockRepo.getItemById(item.id);
    expect(finalItem.quantity).toBe(1);
  });
});
