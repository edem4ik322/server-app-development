import { NextFunction, Request, Response } from 'express';
import { ProductService } from '../service/product.service';
import {
  parseProductBody,
  parseQueryInt,
  toProductResponse,
} from './dto';

export class ProductController {
  constructor(private readonly productService: ProductService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseProductBody(req.body);
      const created = await this.productService.create(input);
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
      const product = await this.productService.getById(String(req.params.id));
      res.status(200).json(toProductResponse(product));
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const limit = parseQueryInt(req.query.limit, 20);
      const offset = parseQueryInt(req.query.offset, 0);
      const items = await this.productService.list(limit, offset);
      res.status(200).json({
        items: items.map(toProductResponse),
        limit: limit <= 0 ? 20 : Math.min(limit, 100),
        offset: Math.max(offset, 0),
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseProductBody(req.body);
      const updated = await this.productService.update({
        ...input,
        id: String(req.params.id),
      });
      res.status(200).json(toProductResponse(updated));
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.productService.delete(String(req.params.id));
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}
