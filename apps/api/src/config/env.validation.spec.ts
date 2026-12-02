import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  it('rejects weak or placeholder JWT_SECRET in production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        JWT_SECRET: 'change-me-to-a-long-random-secret-in-production',
        CORS_ORIGIN: 'https://app.example.com',
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('rejects wildcard or missing CORS_ORIGIN in production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        JWT_SECRET: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0',
        CORS_ORIGIN: '*',
      }),
    ).toThrow(/CORS_ORIGIN/);
  });

  it('accepts strong production configuration', () => {
    const cfg = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      JWT_SECRET: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0',
      CORS_ORIGIN: 'https://applyboard.example.com',
    };
    expect(validateEnv(cfg)).toEqual(cfg);
  });
});
