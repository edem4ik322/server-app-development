import { NextFunction, Request, Response } from 'express';
import { ErrForbidden, ErrUnauthorized } from '../domain/errors';
import { UserRole } from '../domain/user';
import { AuthClaims, JwtProvider } from '../service/jwt.provider';

export function authenticate(jwtProvider: JwtProvider) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      next(new ErrUnauthorized('missing or invalid authorization header'));
      return;
    }

    const token = header.slice(7).trim();
    if (!token) {
      next(new ErrUnauthorized('missing bearer token'));
      return;
    }

    try {
      const claims = jwtProvider.verifyToken(token);
      res.locals.currentUser = claims;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const currentUser = res.locals.currentUser as AuthClaims | undefined;
    if (!currentUser) {
      next(new ErrUnauthorized('authentication required'));
      return;
    }
    if (!allowedRoles.includes(currentUser.role)) {
      next(new ErrForbidden('insufficient permissions'));
      return;
    }
    next();
  };
}
