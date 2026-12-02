import { ExecutionContext, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimitGuard } from './rate-limit.guard';

describe('RateLimitGuard', () => {
  it('blocks requests exceeding the configured limit', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({ max: 2, windowMs: 60_000 }),
    } as unknown as Reflector;
    const guard = new RateLimitGuard(reflector);

    const setHeader = jest.fn();
    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ ip: '127.0.0.1', method: 'POST', path: '/auth/login' }),
        getResponse: () => ({ setHeader }),
      }),
    } as unknown as ExecutionContext;

    expect(guard.canActivate(ctx)).toBe(true);
    expect(guard.canActivate(ctx)).toBe(true);
    expect(() => guard.canActivate(ctx)).toThrow(HttpException);
    expect(setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', '2');
  });
});
