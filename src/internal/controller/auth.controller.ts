import { NextFunction, Request, Response } from 'express';
import { AuthService } from '../service/auth.service';
import {
  LoginRequestSchema,
  RegisterRequestSchema,
  toUserResponse,
} from './dto';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = RegisterRequestSchema.parse(req.body);
      const user = await this.authService.register({
        email: dto.email,
        password: dto.password,
        fullName: dto.full_name,
      });
      res
        .status(201)
        .location(`/api/v1/users/${user.id}`)
        .json(toUserResponse(user));
    } catch (err) {
      next(err);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = LoginRequestSchema.parse(req.body);
      const result = await this.authService.login({
        email: dto.email,
        password: dto.password,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}
