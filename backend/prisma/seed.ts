import { PrismaClient, UserRole, LedgerEntryType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function determinePriceAndCategory(brand: string, familyName: string, productName: string): { price: number; category: string } {
  const upperName = productName.toUpperCase();
  const upperFamily = familyName.toUpperCase();
  const upperBrand = brand.toUpperCase();

  let price = 6.50;
  let category = 'Peluquería Profesional';

  if (upperName.includes('TINTE') || upperName.includes('COLOR') || upperFamily.includes('TINTE')) {
    price = 4.50;
    category = 'Coloración';
  } else if (upperName.includes('OXID') || upperName.includes('OXIGENADA')) {
    price = 5.50;
    category = 'Técnicos';
  } else if (upperName.includes('DECOLOR') || upperName.includes('BLEACH')) {
    price = 14.00;
    category = 'Técnicos';
  } else if (
    upperName.includes('CHAMP') ||
    upperName.includes('MASCARILLA') ||
    upperName.includes('TRATAMIENTO') ||
    upperName.includes('BALSAMO') ||
    upperName.includes('ACONDICIONADOR') ||
    upperName.includes('SERUM') ||
    upperName.includes('KERATINA')
  ) {
    price = 9.50;
    category = 'Capilar';
  } else if (upperName.includes('PACK') || upperName.includes('KIT') || upperName.includes('COFRE')) {
    price = 13.50;
    category = 'Promociones y Packs';
  } else if (
    upperBrand.includes('GIUBRA') ||
    upperName.includes('SECADOR') ||
    upperName.includes('PLANCHA') ||
    upperName.includes('MAQUINA') ||
    upperName.includes('TIJERA') ||
    upperName.includes('CEPILLO')
  ) {
    price = 35.00;
    category = 'Aparatología y Accesorios';
  }

  return { price, category };
}

async function main() {
  console.log('Iniciando seed de datos para AlmeriaBeauty...');

  // 1. Usuarios Oficiales (Administración y Tablets Vendedores)
  const passwordHash = await bcrypt.hash('Admin123!', 10);
  const sellerPasswordHash = await bcrypt.hash('Vendedor123!', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@almeriabeauty.es' },
    update: {},
    create: {
      email: 'admin@almeriabeauty.es',
      passwordHash: passwordHash,
      fullName: 'Administrador General (Almería Central)',
      role: UserRole.ADMIN,
      devicePrefix: 'ADM',
      isActive: true,
    },
  });

  const seller1 = await prisma.user.upsert({
    where: { email: 'vendedor1@almeriabeauty.es' },
    update: {},
    create: {
      email: 'vendedor1@almeriabeauty.es',
      passwordHash: sellerPasswordHash,
      fullName: 'Camilo / Agente 76 (Tablet Roquetas)',
      role: UserRole.SELLER,
      devicePrefix: 'A76',
      isActive: true,
    },
  });

  const seller2 = await prisma.user.upsert({
    where: { email: 'vendedor2@almeriabeauty.es' },
    update: {},
    create: {
      email: 'vendedor2@almeriabeauty.es',
      passwordHash: sellerPasswordHash,
      fullName: 'Laura Gómez (Tablet Almería Capital)',
      role: UserRole.SELLER,
      devicePrefix: 'T02',
      isActive: true,
    },
  });

  console.log('Usuarios verificados: admin@almeriabeauty.es, vendedor1@almeriabeauty.es (Agente 76)');

  // 2. Importar Catálogo Oficial desde CSV de AlmeriaBeauty
  const csvPath = path.join(__dirname, 'data', 'catalogo_almeriabeauty.csv');
  let importedCount = 0;

  if (fs.existsSync(csvPath)) {
    console.log(`Leyendo catálogo oficial desde: ${csvPath}`);
    const fileContent = fs.readFileSync(csvPath, 'utf-8');
    const lines = fileContent.split(/\r?\n/).filter((l) => l.trim().length > 0);

    // Encabezados: id_pres,nombre_marca,obs_linea,nombre_producto,nombre_pres,formato_pres,año_pres,codigo_barras_pres,estado_pres,estado_sis
    const dataLines = lines.slice(1);
    console.log(`Procesando ${dataLines.length} presentaciones del catálogo...`);

    const batchSize = 50;
    for (let i = 0; i < dataLines.length; i += batchSize) {
      const batch = dataLines.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (line) => {
          const parts = parseCsvLine(line);
          if (parts.length < 5) return;

          const [id_pres, nombre_marca, obs_linea, nombre_producto, nombre_pres, formato_pres, , codigo_barras_pres, estado_pres] = parts;
          if (!id_pres || !nombre_pres) return;

          const sku = id_pres.trim();
          const brand = (nombre_marca || 'GENERAL').trim();
          const lineName = (obs_linea || '').trim();
          const familyName = (nombre_producto || nombre_pres).trim();
          const name = nombre_pres.trim();
          const format = (formato_pres || '').trim();
          const barcode = codigo_barras_pres && codigo_barras_pres.trim() !== '' ? codigo_barras_pres.trim() : null;
          const isActive = estado_pres ? estado_pres.trim().toLowerCase() === 'activo' : true;

          const { price, category } = determinePriceAndCategory(brand, familyName, name);

          await prisma.product.upsert({
            where: { sku },
            update: {
              name,
              category,
              brand,
              line: lineName,
              familyName,
              format,
              barcode,
              isActive,
              basePrice: price,
            },
            create: {
              sku,
              name,
              category,
              brand,
              line: lineName,
              familyName,
              format,
              barcode,
              basePrice: price,
              isActive,
            },
          });
          importedCount++;
        }),
      );
    }
    console.log(`Catálogo AlmeriaBeauty importado: ${importedCount} SKUs procesados exitosamente.`);
  } else {
    console.warn(`No se encontró el archivo CSV en ${csvPath}.`);
  }

  // 3. Productos Demo Base para compatibilidad de Combos
  const demoProducts = [
    { sku: 'SH-KER-500', name: 'Champú Keratina Pura 500ml', category: 'Capilar', brand: 'ANEA TECHLINE', basePrice: 18.50 },
    { sku: 'MAS-ARG-1000', name: 'Mascarilla Nutritiva Argán 1000ml', category: 'Capilar', brand: 'ANEA TECHLINE', basePrice: 24.00 },
    { sku: 'TIN-CAS-60', name: 'Tinte Profesional Castaño Claro 60ml', category: 'Coloración', brand: 'ING', basePrice: 4.50 },
    { sku: 'OXI-20V-1000', name: 'Oxidante en Crema 20 Vol 1000ml', category: 'Técnicos', brand: 'ING', basePrice: 5.50 },
  ];

  const productMap = new Map<string, string>();
  for (const p of demoProducts) {
    const prod = await prisma.product.upsert({
      where: { sku: p.sku },
      update: { basePrice: p.basePrice, isActive: true },
      create: {
        sku: p.sku,
        name: p.name,
        category: p.category,
        brand: p.brand,
        basePrice: p.basePrice,
        isActive: true,
      },
    });
    productMap.set(p.sku, prod.id);
  }

  // 4. Promociones / Combos Multiproducto
  const combo1 = await prisma.promotion.upsert({
    where: { code: 'COMBO-SALON-1' },
    update: { promoPrice: 48.00, isActive: true },
    create: {
      code: 'COMBO-SALON-1',
      name: 'Pack Hidratación Salón (3 Champús + 1 Mascarilla Regalo)',
      description: 'Compra 3 Champús Keratina a precio especial y lleva 1 Mascarilla Argán 1L gratis.',
      promoPrice: 48.00,
      isActive: true,
    },
  });

  await prisma.promotionItem.deleteMany({ where: { promotionId: combo1.id } });
  await prisma.promotionItem.createMany({
    data: [
      {
        promotionId: combo1.id,
        productId: productMap.get('SH-KER-500')!,
        quantity: 3,
        allocatedUnitPrice: 16.00,
        esBonificado: false,
      },
      {
        promotionId: combo1.id,
        productId: productMap.get('MAS-ARG-1000')!,
        quantity: 1,
        allocatedUnitPrice: 0.00,
        esBonificado: true,
      },
    ],
  });

  const combo2 = await prisma.promotion.upsert({
    where: { code: 'COMBO-COLOR-1' },
    update: { promoPrice: 22.50, isActive: true },
    create: {
      code: 'COMBO-COLOR-1',
      name: 'Pack Coloración Salón (5 Tintes + 1 Oxidante Regalo)',
      description: 'Lleva 5 Tintes Castaño Claro y llévate gratis 1 Oxidante 20 Vol 1000ml.',
      promoPrice: 22.50,
      isActive: true,
    },
  });

  await prisma.promotionItem.deleteMany({ where: { promotionId: combo2.id } });
  await prisma.promotionItem.createMany({
    data: [
      {
        promotionId: combo2.id,
        productId: productMap.get('TIN-CAS-60')!,
        quantity: 5,
        allocatedUnitPrice: 4.50,
        esBonificado: false,
      },
      {
        promotionId: combo2.id,
        productId: productMap.get('OXI-20V-1000')!,
        quantity: 1,
        allocatedUnitPrice: 0.00,
        esBonificado: true,
      },
    ],
  });
  console.log('Promociones verificadas: COMBO-SALON-1, COMBO-COLOR-1');

  // 5. Clientes Reales con datos de Albarán Oficial AlmeriaBeauty
  const customersData = [
    {
      code: 'CLI-001',
      businessName: 'Salón Belleza Mediterráneo',
      contactName: 'Carmen Ruiz',
      taxId: 'B04112233',
      email: 'carmen@salonmediterraneo.es',
      phoneWhatsapp: '34611223344',
      address: 'Paseo de Almería 45',
      city: 'Almería',
      zone: 'Zona Centro Capital',
      postalCode: '04001',
      province: 'Almería',
      bankName: 'BBVA',
      bankAccount: 'ES12 0182 1234 56 0123456789',
      paymentTerm: 'Contado / Transferencia',
      creditLimit: 1500.00,
      currentBalance: 320.00,
    },
    {
      code: 'CLI-002',
      businessName: 'Peluquería y Estética Nova',
      contactName: 'Sonia Morales',
      taxId: 'B04998877',
      email: 'sonia@novapeluqueria.es',
      phoneWhatsapp: '34622334455',
      address: 'Av. Roquetas 102',
      city: 'Roquetas de Mar',
      zone: 'Zona Poniente',
      postalCode: '04740',
      province: 'Almería',
      bankName: 'Banco Santander',
      bankAccount: 'ES98 0049 5678 90 1234567890',
      paymentTerm: 'Cuenta Corriente 30 días',
      creditLimit: 1000.00,
      currentBalance: 0.00,
    },
    {
      code: 'CLI-003',
      businessName: 'Salón Glamour Costasol',
      contactName: 'David Navarro',
      taxId: 'B04556677',
      email: 'david@glamourcostasol.es',
      phoneWhatsapp: '34633445566',
      address: 'Calle Mayor 12',
      city: 'El Ejido',
      zone: 'Zona Poniente',
      postalCode: '04700',
      province: 'Almería',
      bankName: 'CaixaBank',
      bankAccount: 'ES45 2100 4321 09 8765432109',
      paymentTerm: 'Recibo domiciliado',
      creditLimit: 2000.00,
      currentBalance: 540.00,
    },
    {
      code: 'CLI-004',
      businessName: 'Estilistas Alborán (Aguadulce)',
      contactName: 'Lucía Fernández',
      taxId: 'B04778899',
      email: 'lucia@estilistasalboran.es',
      phoneWhatsapp: '34644556677',
      address: 'Calle Granada 88',
      city: 'Aguadulce',
      zone: 'Zona Roquetas / Aguadulce',
      postalCode: '04720',
      province: 'Almería',
      bankName: 'Banco Sabadell',
      bankAccount: 'ES67 0081 9876 54 3210987654',
      paymentTerm: 'Contado',
      creditLimit: 1200.00,
      currentBalance: 150.00,
    },
    {
      code: 'CLI-005',
      businessName: 'Centro de Belleza Dunas',
      contactName: 'Marta Gómez',
      taxId: 'B04334455',
      email: 'marta@bellezadunas.es',
      phoneWhatsapp: '34655667788',
      address: 'Paseo Marítimo 30',
      city: 'Huércal de Almería',
      zone: 'Zona Norte',
      postalCode: '04230',
      province: 'Almería',
      bankName: 'Unicaja Banco',
      bankAccount: 'ES34 2103 1122 33 4455667788',
      paymentTerm: 'Cuenta Corriente',
      creditLimit: 800.00,
      currentBalance: 0.00,
    },
  ];

  for (const c of customersData) {
    const cust = await prisma.customer.upsert({
      where: { code: c.code },
      update: {
        businessName: c.businessName,
        contactName: c.contactName,
        taxId: c.taxId,
        email: c.email,
        phoneWhatsapp: c.phoneWhatsapp,
        address: c.address,
        city: c.city,
        zone: c.zone,
        postalCode: c.postalCode,
        province: c.province,
        bankName: c.bankName,
        bankAccount: c.bankAccount,
        paymentTerm: c.paymentTerm,
        creditLimit: c.creditLimit,
        currentBalance: c.currentBalance,
        isActive: true,
      },
      create: {
        code: c.code,
        businessName: c.businessName,
        contactName: c.contactName,
        taxId: c.taxId,
        email: c.email,
        phoneWhatsapp: c.phoneWhatsapp,
        address: c.address,
        city: c.city,
        zone: c.zone,
        postalCode: c.postalCode,
        province: c.province,
        bankName: c.bankName,
        bankAccount: c.bankAccount,
        paymentTerm: c.paymentTerm,
        creditLimit: c.creditLimit,
        currentBalance: c.currentBalance,
        isActive: true,
      },
    });

    // Crear asiento en el ledger si tiene deuda inicial
    if (c.currentBalance > 0) {
      const existingLedger = await prisma.ledgerEntry.findFirst({
        where: { customerId: cust.id },
      });
      if (!existingLedger) {
        await prisma.ledgerEntry.create({
          data: {
            customerId: cust.id,
            entryType: LedgerEntryType.DEBIT_ORDER,
            debit: c.currentBalance,
            credit: 0.00,
            runningBalance: c.currentBalance,
            description: 'Saldo inicial consolidado de notas anteriores en papel',
            occurredAt: new Date(),
          },
        });
      }
    }
  }

  console.log(`Clientes verificados y actualizados: ${customersData.length}`);
  console.log('Seed completado con éxito!');
}

main()
  .catch((e) => {
    console.error('Error en seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
