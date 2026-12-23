import { NextFunction, Request, Response } from 'express';
import { ProductService } from '../service/product.service';
import {
  ListQuerySchema,
  ProductRequestSchema,
  toProductResponse,
  UuidParamSchema,
} from './dto';

export class ProductController {
  constructor(private readonly productService: ProductService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = ProductRequestSchema.parse(req.body);
      const created = await this.productService.create({
        sku: dto.sku,
        name: dto.name,
        categoryId: dto.category_id,
        minStockLevel: dto.min_stock_level,
        unitOfMeasure: dto.unit_of_measure,
      });
      res
        .status(201)
        .location(`/api/v1/products/${created.id}`)
        .json(toProductResponse(created));
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = UuidParamSchema.parse(req.params);
      const product = await this.productService.getById(id);
      res.status(200).json(toProductResponse(product));
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { limit, offset } = ListQuerySchema.parse(req.query);
      const items = await this.productService.list(limit, offset);
      res.status(200).json({
        items: items.map(toProductResponse),
        limit,
        offset,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = UuidParamSchema.parse(req.params);
      const dto = ProductRequestSchema.parse(req.body);
      const updated = await this.productService.update({
        id,
        sku: dto.sku,
        name: dto.name,
        categoryId: dto.category_id,
        minStockLevel: dto.min_stock_level,
        unitOfMeasure: dto.unit_of_measure,
      });
      res.status(200).json(toProductResponse(updated));
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = UuidParamSchema.parse(req.params);
      await this.productService.delete(id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}
