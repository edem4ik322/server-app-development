import jwt from 'jsonwebtoken';
import { ErrUnauthorized } from '../domain/errors';
import { UserRole } from '../domain/user';

export interface AuthClaims {
  userId: string;
  role: UserRole;
}

export interface JwtProvider {
  generateToken(userId: string, role: UserRole): string;
  verifyToken(token: string): AuthClaims;
  getTtlSeconds(): number;
}

export class HmacJwtProvider implements JwtProvider {
  constructor(
    private readonly secret: string,
    private readonly ttlSeconds: number
  ) {}

  generateToken(userId: string, role: UserRole): string {
    return jwt.sign({ role }, this.secret, {
      subject: userId,
      algorithm: 'HS256',
      expiresIn: this.ttlSeconds,
    });
  }

  verifyToken(token: string): AuthClaims {
    try {
      const payload = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
      });
      if (typeof payload !== 'object' || payload === null) {
        throw new ErrUnauthorized('invalid or expired token');
      }
      const sub = payload.sub;
      const role = payload.role;
      if (typeof sub !== 'string' || typeof role !== 'string') {
        throw new ErrUnauthorized('invalid or expired token');
      }
      return {
        userId: sub,
        role: role as UserRole,
      };
    } catch (err) {
      if (err instanceof ErrUnauthorized) {
        throw err;
      }
      throw new ErrUnauthorized('invalid or expired token');
    }
  }

  getTtlSeconds(): number {
    return this.ttlSeconds;
  }
}
