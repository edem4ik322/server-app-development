import { NextFunction, Request, Response } from 'express';
import { AlertService } from '../service/alert.service';
import { AuthClaims } from '../service/jwt.provider';
import {
  CreateAlertRequestSchema,
  toAlertResponse,
  UuidParamSchema,
} from './dto';

export class AlertController {
  constructor(private readonly alertService: AlertService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = CreateAlertRequestSchema.parse(req.body);
      const actor = res.locals.currentUser as AuthClaims;
      const created = await this.alertService.create(
        {
          productId: dto.product_id,
          currentQty: dto.current_qty,
          observedAt: dto.observed_at ? new Date(dto.observed_at) : undefined,
        },
        actor
      );
      res
        .status(201)
        .location(`/api/v1/alerts/${created.id}`)
        .json(toAlertResponse(created));
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = UuidParamSchema.parse(req.params);
      const actor = res.locals.currentUser as AuthClaims;
      const alert = await this.alertService.getById(id, actor);
      res.status(200).json(toAlertResponse(alert));
    } catch (err) {
      next(err);
    }
  };

  resolve = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = UuidParamSchema.parse(req.params);
      const actor = res.locals.currentUser as AuthClaims;
      const alert = await this.alertService.resolve(id, actor);
      res.status(200).json(toAlertResponse(alert));
    } catch (err) {
      next(err);
    }
  };
}
