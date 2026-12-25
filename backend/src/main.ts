import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { getJwtSecret } from './common/utils/jwt-secret.util';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  // Falla rápido en producción si JWT_SECRET no está configurado de forma segura
  getJwtSecret();

  const app = await NestFactory.create(AppModule);

  // Cabeceras defensivas para impedir indexación y exposición accidental de datos privados
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    next();
  });

  app.setGlobalPrefix('api/v1');

  const isProd = process.env.NODE_ENV === 'production';
  const configuredOrigins = (process.env.ALLOWED_ORIGINS || process.env.PUBLIC_APP_URL || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (origin, callback) => {
      // Permitir peticiones sin Origin (mismo dominio tras Caddy, curl interno, apps nativas)
      if (!origin) return callback(null, true);
      if (!isProd) return callback(null, true);
      if (configuredOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`Origen CORS bloqueado por seguridad: ${origin}`), false);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');

  logger.log(`AlmeriaBeauty Backend listo y escuchando en http://0.0.0.0:${port}/api/v1`);
}

bootstrap();
