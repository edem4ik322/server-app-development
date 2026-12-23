import { AppConfig, loadConfig } from '../internal/config/config';
import { createApp } from '../internal/controller/app';
import { connectDatabase } from '../internal/database/postgres';
import { HealthRepository } from '../internal/repository/health.repository';
import { PostgresAlertRepository } from '../internal/repository/postgres/alert.repo';
import { PostgresProductRepository } from '../internal/repository/postgres/product.repo';
import { PostgresUserRepository } from '../internal/repository/postgres/user.repo';
import { DefaultAlertService } from '../internal/service/alert.service';
import { DefaultAuthService } from '../internal/service/auth.service';
import { SystemClock } from '../internal/service/clock';
import { HealthService } from '../internal/service/health.service';
import { HmacJwtProvider } from '../internal/service/jwt.provider';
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
  const jwtProvider = new HmacJwtProvider(config.jwtSecret, config.jwtTtlSeconds);

  const healthRepository = new HealthRepository(pool);
  const userRepository = new PostgresUserRepository(pool);
  const productRepository = new PostgresProductRepository(pool);
  const alertRepository = new PostgresAlertRepository(pool);

  const healthService = new HealthService(config, healthRepository);
  const authService = new DefaultAuthService(userRepository, jwtProvider);
  const productService = new DefaultProductService(productRepository);
  const alertService = new DefaultAlertService(alertRepository, productRepository, clock);

  const app = createApp({
    healthService,
    authService,
    productService,
    alertService,
    jwtProvider,
  });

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
