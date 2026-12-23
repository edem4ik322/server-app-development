import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { ReorderAlert } from '../domain/alert';
import { ErrAlreadyExists, ErrNotFound } from '../domain/errors';
import { Product } from '../domain/product';
import { User } from '../domain/user';
import {
  AlertRepository,
  ProductRepository,
  UserRepository,
} from '../repository/repository';
import { DefaultAlertService } from '../service/alert.service';
import { DefaultAuthService } from '../service/auth.service';
import { SystemClock } from '../service/clock';
import { IHealthService } from '../service/health.service';
import { HmacJwtProvider } from '../service/jwt.provider';
import { DefaultProductService } from '../service/product.service';
import { createApp } from './app';

function buildTestApp(options?: {
  users?: User[];
  alerts?: ReorderAlert[];
  products?: Product[];
}) {
  const jwtProvider = new HmacJwtProvider('unit-test-jwt-secret', 3600);
  const storedUsers = [...(options?.users ?? [])];
  const storedAlerts = [...(options?.alerts ?? [])];
  const storedProducts = [...(options?.products ?? [])];

  const userRepo: UserRepository = {
    create: vi.fn(),
    createWithRoleCode: vi.fn(async (input) => {
      if (storedUsers.some((u) => u.email === input.email)) {
        throw new ErrAlreadyExists('record already exists');
      }
      const user = new User({
        id: '11111111-1111-1111-1111-111111111111',
        email: input.email,
        passwordHash: input.passwordHash,
        fullName: input.fullName,
        roleId: 'role-storekeeper',
        roleCode: input.roleCode,
        createdAt: new Date('2026-12-16T10:00:00Z'),
      });
      storedUsers.push(user);
      return user;
    }),
    getById: vi.fn(),
    getByEmail: vi.fn(async (email) => {
      const found = storedUsers.find((u) => u.email === email);
      if (!found) {
        throw new ErrNotFound('user not found');
      }
      return found;
    }),
    list: vi.fn(async () => storedUsers),
    delete: vi.fn(),
  };

  const productRepo: ProductRepository = {
    create: vi.fn(async (input) => ({
      ...input,
      id: '22222222-2222-2222-2222-222222222222',
      createdAt: new Date('2026-12-16T10:00:00Z'),
    })),
    getById: vi.fn(async (id) => {
      const found = storedProducts.find((p) => p.id === id);
      if (!found) {
        throw new ErrNotFound('product not found');
      }
      return found;
    }),
    getBySku: vi.fn(),
    list: vi.fn(async () => storedProducts),
    update: vi.fn(),
    delete: vi.fn(),
  };

  const alertRepo: AlertRepository = {
    create: vi.fn(),
    getById: vi.fn(async (id) => {
      const found = storedAlerts.find((a) => a.id === id);
      if (!found) {
        throw new ErrNotFound('alert not found');
      }
      return found;
    }),
    hasActiveByProductId: vi.fn(async () => false),
    updateStatus: vi.fn(async (id, status) => {
      const found = storedAlerts.find((a) => a.id === id)!;
      return { ...found, status };
    }),
  };

  const healthService: IHealthService = {
    getHealth: vi.fn(async () => ({
      status: 'UP' as const,
      db: 'UP' as const,
      app_name: 'WMS API',
      version: '1.0.0',
      environment: 'test',
      timestamp: '2026-12-16T12:00:00Z',
    })),
  };

  const authService = new DefaultAuthService(userRepo, jwtProvider);
  const productService = new DefaultProductService(productRepo);
  const alertService = new DefaultAlertService(alertRepo, productRepo, new SystemClock());

  const app = createApp({
    healthService,
    authService,
    productService,
    alertService,
    jwtProvider,
  });

  return { app, jwtProvider };
}

describe('Authentication and RBAC security tests', () => {
  it('registers user without returning password and rejects duplicate email with 409', async () => {
    const { app } = buildTestApp();

    const first = await request(app).post('/api/v1/auth/register').send({
      email: 'ivanov@warehouse.ru',
      password: 'Password123!',
      full_name: 'Ivan Ivanov',
    });

    expect(first.status).toBe(201);
    expect(first.body.email).toBe('ivanov@warehouse.ru');
    expect(first.body.role).toBe('STOREKEEPER');
    expect(first.body.password).toBeUndefined();
    expect(first.body.passwordHash).toBeUndefined();
    expect(first.body.password_hash).toBeUndefined();

    const dup = await request(app).post('/api/v1/auth/register').send({
      email: 'ivanov@warehouse.ru',
      password: 'Password123!',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
  });

  it('logs in with valid credentials and returns 401 with generic message on wrong password', async () => {
    const passwordHash = await bcrypt.hash('StrongPass123', 4);
    const { app } = buildTestApp({
      users: [
        new User({
          id: '11111111-1111-1111-1111-111111111111',
          email: 'user@warehouse.ru',
          passwordHash,
          fullName: 'Storekeeper',
          roleId: 'role-1',
          roleCode: 'STOREKEEPER',
          createdAt: new Date(),
        }),
      ],
    });

    const okRes = await request(app).post('/api/v1/auth/login').send({
      email: 'user@warehouse.ru',
      password: 'StrongPass123',
    });

    expect(okRes.status).toBe(200);
    expect(okRes.body.accessToken).toBeTruthy();
    expect(okRes.body.tokenType).toBe('Bearer');

    const badPassRes = await request(app).post('/api/v1/auth/login').send({
      email: 'user@warehouse.ru',
      password: 'WrongPassword',
    });

    expect(badPassRes.status).toBe(401);
    expect(badPassRes.body.error.code).toBe('UNAUTHORIZED');
    expect(badPassRes.body.error.message).toBe('invalid email or password');
  });

  it('returns 401 UNAUTHORIZED without token or with malformed token', async () => {
    const { app } = buildTestApp();

    const noTokenRes = await request(app).get('/api/v1/products');
    expect(noTokenRes.status).toBe(401);
    expect(noTokenRes.body.error.code).toBe('UNAUTHORIZED');

    const badTokenRes = await request(app)
      .get('/api/v1/products')
      .set('Authorization', 'Bearer invalid.token');
    expect(badTokenRes.status).toBe(401);
    expect(badTokenRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('forbids STOREKEEPER from creating products (403) and allows ADMIN (201)', async () => {
    const { app, jwtProvider } = buildTestApp();
    const userToken = jwtProvider.generateToken(
      '11111111-1111-1111-1111-111111111111',
      'STOREKEEPER'
    );
    const adminToken = jwtProvider.generateToken(
      '99999999-9999-9999-9999-999999999999',
      'ADMIN'
    );

    const payload = {
      sku: 'SKU-900',
      name: 'Drill',
      category_id: '33333333-3333-3333-3333-333333333333',
      min_stock_level: 10,
      unit_of_measure: 'pcs',
    };

    const userRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${userToken}`)
      .send(payload);
    expect(userRes.status).toBe(403);
    expect(userRes.body.error.code).toBe('FORBIDDEN');

    const adminRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload);
    expect(adminRes.status).toBe(201);
  });

  it('enforces resource ownership on alerts: 403 for another STOREKEEPER, 200 for owner and ADMIN', async () => {
    const ownerId = '11111111-1111-1111-1111-111111111111';
    const otherId = '22222222-2222-2222-2222-222222222222';
    const adminId = '99999999-9999-9999-9999-999999999999';
    const alertId = '44444444-4444-4444-4444-444444444444';

    const { app, jwtProvider } = buildTestApp({
      alerts: [
        {
          id: alertId,
          productId: '55555555-5555-5555-5555-555555555555',
          currentQty: 2,
          minQty: 10,
          status: 'NEW',
          createdBy: ownerId,
          createdAt: new Date('2026-12-16T10:00:00Z'),
        },
      ],
    });

    const ownerToken = jwtProvider.generateToken(ownerId, 'STOREKEEPER');
    const otherToken = jwtProvider.generateToken(otherId, 'STOREKEEPER');
    const adminToken = jwtProvider.generateToken(adminId, 'ADMIN');

    const forbiddenGet = await request(app)
      .get(`/api/v1/alerts/${alertId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(forbiddenGet.status).toBe(403);
    expect(forbiddenGet.body.error.code).toBe('FORBIDDEN');

    const ownerGet = await request(app)
      .get(`/api/v1/alerts/${alertId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerGet.status).toBe(200);

    const adminResolve = await request(app)
      .post(`/api/v1/alerts/${alertId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminResolve.status).toBe(200);
    expect(adminResolve.body.status).toBe('RESOLVED');
  });
});
