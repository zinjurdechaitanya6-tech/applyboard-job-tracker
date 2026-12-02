import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CsrfOriginGuard } from './csrf-origin.guard';

function makeContext(method: string, headers: Record<string, string>) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ method, headers }),
    }),
  } as unknown as ExecutionContext;
}

describe('CsrfOriginGuard', () => {
  const config = {
    get: jest.fn().mockReturnValue('http://localhost:3000,https://app.applyboard.test'),
  } as unknown as ConfigService;
  const guard = new CsrfOriginGuard(config);

  it('allows safe GET requests with cookie and no Origin', () => {
    expect(
      guard.canActivate(makeContext('GET', { cookie: 'applyboard_token=abc' })),
    ).toBe(true);
  });

  it('allows state-changing cookie request with matching Origin', () => {
    expect(
      guard.canActivate(
        makeContext('POST', {
          cookie: 'applyboard_token=abc',
          origin: 'http://localhost:3000',
        }),
      ),
    ).toBe(true);
  });

  it('rejects state-changing cookie request with missing Origin', () => {
    expect(() =>
      guard.canActivate(makeContext('POST', { cookie: 'applyboard_token=abc' })),
    ).toThrow(ForbiddenException);
  });

  it('rejects state-changing cookie request with mismatched Origin', () => {
    expect(() =>
      guard.canActivate(
        makeContext('PATCH', {
          cookie: 'applyboard_token=abc',
          origin: 'https://evil.example',
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('allows Bearer-authenticated requests without Origin', () => {
    expect(
      guard.canActivate(
        makeContext('DELETE', { authorization: 'Bearer token123' }),
      ),
    ).toBe(true);
  });
});
