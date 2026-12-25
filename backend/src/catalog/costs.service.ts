import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DecimalUtil } from '../common/utils/decimal.util';

@Injectable()
export class CostsService {
  constructor(private prisma: PrismaService) {}

  async listAllGroupedBySku() {
    const offers = await this.prisma.productCostOffer.findMany({
      orderBy: [{ sku: 'asc' }, { amount: 'asc' }, { createdAt: 'desc' }],
    });

    const grouped: Record<
      string,
      Array<{
        id: string;
        sku: string;
        amount: string;
        source: string;
        vatIncluded: boolean;
        validUntil: string | null;
        notes: string | null;
        createdAt: string;
      }>
    > = {};

    for (const offer of offers) {
      if (!grouped[offer.sku]) grouped[offer.sku] = [];
      grouped[offer.sku].push({
        id: offer.id,
        sku: offer.sku,
        amount: offer.amount.toString(),
        source: offer.source,
        vatIncluded: offer.vatIncluded,
        validUntil: offer.validUntil ? offer.validUntil.toISOString() : null,
        notes: offer.notes || null,
        createdAt: offer.createdAt.toISOString(),
      });
    }

    return grouped;
  }

  async createOffer(dto: {
    sku: string;
    amount: number | string;
    source: string;
    vatIncluded?: boolean;
    validUntil?: string;
    notes?: string;
  }) {
    const cleanSku = dto.sku?.trim();
    const cleanSource = dto.source?.trim();
    if (!cleanSku || !cleanSource) {
      throw new BadRequestException('SKU y origen de la oferta son obligatorios.');
    }

    const amount = DecimalUtil.round(dto.amount);
    if (amount.isNegative()) {
      throw new BadRequestException('El coste unitario no puede ser negativo.');
    }

    const product = await this.prisma.product.findUnique({
      where: { sku: cleanSku },
      select: { id: true },
    });

    const created = await this.prisma.productCostOffer.create({
      data: {
        sku: cleanSku,
        productId: product?.id || null,
        amount,
        source: cleanSource,
        vatIncluded: Boolean(dto.vatIncluded),
        validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
        notes: dto.notes?.trim() || null,
      },
    });

    return {
      id: created.id,
      sku: created.sku,
      amount: created.amount.toString(),
      source: created.source,
      vatIncluded: created.vatIncluded,
      validUntil: created.validUntil ? created.validUntil.toISOString() : null,
      notes: created.notes || null,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async deleteOffer(id: string) {
    const existing = await this.prisma.productCostOffer.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Oferta de coste no encontrada.');
    }
    await this.prisma.productCostOffer.delete({ where: { id } });
    return { deleted: true, id };
  }
}
