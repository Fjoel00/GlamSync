const DEV_FALLBACK_SECRET = 'SuperSecretoAlmeriaBeautyOfflineFirstJWT2026!';

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    if (!secret || secret === DEV_FALLBACK_SECRET || secret.length < 32) {
      throw new Error(
        'SEGURIDAD CRÍTICA: En producción debes definir JWT_SECRET con al menos 32 caracteres aleatorios (distinto al valor de ejemplo).',
      );
    }
    return secret;
  }

  return secret || DEV_FALLBACK_SECRET;
}
