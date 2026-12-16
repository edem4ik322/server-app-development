import { NextFunction, Request, Response } from 'express';
import { AlertService } from '../service/alert.service';
import { parseAlertBody, toAlertResponse } from './dto';

export class AlertController {
  constructor(private readonly alertService: AlertService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseAlertBody(req.body);
      const created = await this.alertService.create(input);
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
      const alert = await this.alertService.getById(String(req.params.id));
      res.status(200).json(toAlertResponse(alert));
    } catch (err) {
      next(err);
    }
  };

  resolve = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const alert = await this.alertService.resolve(String(req.params.id));
      res.status(200).json(toAlertResponse(alert));
    } catch (err) {
      next(err);
    }
  };
}
