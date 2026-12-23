import { Request, Response } from 'express';
import { IHealthService } from '../service/health.service';

export class HealthController {
  private healthService: IHealthService;

  constructor(healthService: IHealthService) {
    this.healthService = healthService;
  }

  getHealth = async (_req: Request, res: Response): Promise<void> => {
    try {
      const healthData = await this.healthService.getHealth();
      const statusCode = healthData.db === 'UP' ? 200 : 503;
      res.status(statusCode).json(healthData);
    } catch {
      res.status(503).json({
        status: 'DOWN',
        db: 'DOWN',
        timestamp: new Date().toISOString(),
      });
    }
  };
}
