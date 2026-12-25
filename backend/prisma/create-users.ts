/**
 * Script seguro de creación/actualización de usuarios reales de producción.
 * Uso:
 *   ADMIN_EMAIL=admin@almeriabeauty.es ADMIN_PASSWORD=... ADMIN_NAME="Joel Figueroa" \
 *   SELLER_EMAIL=javier@almeriabeauty.es SELLER_PASSWORD=... SELLER_NAME="Javier Figueroa" SELLER_PREFIX="76" \
 *   npx ts-node prisma/create-users.ts
 */
import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function upsertUser(params: {
  email?: string;
  password?: string;
  fullName: string;
  role: UserRole;
  devicePrefix: string;
}) {
  if (!params.email || !params.password) return;
  if (params.password.length < 10) {
    throw new Error(`La contraseña para ${params.email} debe tener al menos 10 caracteres.`);
  }

  const email = params.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(params.password, 12);

  await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      fullName: params.fullName,
      role: params.role,
      devicePrefix: params.devicePrefix,
      isActive: true,
    },
    create: {
      email,
      passwordHash,
      fullName: params.fullName,
      role: params.role,
      devicePrefix: params.devicePrefix,
      isActive: true,
    },
  });

  console.log(`Usuario aprovisionado correctamente: ${email} (${params.role} · ${params.devicePrefix})`);
}

async function main() {
  await upsertUser({
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    fullName: process.env.ADMIN_NAME || 'Administración AlmeriaBeauty',
    role: UserRole.ADMIN,
    devicePrefix: process.env.ADMIN_PREFIX || 'ADM',
  });

  await upsertUser({
    email: process.env.SELLER_EMAIL,
    password: process.env.SELLER_PASSWORD,
    fullName: process.env.SELLER_NAME || 'Agente Comercial',
    role: UserRole.SELLER,
    devicePrefix: process.env.SELLER_PREFIX || '76',
  });

  if (!process.env.ADMIN_EMAIL && !process.env.SELLER_EMAIL) {
    console.log('Define ADMIN_EMAIL/ADMIN_PASSWORD y/o SELLER_EMAIL/SELLER_PASSWORD para crear usuarios.');
  }
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
