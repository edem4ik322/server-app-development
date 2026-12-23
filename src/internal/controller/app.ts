import express from 'express';
import { AlertService } from '../service/alert.service';
import { IHealthService } from '../service/health.service';
import { ProductService } from '../service/product.service';
import { AlertController } from './alert.controller';
import { errorHandler, notFoundHandler } from './error.middleware';
import { HealthController } from './health.controller';
import { ProductController } from './product.controller';
import { requestIdMiddleware } from './request_id.middleware';

export interface AppDependencies {
  healthService: IHealthService;
  productService: ProductService;
  alertService: AlertService;
}

export function createApp(deps: AppDependencies): express.Express {
  const healthController = new HealthController(deps.healthService);
  const productController = new ProductController(deps.productService);
  const alertController = new AlertController(deps.alertService);

  const app = express();
  app.use(requestIdMiddleware);
  app.use(express.json());

  app.get('/api/v1/health', healthController.getHealth);
  app.get('/health', healthController.getHealth);

  app.post('/api/v1/products', productController.create);
  app.get('/api/v1/products', productController.list);
  app.get('/api/v1/products/:id', productController.getById);
  app.put('/api/v1/products/:id', productController.update);
  app.delete('/api/v1/products/:id', productController.delete);

  app.post('/api/v1/alerts', alertController.create);
  app.get('/api/v1/alerts/:id', alertController.getById);
  app.post('/api/v1/alerts/:id/resolve', alertController.resolve);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
