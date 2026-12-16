import { ReorderAlert } from '../domain/alert';
import { ErrConflict, ErrInvalidInput } from '../domain/errors';
import { AlertRepository, ProductRepository } from '../repository/repository';
import { Clock } from './clock';

export interface CreateAlertInput {
  productId: string;
  currentQty: number;
  observedAt?: Date;
}

export interface AlertService {
  create(input: CreateAlertInput): Promise<ReorderAlert>;
  getById(id: string): Promise<ReorderAlert>;
  resolve(id: string): Promise<ReorderAlert>;
}

export class DefaultAlertService implements AlertService {
  constructor(
    private readonly alerts: AlertRepository,
    private readonly products: ProductRepository,
    private readonly clock: Clock
  ) {}

  async create(input: CreateAlertInput): Promise<ReorderAlert> {
    if (!Number.isInteger(input.currentQty) || input.currentQty < 0) {
      throw new ErrInvalidInput('current_qty must be a non-negative integer');
    }

    if (input.observedAt !== undefined) {
      const ts = input.observedAt.getTime();
      if (Number.isNaN(ts) || ts > this.clock.now().getTime()) {
        throw new ErrInvalidInput('observed_at cannot be in the future');
      }
    }

    const product = await this.products.getById(input.productId);

    if (input.currentQty >= product.minStockLevel) {
      throw new ErrInvalidInput('current_qty must be below product min_stock_level');
    }

    const hasActive = await this.alerts.hasActiveByProductId(product.id);
    if (hasActive) {
      throw new ErrConflict('active reorder alert already exists for this product');
    }

    return this.alerts.create({
      productId: product.id,
      currentQty: input.currentQty,
      minQty: product.minStockLevel,
      status: 'NEW',
    });
  }

  async getById(id: string): Promise<ReorderAlert> {
    return this.alerts.getById(id);
  }

  async resolve(id: string): Promise<ReorderAlert> {
    const alert = await this.alerts.getById(id);
    if (alert.status === 'RESOLVED') {
      throw new ErrConflict('alert is already resolved');
    }
    return this.alerts.updateStatus(id, 'RESOLVED');
  }
}
