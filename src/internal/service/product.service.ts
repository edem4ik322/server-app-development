import { ErrInvalidInput } from '../domain/errors';
import {
  CreateProductInput,
  Product,
  UpdateProductInput,
} from '../domain/product';
import { ProductRepository } from '../repository/repository';

export interface ProductService {
  create(input: CreateProductInput): Promise<Product>;
  getById(id: string): Promise<Product>;
  list(limit: number, offset: number): Promise<Product[]>;
  update(input: UpdateProductInput): Promise<Product>;
  delete(id: string): Promise<void>;
}

export class DefaultProductService implements ProductService {
  constructor(private readonly products: ProductRepository) {}

  async create(input: CreateProductInput): Promise<Product> {
    const normalized = this.validateAndNormalize(input);
    return this.products.create(normalized);
  }

  async getById(id: string): Promise<Product> {
    return this.products.getById(id);
  }

  async list(limit: number, offset: number): Promise<Product[]> {
    const safeLimit = limit <= 0 ? 20 : Math.min(limit, 100);
    const safeOffset = Math.max(offset, 0);
    return this.products.list(safeLimit, safeOffset);
  }

  async update(input: UpdateProductInput): Promise<Product> {
    const normalized = this.validateAndNormalize(input);
    return this.products.update({ ...normalized, id: input.id });
  }

  async delete(id: string): Promise<void> {
    return this.products.delete(id);
  }

  private validateAndNormalize(input: CreateProductInput): CreateProductInput {
    const sku = input.sku.trim();
    const name = input.name.trim();
    const unitOfMeasure = input.unitOfMeasure.trim();
    const categoryId = input.categoryId.trim();

    if (!sku) {
      throw new ErrInvalidInput('sku must not be empty');
    }
    if (!name) {
      throw new ErrInvalidInput('name must not be empty');
    }
    if (!unitOfMeasure) {
      throw new ErrInvalidInput('unit_of_measure must not be empty');
    }
    if (!categoryId) {
      throw new ErrInvalidInput('category_id must not be empty');
    }
    if (!Number.isInteger(input.minStockLevel) || input.minStockLevel < 0) {
      throw new ErrInvalidInput('min_stock_level must be a non-negative integer');
    }

    return {
      sku,
      name,
      categoryId,
      minStockLevel: input.minStockLevel,
      unitOfMeasure,
    };
  }
}
