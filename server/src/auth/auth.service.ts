import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { jwtConstants } from './constants';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
  ) {}

  async signIn(
    email: string,
    pass: string,
  ): Promise<{ access_token: string; refresh_token: string }> {
    const user = await this.usersService.findOne({ email });
    if (!user) {
      throw new UnauthorizedException();
    }

    const ok = await bcrypt.compare(pass, user.password);
    if (!ok) {
      throw new UnauthorizedException();
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    } as const;

    return {
      access_token: this.jwtService.sign(payload, {
        secret: jwtConstants.secret,
        expiresIn: '15m',
      }),
      refresh_token: this.jwtService.sign(payload, {
        secret: jwtConstants.secret,
        expiresIn: '120d',
      }),
    };
  }

  async refreshTokens(
    refreshToken: string,
  ): Promise<{ access_token: string; refresh_token: string }> {
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: number;
        email: string;
        role: string;
      }>(refreshToken, {
        secret: jwtConstants.secret,
      });

      const user = await this.usersService.findOne({ id: payload.sub });
      if (!user) {
        throw new UnauthorizedException();
      }

      const newPayload = {
        sub: user.id,
        email: user.email,
        role: user.role,
      } as const;

      return {
        access_token: this.jwtService.sign(newPayload, {
          secret: jwtConstants.secret,
          expiresIn: '15m',
        }),
        refresh_token: this.jwtService.sign(newPayload, {
          secret: jwtConstants.secret,
          expiresIn: '120d',
        }),
      };
    } catch {
      throw new UnauthorizedException();
    }
  }

  async getMe(userId: number): Promise<{
    id: number;
    email: string;
    role: string;
    studentId: number | null;
    teacherId: number | null;
  }> {
    const user = await this.usersService.findOne({ id: userId });
    if (!user) {
      throw new UnauthorizedException();
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      studentId: user.studentsId,
      teacherId: user.teachersId,
    };
  }
}
