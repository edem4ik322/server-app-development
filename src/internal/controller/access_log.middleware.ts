import { NextFunction, Request, Response } from 'express';
import { AuthClaims } from '../service/jwt.provider';

export function accessLogMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const startNs = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
    const requestId =
      typeof res.locals.requestId === 'string' ? res.locals.requestId : '';
    const currentUser = res.locals.currentUser as AuthClaims | undefined;

    const record: Record<string, unknown> = {
      level: 'info',
      requestId,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      latency_ms: Number(durationMs.toFixed(2)),
    };

    if (currentUser?.userId) {
      record.userId = currentUser.userId;
    }

    console.log(JSON.stringify(record));
  });

  next();
}
