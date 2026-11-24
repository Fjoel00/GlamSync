import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DecimalUtil } from '../common/utils/decimal.util';

@Injectable()
export class CustomersService {
  constructor(private prisma: PrismaService) {}

  async findAll(search?: string, debtorsOnly = false) {
    const where: any = { isActive: true };
    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { businessName: { contains: term, mode: 'insensitive' } },
        { contactName: { contains: term, mode: 'insensitive' } },
        { code: { contains: term, mode: 'insensitive' } },
        { phoneWhatsapp: { contains: term, mode: 'insensitive' } },
      ];
    }
    if (debtorsOnly) {
      where.currentBalance = { gt: 0 };
    }

    return this.prisma.customer.findMany({
      where,
      orderBy: { businessName: 'asc' },
    });
  }

  async findById(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
    });
    if (!customer) throw new NotFoundException('Cliente no encontrado');
    return customer;
  }

  async create(data: {
    code?: string;
    businessName: string;
    contactName?: string;
    taxId?: string;
    email?: string;
    phoneWhatsapp?: string;
    address?: string;
    city?: string;
    notes?: string;
    creditLimit?: number | string;
  }) {
    // Generar código automático si no se provee
    let code = data.code;
    if (!code) {
      const count = await this.prisma.customer.count();
      code = `CLI-${String(count + 1).padStart(3, '0')}`;
    }

    const existing = await this.prisma.customer.findUnique({ where: { code } });
    if (existing) throw new BadRequestException(`El código de cliente '${code}' ya existe.`);

    return this.prisma.customer.create({
      data: {
        code,
        businessName: data.businessName,
        contactName: data.contactName,
        taxId: data.taxId,
        email: data.email,
        phoneWhatsapp: data.phoneWhatsapp,
        address: data.address,
        city: data.city,
        notes: data.notes,
        creditLimit: DecimalUtil.toDecimal(data.creditLimit || 0),
        currentBalance: DecimalUtil.toDecimal(0),
        isActive: true,
      },
    });
  }

  async update(
    id: string,
    data: {
      businessName?: string;
      contactName?: string;
      taxId?: string;
      email?: string;
      phoneWhatsapp?: string;
      address?: string;
      city?: string;
      notes?: string;
      creditLimit?: number | string;
      isActive?: boolean;
    },
  ) {
    await this.findById(id);
    return this.prisma.customer.update({
      where: { id },
      data: {
        ...(data.businessName && { businessName: data.businessName }),
        ...(data.contactName !== undefined && { contactName: data.contactName }),
        ...(data.taxId !== undefined && { taxId: data.taxId }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.phoneWhatsapp !== undefined && { phoneWhatsapp: data.phoneWhatsapp }),
        ...(data.address !== undefined && { address: data.address }),
        ...(data.city !== undefined && { city: data.city }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.creditLimit !== undefined && { creditLimit: DecimalUtil.toDecimal(data.creditLimit) }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
    });
  }

  async getCustomerLedger(customerId: string, page = 1, limit = 50) {
    const customer = await this.findById(customerId);
    const skip = (page - 1) * limit;

    const [entries, total] = await Promise.all([
      this.prisma.ledgerEntry.findMany({
        where: { customerId },
        orderBy: { occurredAt: 'desc' },
        skip,
        take: limit,
        include: {
          orderNote: {
            select: {
              id: true,
              officialNumber: true,
              tempCode: true,
              publicToken: true,
            },
          },
          payment: {
            select: {
              id: true,
              officialReceiptNumber: true,
              tempCode: true,
              paymentMethod: true,
              reference: true,
            },
          },
        },
      }),
      this.prisma.ledgerEntry.count({ where: { customerId } }),
    ]);

    return {
      customer: {
        id: customer.id,
        code: customer.code,
        businessName: customer.businessName,
        contactName: customer.contactName,
        phoneWhatsapp: customer.phoneWhatsapp,
        email: customer.email,
        currentBalance: customer.currentBalance,
        creditLimit: customer.creditLimit,
      },
      entries,
      total,
      page,
      limit,
    };
  }
}
