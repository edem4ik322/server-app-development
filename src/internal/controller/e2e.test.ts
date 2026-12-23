import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AppConfig } from '../config/config';
import { HealthRepository } from '../repository/health.repository';
import { PostgresAlertRepository } from '../repository/postgres/alert.repo';
import { PostgresProductRepository } from '../repository/postgres/product.repo';
import { PostgresUserRepository } from '../repository/postgres/user.repo';
import { DefaultAlertService } from '../service/alert.service';
import { DefaultAuthService } from '../service/auth.service';
import { SystemClock } from '../service/clock';
import { HealthService } from '../service/health.service';
import { HmacJwtProvider } from '../service/jwt.provider';
import { DefaultProductService } from '../service/product.service';
import { createApp } from './app';

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

function uniq(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

describe.skipIf(!TEST_DATABASE_URL)('End-to-End WMS API scenario', () => {
  let pool: Pool;
  const cleanups: Array<() => Promise<void>> = [];

  beforeAll(async () => {
    pool = new Pool({ connectionString: TEST_DATABASE_URL });
    await pool.query('SELECT 1');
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

  it('runs full lifecycle: register -> login -> create -> list/get -> conflict -> resolve -> delete', async () => {
    const config: AppConfig = {
      appName: 'WMS Inventory Management API',
      appEnv: 'test',
      appVersion: '1.0.0',
      port: 8080,
      dbHost: 'localhost',
      dbPort: 5432,
      dbUser: 'wms_user',
      dbPassword: 'wms_password',
      dbName: 'wms_test',
      dbMaxConns: 5,
      jwtSecret: 'e2e-test-secret-key',
      jwtTtlSeconds: 3600,
    };

    const jwtProvider = new HmacJwtProvider(config.jwtSecret, config.jwtTtlSeconds);
    const healthRepo = new HealthRepository(pool);
    const userRepo = new PostgresUserRepository(pool);
    const productRepo = new PostgresProductRepository(pool);
    const alertRepo = new PostgresAlertRepository(pool);

    const app = createApp({
      healthService: new HealthService(config, healthRepo),
      authService: new DefaultAuthService(userRepo, jwtProvider),
      productService: new DefaultProductService(productRepo),
      alertService: new DefaultAlertService(alertRepo, productRepo, new SystemClock()),
      jwtProvider,
    });

    const catRes = await pool.query<{ id: string }>(
      `INSERT INTO categories (name) VALUES ($1) RETURNING id`,
      [uniq('e2e-cat')]
    );
    const categoryId = catRes.rows[0].id;
    cleanups.push(async () => {
      await pool.query(`DELETE FROM categories WHERE id = $1`, [categoryId]);
    });

    const userEmail = `${uniq('user')}@warehouse.ru`;
    const adminEmail = `${uniq('admin')}@warehouse.ru`;

    const regUser = await request(app).post('/api/v1/auth/register').send({
      email: userEmail,
      password: 'Password123!',
      full_name: 'E2E User',
    });
    expect(regUser.status).toBe(201);
    const userId = regUser.body.id as string;
    cleanups.push(async () => {
      await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
    });

    const regAdmin = await request(app).post('/api/v1/auth/register').send({
      email: adminEmail,
      password: 'Password123!',
      full_name: 'E2E Admin',
    });
    expect(regAdmin.status).toBe(201);
    const adminId = regAdmin.body.id as string;
    cleanups.push(async () => {
      await pool.query(`DELETE FROM users WHERE id = $1`, [adminId]);
    });

    await pool.query(
      `UPDATE users SET role_id = (SELECT id FROM roles WHERE code = 'ADMIN') WHERE id = $1`,
      [adminId]
    );

    const userLogin = await request(app).post('/api/v1/auth/login').send({
      email: userEmail,
      password: 'Password123!',
    });
    expect(userLogin.status).toBe(200);
    const userToken = userLogin.body.accessToken as string;

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: adminEmail,
      password: 'Password123!',
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.accessToken as string;

    const createProductRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: uniq('E2E-SKU'),
        name: 'E2E Drill',
        category_id: categoryId,
        min_stock_level: 10,
        unit_of_measure: 'pcs',
      });
    expect(createProductRes.status).toBe(201);
    const productId = createProductRes.body.id as string;
    cleanups.push(async () => {
      await pool.query(`DELETE FROM products WHERE id = $1`, [productId]);
    });

    const getProductRes = await request(app)
      .get(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(getProductRes.status).toBe(200);
    expect(getProductRes.body.id).toBe(productId);

    const listProductsRes = await request(app)
      .get('/api/v1/products?limit=10&offset=0')
      .set('Authorization', `Bearer ${userToken}`);
    expect(listProductsRes.status).toBe(200);
    expect(
      listProductsRes.body.items.some((p: { id: string }) => p.id === productId)
    ).toBe(true);

    const invalidAlertRes = await request(app)
      .post('/api/v1/alerts')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        product_id: productId,
        current_qty: 20,
      });
    expect(invalidAlertRes.status).toBe(400);
    expect(invalidAlertRes.body.error.code).toBe('INVALID_INPUT');

    const createAlertRes = await request(app)
      .post('/api/v1/alerts')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        product_id: productId,
        current_qty: 3,
      });
    expect(createAlertRes.status).toBe(201);
    const alertId = createAlertRes.body.id as string;

    const duplicateAlertRes = await request(app)
      .post('/api/v1/alerts')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        product_id: productId,
        current_qty: 2,
      });
    expect(duplicateAlertRes.status).toBe(409);
    expect(duplicateAlertRes.body.error.code).toBe('CONFLICT');

    const resolveAlertRes = await request(app)
      .post(`/api/v1/alerts/${alertId}/resolve`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(resolveAlertRes.status).toBe(200);
    expect(resolveAlertRes.body.status).toBe('RESOLVED');

    const deleteProductRes = await request(app)
      .delete(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteProductRes.status).toBe(204);

    const getDeletedRes = await request(app)
      .get(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(getDeletedRes.status).toBe(404);
  });
});
