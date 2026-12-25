import { Injectable, UnauthorizedException, BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  // Protección simple en memoria contra fuerza bruta (máx 10 intentos fallidos / 15 min por clave)
  private readonly loginAttempts = new Map<string, { count: number; resetAt: number }>();
  private readonly MAX_ATTEMPTS = 10;
  private readonly WINDOW_MS = 15 * 60 * 1000;

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  private checkRateLimit(key: string) {
    const now = Date.now();
    const record = this.loginAttempts.get(key);
    if (!record) return;
    if (now > record.resetAt) {
      this.loginAttempts.delete(key);
      return;
    }
    if (record.count >= this.MAX_ATTEMPTS) {
      throw new HttpException(
        'Demasiados intentos fallidos. Espera 15 minutos antes de volver a intentarlo.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private recordFailure(key: string) {
    const now = Date.now();
    const record = this.loginAttempts.get(key);
    if (!record || now > record.resetAt) {
      this.loginAttempts.set(key, { count: 1, resetAt: now + this.WINDOW_MS });
    } else {
      record.count += 1;
    }
  }

  private clearFailures(key: string) {
    this.loginAttempts.delete(key);
  }

  async login(email: string, pass: string, clientIp = 'unknown') {
    const normalizedEmail = email.trim().toLowerCase();
    const rateKey = `${clientIp}::${normalizedEmail}`;
    this.checkRateLimit(rateKey);

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (!user || !user.isActive) {
      this.recordFailure(rateKey);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const isMatch = await bcrypt.compare(pass, user.passwordHash);
    if (!isMatch) {
      this.recordFailure(rateKey);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    this.clearFailures(rateKey);

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      devicePrefix: user.devicePrefix,
    };

    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        devicePrefix: user.devicePrefix,
      },
    };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    if (!newPassword || newPassword.length < 10) {
      throw new BadRequestException('La nueva contraseña debe tener al menos 10 caracteres.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Usuario no válido.');
    }

    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('La contraseña actual es incorrecta.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return { updated: true };
  }

  async getProfile(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        devicePrefix: true,
        isActive: true,
      },
    });
  }
}
