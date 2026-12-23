import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { ErrInvalidInput, ErrNotFound } from '../domain/errors';
import { AlertService } from '../service/alert.service';
import { AuthService } from '../service/auth.service';
import { IHealthService } from '../service/health.service';
import { HmacJwtProvider } from '../service/jwt.provider';
import { ProductService } from '../service/product.service';
import { createApp } from './app';

const jwtProvider = new HmacJwtProvider('test-secret-key', 3600);
const adminToken = jwtProvider.generateToken(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'ADMIN'
);

function makeServices(overrides?: {
  healthService?: Partial<IHealthService>;
  productService?: Partial<ProductService>;
  alertService?: Partial<AlertService>;
}) {
  const healthService: IHealthService = {
    getHealth: vi.fn(async () => ({
      status: 'UP' as const,
      db: 'UP' as const,
      app_name: 'WMS API',
      version: '1.0.0',
      environment: 'test',
      timestamp: '2026-12-16T12:00:00Z',
    })),
    ...overrides?.healthService,
  };

  const authService: AuthService = {
    register: vi.fn(),
    login: vi.fn(),
  };

  const productService: ProductService = {
    create: vi.fn(),
    getById: vi.fn(),
    list: vi.fn(async () => []),
    update: vi.fn(),
    delete: vi.fn(),
    ...overrides?.productService,
  };

  const alertService: AlertService = {
    create: vi.fn(),
    getById: vi.fn(),
    resolve: vi.fn(),
    ...overrides?.alertService,
  };

  return { healthService, authService, productService, alertService, jwtProvider };
}

describe('HTTP validation, healthcheck, access logging and error handling', () => {
  it('returns 200 UP when DB is healthy and 503 DOWN when DB is unavailable', async () => {
    const upApp = createApp(makeServices());
    const upRes = await request(upApp).get('/api/v1/health');
    expect(upRes.status).toBe(200);
    expect(upRes.body.status).toBe('UP');
    expect(upRes.body.db).toBe('UP');

    const downApp = createApp(
      makeServices({
        healthService: {
          getHealth: vi.fn(async () => ({
            status: 'DOWN' as const,
            db: 'DOWN' as const,
            app_name: 'WMS API',
            version: '1.0.0',
            environment: 'test',
            timestamp: '2026-12-16T12:00:00Z',
          })),
        },
      })
    );
    const downRes = await request(downApp).get('/api/v1/health');
    expect(downRes.status).toBe(503);
    expect(downRes.body.status).toBe('DOWN');
    expect(downRes.body.db).toBe('DOWN');
  });

  it('writes structured access log with requestId, latency_ms, userId and without token', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const app = createApp(makeServices());

    const res = await request(app)
      .get('/api/v1/products?limit=5&offset=0')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    const loggedJson = logSpy.mock.calls
      .map((call) => String(call[0]))
      .find((line) => line.includes(res.headers['x-request-id']));

    expect(loggedJson).toBeTruthy();
    const parsed = JSON.parse(loggedJson!);
    expect(parsed.requestId).toBe(res.headers['x-request-id']);
    expect(parsed.method).toBe('GET');
    expect(parsed.status).toBe(200);
    expect(typeof parsed.latency_ms).toBe('number');
    expect(parsed.userId).toBe('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
    expect(loggedJson).not.toContain(adminToken);

    logSpy.mockRestore();
  });

  it('returns 400 VALIDATION_ERROR with all invalid fields in details and X-Request-ID', async () => {
    const services = makeServices();
    const app = createApp(services);

    const res = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: '',
        name: '',
        category_id: 'not-a-uuid',
        min_stock_level: -5,
        unit_of_measure: '',
      });

    expect(res.status).toBe(400);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        'sku',
        'name',
        'category_id',
        'min_stock_level',
        'unit_of_measure',
      ])
    );
    expect(services.productService.create).not.toHaveBeenCalled();
  });

  it('returns 400 VALIDATION_ERROR when reorder_by is earlier than observed_at', async () => {
    const services = makeServices();
    const app = createApp(services);

    const res = await request(app)
      .post('/api/v1/alerts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        product_id: '11111111-1111-1111-1111-111111111111',
        current_qty: 3,
        observed_at: '2026-12-16T12:00:00Z',
        reorder_by: '2026-12-16T10:00:00Z',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].field).toBe('reorder_by');
    expect(services.alertService.create).not.toHaveBeenCalled();
  });

  it('returns 400 MALFORMED_JSON on unknown fields and invalid JSON syntax', async () => {
    const app = createApp(makeServices());

    const unknownRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: 'SKU-1',
        name: 'Hammer',
        category_id: '11111111-1111-1111-1111-111111111111',
        min_stock_level: 5,
        unit_of_measure: 'pcs',
        role: 'admin',
      });

    expect(unknownRes.status).toBe(400);
    expect(unknownRes.body.error.code).toBe('MALFORMED_JSON');
    expect(unknownRes.body.error.details[0]).toEqual({
      field: 'role',
      issue: 'unknown field',
    });

    const syntaxRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'application/json')
      .send('{"sku":');

    expect(syntaxRes.status).toBe(400);
    expect(syntaxRes.body.error.code).toBe('MALFORMED_JSON');
  });

  it('returns 400 VALIDATION_ERROR for out-of-range limit and malformed path id', async () => {
    const app = createApp(makeServices());

    const limitRes = await request(app)
      .get('/api/v1/products?limit=1000')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(limitRes.status).toBe(400);
    expect(limitRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(limitRes.body.error.details[0].field).toBe('limit');

    const idRes = await request(app)
      .get('/api/v1/products/abc')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(idRes.status).toBe(400);
    expect(idRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(idRes.body.error.details[0].field).toBe('id');
  });

  it('returns 400 INVALID_INPUT when service throws ErrInvalidInput', async () => {
    const app = createApp(
      makeServices({
        alertService: {
          create: vi.fn(async () => {
            throw new ErrInvalidInput('current_qty must be below product min_stock_level');
          }),
        },
      })
    );

    const res = await request(app)
      .post('/api/v1/alerts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        product_id: '11111111-1111-1111-1111-111111111111',
        current_qty: 25,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_INPUT');
  });

  it('returns 404 NOT_FOUND for missing resource and unknown route', async () => {
    const app = createApp(
      makeServices({
        productService: {
          getById: vi.fn(async () => {
            throw new ErrNotFound('product not found');
          }),
        },
      })
    );

    const res = await request(app)
      .get('/api/v1/products/11111111-1111-1111-1111-111111111111')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');

    const routeRes = await request(app).get('/api/v1/unknown-endpoint');
    expect(routeRes.status).toBe(404);
    expect(routeRes.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 500 INTERNAL_ERROR without internal details and logs requestId', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createApp(
      makeServices({
        productService: {
          getById: vi.fn(async () => {
            throw new Error('relation "products" does not exist');
          }),
        },
      })
    );

    const res = await request(app)
      .get('/api/v1/products/11111111-1111-1111-1111-111111111111')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(500);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(res.body.error.message).toBe('internal server error');
    expect(JSON.stringify(res.body)).not.toContain('relation');
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining(res.body.error.requestId),
      expect.any(Error)
    );

    errorSpy.mockRestore();
  });
});
