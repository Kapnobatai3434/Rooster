import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthGuard } from './auth.guard';

function mockCtx(headers: Record<string, string> = {}, user?: any): any {
  const req: any = { headers, user };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as any;
}

describe('AuthGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as Reflector;
  const jwt = { verifyAsync: jest.fn() } as unknown as JwtService;
  const guard = new AuthGuard(jwt, reflector);

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('allows @Public routes', async () => {
    (reflector.getAllAndOverride as any).mockReturnValue(true);
    const ctx = mockCtx();
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('throws 401 when missing token', async () => {
    (reflector.getAllAndOverride as any).mockReturnValue(false);
    const ctx = mockCtx();
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('throws 401 when invalid token', async () => {
    (reflector.getAllAndOverride as any).mockReturnValue(false);
    (jwt.verifyAsync as any).mockRejectedValue(new Error('bad token'));
    const ctx = mockCtx({ authorization: 'Bearer bad' });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('attaches user and passes on valid token', async () => {
    (reflector.getAllAndOverride as any).mockReturnValue(false);
    (jwt.verifyAsync as any).mockResolvedValue({
      sub: 1,
      email: 'x@y',
      role: 'ADMIN',
    });
    const ctx = mockCtx({ authorization: 'Bearer good' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });
});
