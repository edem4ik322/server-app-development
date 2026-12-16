import express from 'express';
import { AppConfig, loadConfig } from '../internal/config/config';
import { connectDatabase } from '../internal/database/postgres';
import { AlertController } from '../internal/controller/alert.controller';
import { errorHandler } from '../internal/controller/error.middleware';
import { HealthController } from '../internal/controller/health.controller';
import { ProductController } from '../internal/controller/product.controller';
import { HealthRepository } from '../internal/repository/health.repository';
import { PostgresAlertRepository } from '../internal/repository/postgres/alert.repo';
import { PostgresProductRepository } from '../internal/repository/postgres/product.repo';
import { DefaultAlertService } from '../internal/service/alert.service';
import { SystemClock } from '../internal/service/clock';
import { HealthService } from '../internal/service/health.service';
import { DefaultProductService } from '../internal/service/product.service';

async function bootstrap() {
  let config: AppConfig;
  try {
    config = loadConfig();
    console.log('[CONFIG] Environment variables loaded successfully');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[CONFIG] ${message}`);
    process.exit(1);
  }

  let pool;
  try {
    pool = await connectDatabase(config);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[DATABASE] ${message}`);
    process.exit(1);
  }

  const clock = new SystemClock();

  const healthRepository = new HealthRepository(pool);
  const productRepository = new PostgresProductRepository(pool);
  const alertRepository = new PostgresAlertRepository(pool);

  const healthService = new HealthService(config, healthRepository);
  const productService = new DefaultProductService(productRepository);
  const alertService = new DefaultAlertService(alertRepository, productRepository, clock);

  const healthController = new HealthController(healthService);
  const productController = new ProductController(productService);
  const alertController = new AlertController(alertService);

  const app = express();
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

  app.use(errorHandler);

  const server = app.listen(config.port, () => {
    console.log(`[HTTP] Server starting on port ${config.port}...`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[HTTP] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await pool.end();
      console.log('[DATABASE] Connection pool closed');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
