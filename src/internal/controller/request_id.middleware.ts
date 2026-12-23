import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';

export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const requestId = randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-ID', requestId);

  res.on('finish', () => {
    console.log(
      `[HTTP] [${requestId}] ${req.method} ${req.originalUrl} -> ${res.statusCode}`
    );
  });

  next();
}
