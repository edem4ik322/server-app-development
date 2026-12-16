import { describe, expect, it, vi } from 'vitest';
import { ErrInvalidInput } from '../domain/errors';
import { ProductRepository } from '../repository/repository';
import { DefaultProductService } from './product.service';

function makeFakeProductRepo(): ProductRepository {
  return {
    create: vi.fn(async (input) => ({
      ...input,
      id: '11111111-1111-1111-1111-111111111111',
      createdAt: new Date('2026-12-16T10:00:00Z'),
    })),
    getById: vi.fn(),
    getBySku: vi.fn(),
    list: vi.fn(async () => []),
    update: vi.fn(),
    delete: vi.fn(),
  };
}

describe('DefaultProductService unit tests', () => {
  it('rejects product creation with empty name or negative threshold', async () => {
    const repo = makeFakeProductRepo();
    const service = new DefaultProductService(repo);

    await expect(
      service.create({
        sku: 'SKU-1',
        name: '   ',
        categoryId: 'cat-1',
        minStockLevel: 5,
        unitOfMeasure: 'pcs',
      })
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    await expect(
      service.create({
        sku: 'SKU-1',
        name: 'Drill',
        categoryId: 'cat-1',
        minStockLevel: -1,
        unitOfMeasure: 'pcs',
      })
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    expect(repo.create).not.toHaveBeenCalled();
  });

  it('clamps pagination limit and offset before calling repository', async () => {
    const repo = makeFakeProductRepo();
    const service = new DefaultProductService(repo);

    await service.list(500, -10);
    expect(repo.list).toHaveBeenCalledWith(100, 0);
  });
});
