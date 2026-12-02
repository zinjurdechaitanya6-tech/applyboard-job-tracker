const INSECURE_SECRET_MARKERS = [
  'change-me',
  'dev-only',
  'insecure',
  'secret',
  'example',
];

export function validateEnv(config: Record<string, unknown>) {
  const nodeEnv = String(config.NODE_ENV || 'development');
  const isProd = nodeEnv === 'production';

  const databaseUrl = String(config.DATABASE_URL || '');
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required.');
  }

  const jwtSecret = String(config.JWT_SECRET || '');
  if (isProd) {
    const lower = jwtSecret.toLowerCase();
    const looksPlaceholder = INSECURE_SECRET_MARKERS.some((m) => lower.includes(m));
    if (jwtSecret.length < 32 || looksPlaceholder) {
      throw new Error(
        'Production requires a strong JWT_SECRET (>= 32 characters, non-placeholder).',
      );
    }

    const corsOrigin = String(config.CORS_ORIGIN || '').trim();
    if (!corsOrigin || corsOrigin === '*') {
      throw new Error(
        'Production requires an explicit CORS_ORIGIN (comma-separated origins, not "*").',
      );
    }
  }

  return config;
}
