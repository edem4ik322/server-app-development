import express from 'express';
import { AlertService } from '../service/alert.service';
import { AuthService } from '../service/auth.service';
import { IHealthService } from '../service/health.service';
import { JwtProvider } from '../service/jwt.provider';
import { ProductService } from '../service/product.service';
import { accessLogMiddleware } from './access_log.middleware';
import { AlertController } from './alert.controller';
import { AuthController } from './auth.controller';
import { authenticate, requireRoles } from './auth.middleware';
import { errorHandler, notFoundHandler } from './error.middleware';
import { HealthController } from './health.controller';
import { ProductController } from './product.controller';
import { requestIdMiddleware } from './request_id.middleware';

export interface AppDependencies {
  healthService: IHealthService;
  authService: AuthService;
  productService: ProductService;
  alertService: AlertService;
  jwtProvider: JwtProvider;
}

export function createApp(deps: AppDependencies): express.Express {
  const healthController = new HealthController(deps.healthService);
  const authController = new AuthController(deps.authService);
  const productController = new ProductController(deps.productService);
  const alertController = new AlertController(deps.alertService);

  const auth = authenticate(deps.jwtProvider);
  const adminOnly = requireRoles('ADMIN');

  const app = express();
  app.use(requestIdMiddleware);
  app.use(accessLogMiddleware);
  app.use(express.json());

  app.get('/api/v1/health', healthController.getHealth);
  app.get('/health', healthController.getHealth);

  app.post('/api/v1/auth/register', authController.register);
  app.post('/api/v1/auth/login', authController.login);

  app.post('/api/v1/products', auth, adminOnly, productController.create);
  app.get('/api/v1/products', auth, productController.list);
  app.get('/api/v1/products/:id', auth, productController.getById);
  app.put('/api/v1/products/:id', auth, adminOnly, productController.update);
  app.delete('/api/v1/products/:id', auth, adminOnly, productController.delete);

  app.post('/api/v1/alerts', auth, alertController.create);
  app.get('/api/v1/alerts/:id', auth, alertController.getById);
  app.post('/api/v1/alerts/:id/resolve', auth, alertController.resolve);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
