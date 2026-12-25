/**
 * Importador repetible e idempotente de clientes reales desde NCS Gestión (`lcli1.csv` + `LISTA_CLIENTES.TXT`).
 * - NO sobreescribe saldos (`currentBalance`) existentes.
 * - Soporta modo simulación (`--dry-run`) antes de escribir en PostgreSQL.
 *
 * Uso:
 *   npx ts-node scripts/import-ncs-customers.ts --csv ../lcli1.csv --txt ../LISTA_CLIENTES.TXT --dry-run
 *   npx ts-node scripts/import-ncs-customers.ts --csv ../lcli1.csv --txt ../LISTA_CLIENTES.TXT
 */
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

function parseCsvRows(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(current.trim());
      current = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      if (current.length > 0 || row.length > 0) {
        row.push(current.trim());
        rows.push(row);
        row = [];
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    rows.push(row);
  }
  return rows;
}

function loadPhonesFromTxt(txtPath?: string): Map<string, string> {
  const phoneMap = new Map<string, string>();
  if (!txtPath || !fs.existsSync(txtPath)) return phoneMap;

  const raw = fs.readFileSync(txtPath).toString('latin1');
  for (const line of raw.split(/\r?\n/)) {
    const match = line.trim().match(/^(\d{7,15})\s+(\d{5})\s+(.+)$/);
    if (match) {
      const [, phone, code] = match;
      phoneMap.set(code, phone.trim());
    }
  }
  return phoneMap;
}

function cleanVal(val?: string): string | null {
  const v = (val || '').trim();
  return v.length > 0 ? v : null;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const csvIdx = args.indexOf('--csv');
  const txtIdx = args.indexOf('--txt');

  const csvPath = path.resolve(csvIdx >= 0 && args[csvIdx + 1] ? args[csvIdx + 1] : '../lcli1.csv');
  const txtPath = path.resolve(txtIdx >= 0 && args[txtIdx + 1] ? args[txtIdx + 1] : '../LISTA_CLIENTES.TXT');

  if (!fs.existsSync(csvPath)) {
    throw new Error(`No se encontró el archivo CSV de clientes NCS en: ${csvPath}`);
  }

  const csvText = fs.readFileSync(csvPath).toString('latin1');
  const rows = parseCsvRows(csvText);
  const txtPhones = loadPhonesFromTxt(txtPath);

  let parsed = 0;
  let missingPhone = 0;
  let missingEmail = 0;
  let missingTaxId = 0;
  let missingAddress = 0;

  const customersData = [];

  for (const r of rows) {
    if (r.length < 20) continue;
    const code = cleanVal(r[14]);
    const businessName = cleanVal(r[15]);
    if (!code || !businessName) continue;

    const taxId = cleanVal(r[16]);
    const address = cleanVal(r[17]);
    const csvPhone = cleanVal(r[18]);
    const phoneWhatsapp = csvPhone || txtPhones.get(code) || null;
    const contactName = cleanVal(r[19]);
    const city = cleanVal(r[20]);
    const postalCode = cleanVal(r[22]);
    const province = cleanVal(r[23]) || 'Almería';
    const email = cleanVal(r[26]);

    parsed++;
    if (!phoneWhatsapp) missingPhone++;
    if (!email) missingEmail++;
    if (!taxId) missingTaxId++;
    if (!address) missingAddress++;

    customersData.push({
      code,
      businessName,
      contactName,
      taxId,
      email,
      phoneWhatsapp,
      address,
      city,
      postalCode,
      province,
    });
  }

  console.log(`Clientes analizados en NCS: ${parsed}`);
  console.log(`  - Sin teléfono: ${missingPhone}`);
  console.log(`  - Sin email:    ${missingEmail}`);
  console.log(`  - Sin NIF/CIF:  ${missingTaxId}`);
  console.log(`  - Sin dirección:${missingAddress}`);

  if (dryRun) {
    console.log('Modo --dry-run activo: no se realizaron cambios en la base de datos.');
    return;
  }

  let created = 0;
  let updated = 0;

  for (const c of customersData) {
    const existing = await prisma.customer.findUnique({ where: { code: c.code }, select: { id: true } });
    if (existing) {
      await prisma.customer.update({
        where: { code: c.code },
        data: {
          businessName: c.businessName,
          contactName: c.contactName ?? undefined,
          taxId: c.taxId ?? undefined,
          email: c.email ?? undefined,
          phoneWhatsapp: c.phoneWhatsapp ?? undefined,
          address: c.address ?? undefined,
          city: c.city ?? undefined,
          postalCode: c.postalCode ?? undefined,
          province: c.province ?? undefined,
        },
      });
      updated++;
    } else {
      await prisma.customer.create({
        data: {
          code: c.code,
          businessName: c.businessName,
          contactName: c.contactName,
          taxId: c.taxId,
          email: c.email,
          phoneWhatsapp: c.phoneWhatsapp,
          address: c.address,
          city: c.city,
          postalCode: c.postalCode,
          province: c.province,
          currentBalance: 0,
          creditLimit: 0,
          isActive: true,
        },
      });
      created++;
    }
  }

  console.log(`Importación completada. Creados: ${created}, Actualizados: ${updated} (saldos preservados).`);
}

main()
  .catch((err) => {
    console.error('Error importando clientes NCS:', err.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
