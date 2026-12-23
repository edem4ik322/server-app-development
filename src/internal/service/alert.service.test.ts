import { describe, expect, it, vi } from 'vitest';
import { ReorderAlert } from '../domain/alert';
import {
  ErrConflict,
  ErrForbidden,
  ErrInvalidInput,
  ErrNotFound,
} from '../domain/errors';
import { Product } from '../domain/product';
import { AlertRepository, ProductRepository } from '../repository/repository';
import { DefaultAlertService } from './alert.service';
import { Clock } from './clock';
import { AuthClaims } from './jwt.provider';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    sku: 'SKU-001',
    name: 'Hammer',
    categoryId: '22222222-2222-2222-2222-222222222222',
    minStockLevel: 10,
    unitOfMeasure: 'pcs',
    createdAt: new Date('2026-10-01T10:00:00Z'),
    ...overrides,
  };
}

function makeAlert(overrides: Partial<ReorderAlert> = {}): ReorderAlert {
  return {
    id: '33333333-3333-3333-3333-333333333333',
    productId: '11111111-1111-1111-1111-111111111111',
    currentQty: 3,
    minQty: 10,
    status: 'NEW',
    createdBy: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    createdAt: new Date('2026-10-10T10:00:00Z'),
    ...overrides,
  };
}

function makeFakeProductRepo(product: Product | null): ProductRepository {
  return {
    create: vi.fn(),
    getById: vi.fn(async () => {
      if (!product) {
        throw new ErrNotFound('product not found');
      }
      return product;
    }),
    getBySku: vi.fn(),
    list: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
}

function makeFakeAlertRepo(
  overrides: Partial<AlertRepository> = {}
): AlertRepository {
  return {
    create: vi.fn(async (input) =>
      makeAlert({
        productId: input.productId,
        currentQty: input.currentQty,
        minQty: input.minQty,
        status: input.status,
        createdBy: input.createdBy,
      })
    ),
    getById: vi.fn(async () => makeAlert()),
    hasActiveByProductId: vi.fn(async () => false),
    updateStatus: vi.fn(async (id, status) => makeAlert({ id, status })),
    ...overrides,
  };
}

describe('DefaultAlertService unit tests', () => {
  const fixedNow = new Date('2026-12-16T12:00:00Z');
  const frozenClock: Clock = { now: () => fixedNow };
  const ownerActor: AuthClaims = {
    userId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    role: 'STOREKEEPER',
  };
  const otherActor: AuthClaims = {
    userId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    role: 'STOREKEEPER',
  };
  const adminActor: AuthClaims = {
    userId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    role: 'ADMIN',
  };

  it('rejects observed_at in the future using injected Clock', async () => {
    const productRepo = makeFakeProductRepo(makeProduct());
    const alertRepo = makeFakeAlertRepo();
    const service = new DefaultAlertService(alertRepo, productRepo, frozenClock);

    await expect(
      service.create(
        {
          productId: '11111111-1111-1111-1111-111111111111',
          currentQty: 2,
          observedAt: new Date('2026-12-16T13:00:00Z'),
        },
        ownerActor
      )
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    expect(alertRepo.create).not.toHaveBeenCalled();
  });

  it('rejects alert creation when current_qty is not below min_stock_level', async () => {
    const productRepo = makeFakeProductRepo(makeProduct({ minStockLevel: 10 }));
    const alertRepo = makeFakeAlertRepo();
    const service = new DefaultAlertService(alertRepo, productRepo, frozenClock);

    await expect(
      service.create(
        {
          productId: '11111111-1111-1111-1111-111111111111',
          currentQty: 10,
        },
        ownerActor
      )
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    expect(alertRepo.create).not.toHaveBeenCalled();
  });

  it('throws ErrNotFound when referenced product does not exist', async () => {
    const productRepo = makeFakeProductRepo(null);
    const alertRepo = makeFakeAlertRepo();
    const service = new DefaultAlertService(alertRepo, productRepo, frozenClock);

    await expect(
      service.create(
        {
          productId: '11111111-1111-1111-1111-111111111111',
          currentQty: 3,
        },
        ownerActor
      )
    ).rejects.toBeInstanceOf(ErrNotFound);

    expect(alertRepo.create).not.toHaveBeenCalled();
  });

  it('throws ErrConflict when active alert already exists for product', async () => {
    const productRepo = makeFakeProductRepo(makeProduct({ minStockLevel: 10 }));
    const alertRepo = makeFakeAlertRepo({
      hasActiveByProductId: vi.fn(async () => true),
    });
    const service = new DefaultAlertService(alertRepo, productRepo, frozenClock);

    await expect(
      service.create(
        {
          productId: '11111111-1111-1111-1111-111111111111',
          currentQty: 4,
        },
        ownerActor
      )
    ).rejects.toBeInstanceOf(ErrConflict);

    expect(alertRepo.create).not.toHaveBeenCalled();
  });

  it('creates alert when stock is below threshold and no active alert exists', async () => {
    const productRepo = makeFakeProductRepo(makeProduct({ minStockLevel: 10 }));
    const alertRepo = makeFakeAlertRepo();
    const service = new DefaultAlertService(alertRepo, productRepo, frozenClock);

    const created = await service.create(
      {
        productId: '11111111-1111-1111-1111-111111111111',
        currentQty: 4,
        observedAt: new Date('2026-12-16T11:30:00Z'),
      },
      ownerActor
    );

    expect(created.status).toBe('NEW');
    expect(created.createdBy).toBe(ownerActor.userId);
    expect(alertRepo.create).toHaveBeenCalledTimes(1);
  });

  it('resolves active alert for owner and admin, rejects non-owner with ErrForbidden', async () => {
    const productRepo = makeFakeProductRepo(makeProduct());
    const alertRepo = makeFakeAlertRepo({
      getById: vi
        .fn()
        .mockResolvedValueOnce(makeAlert({ status: 'NEW' }))
        .mockResolvedValueOnce(makeAlert({ status: 'NEW' }))
        .mockResolvedValueOnce(makeAlert({ status: 'NEW' }))
        .mockResolvedValueOnce(makeAlert({ status: 'RESOLVED' })),
    });
    const service = new DefaultAlertService(alertRepo, productRepo, frozenClock);

    await expect(
      service.getById('33333333-3333-3333-3333-333333333333', otherActor)
    ).rejects.toBeInstanceOf(ErrForbidden);

    const adminView = await service.getById(
      '33333333-3333-3333-3333-333333333333',
      adminActor
    );
    expect(adminView.id).toBe('33333333-3333-3333-3333-333333333333');

    const resolved = await service.resolve(
      '33333333-3333-3333-3333-333333333333',
      ownerActor
    );
    expect(resolved.status).toBe('RESOLVED');

    await expect(
      service.resolve('33333333-3333-3333-3333-333333333333', ownerActor)
    ).rejects.toBeInstanceOf(ErrConflict);
  });
});
