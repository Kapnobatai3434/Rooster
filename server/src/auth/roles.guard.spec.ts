import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

function mockCtx(user?: any): any {
  const req: any = { user };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as any;
}

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as Reflector;
  const guard = new RolesGuard(reflector);

  beforeEach(() => jest.resetAllMocks());

  it('passes when no roles required', () => {
    (reflector.getAllAndOverride as any).mockReturnValue(undefined);
    expect(guard.canActivate(mockCtx({ role: 'STUDENT' }))).toBe(true);
  });

  it('403 when user.role missing', () => {
    (reflector.getAllAndOverride as any).mockReturnValue(['ADMIN']);
    expect(() => guard.canActivate(mockCtx(undefined))).toThrow(
      ForbiddenException,
    );
  });

  it('403 on role mismatch', () => {
    (reflector.getAllAndOverride as any).mockReturnValue(['ADMIN']);
    expect(() => guard.canActivate(mockCtx({ role: 'STUDENT' }))).toThrow(
      ForbiddenException,
    );
  });

  it('passes on role match', () => {
    (reflector.getAllAndOverride as any).mockReturnValue(['ADMIN']);
    expect(guard.canActivate(mockCtx({ role: 'ADMIN' }))).toBe(true);
  });
});
