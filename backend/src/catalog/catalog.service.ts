import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DecimalUtil } from '../common/utils/decimal.util';
import { ReviewStatus } from '@prisma/client';
import Decimal from 'decimal.js';

@Injectable()
export class CatalogService {
  constructor(private prisma: PrismaService) {}

  // PRODUCTOS
  async findAllProducts(includeInactive = false) {
    return this.prisma.product.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ brand: 'asc' }, { familyName: 'asc' }, { name: 'asc' }],
    });
  }

  async findProductById(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException('Producto no encontrado');
    return product;
  }

  /**
   * Sugiere el siguiente SKU canónico compatible 100% con Almeriabeauty-Shopify:
   * Formato <MARCA3><PROD3><PRES3> (ej: ING083001, MOR045001)
   */
  async getNextCanonicalSku(brandRaw: string) {
    const knownBrandCodes: Record<string, string> = {
      'ANEA TECHLINE': 'ANE',
      ANEA: 'ANE',
      'BAC LIVE': 'BAC',
      BAC: 'BAC',
      CREATIVE: 'CRE',
      'CREATIVE PROFESSIONAL': 'CRE',
      FERSAN: 'FER',
      GIUBRA: 'GIU',
      ING: 'ING',
      'ING PROFESSIONAL': 'ING',
      ITALOR: 'ITA',
      KLERAL: 'KRL',
      KYONE: 'KYO',
      'LIQUID GOLD': 'LGD',
      LOVIEN: 'LOV',
      MORFOSE: 'MOR',
      NIKA: 'NIK',
      OSSION: 'OSS',
      PEPITO: 'PEP',
      'ROVER HAIR': 'ROV',
      YUNSEY: 'YUN',
    };

    const normalized = (brandRaw || 'GEN').trim().toUpperCase();
    const brandCode =
      knownBrandCodes[normalized] ||
      normalized.replace(/[^A-Z0-9]/g, '').slice(0, 3).padEnd(3, 'X');

    const existing = await this.prisma.product.findMany({
      where: { sku: { startsWith: brandCode } },
      select: { sku: true },
    });

    const pattern = new RegExp(`^${brandCode}(\\d{3})\\d{3}$`);
    let maxProdNum = 0;
    for (const row of existing) {
      const m = row.sku.toUpperCase().match(pattern);
      if (m) {
        const num = parseInt(m[1], 10);
        if (num > maxProdNum) maxProdNum = num;
      }
    }

    const nextProdStr = String(maxProdNum + 1).padStart(3, '0');
    return {
      brandCode,
      suggestedSku: `${brandCode}${nextProdStr}001`,
      format: '<MARCA3><PROD3><VAR3>',
    };
  }

  async createProduct(data: {
    sku: string;
    name: string;
    category: string;
    brand?: string;
    brandCode?: string;
    line?: string;
    familyName?: string;
    variantLabel?: string;
    format?: string;
    barcode?: string;
    description?: string;
    basePrice: number | string;
  }) {
    const existing = await this.prisma.product.findUnique({ where: { sku: data.sku } });
    if (existing) throw new BadRequestException(`El SKU '${data.sku}' ya está registrado.`);

    return this.prisma.product.create({
      data: {
        sku: data.sku,
        name: data.name,
        category: data.category,
        brand: data.brand || 'GENERAL',
        brandCode: data.brandCode,
        line: data.line,
        familyName: data.familyName,
        variantLabel: data.variantLabel,
        format: data.format,
        barcode: data.barcode,
        description: data.description,
        basePrice: DecimalUtil.toDecimal(data.basePrice),
        isActive: true,
      },
    });
  }

  async updateProduct(
    id: string,
    data: {
      name?: string;
      category?: string;
      brand?: string;
      line?: string;
      familyName?: string;
      variantLabel?: string;
      format?: string;
      barcode?: string;
      description?: string;
      basePrice?: number | string;
      isActive?: boolean;
    },
  ) {
    await this.findProductById(id);
    return this.prisma.product.update({
      where: { id },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.category && { category: data.category }),
        ...(data.brand && { brand: data.brand }),
        ...(data.line && { line: data.line }),
        ...(data.familyName && { familyName: data.familyName }),
        ...(data.variantLabel && { variantLabel: data.variantLabel }),
        ...(data.format && { format: data.format }),
        ...(data.barcode !== undefined && { barcode: data.barcode }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.basePrice !== undefined && { basePrice: DecimalUtil.toDecimal(data.basePrice) }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
    });
  }

  // PROMOCIONES / COMBOS
  async findAllPromotions(includeInactive = false) {
    return this.prisma.promotion.findMany({
      where: includeInactive ? {} : { isActive: true },
      include: {
        items: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findPromotionById(id: string) {
    const promo = await this.prisma.promotion.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            product: true,
          },
        },
      },
    });
    if (!promo) throw new NotFoundException('Promoción no encontrada');
    return promo;
  }

  async createPromotion(data: {
    code: string;
    name: string;
    description?: string;
    promoPrice: number | string;
    items: Array<{
      productId: string;
      quantity: number;
      allocatedUnitPrice: number | string;
      esBonificado: boolean;
    }>;
  }) {
    const existing = await this.prisma.promotion.findUnique({ where: { code: data.code } });
    if (existing) throw new BadRequestException(`El código de promoción '${data.code}' ya existe.`);

    if (!data.items || data.items.length === 0) {
      throw new BadRequestException('La promoción debe contener al menos un producto.');
    }

    const promoPriceDecimal = DecimalUtil.round(data.promoPrice);

    let calculatedTotal = new Decimal(0);
    for (const item of data.items) {
      if (item.quantity <= 0) {
        throw new BadRequestException('La cantidad de cada ítem en el combo debe ser mayor a 0');
      }
      if (item.esBonificado) {
        if (!DecimalUtil.equals(item.allocatedUnitPrice, 0)) {
          throw new BadRequestException('Los ítems bonificados en el combo deben tener precio unitario asignado $0.00');
        }
      } else {
        const lineVal = new Decimal(item.quantity).times(new Decimal(item.allocatedUnitPrice));
        calculatedTotal = calculatedTotal.plus(lineVal);
      }
    }

    if (!calculatedTotal.equals(promoPriceDecimal)) {
      throw new BadRequestException(
        `La suma calculada de los ítems del combo (${calculatedTotal.toFixed(2)} €) no coincide con el precio promocional (${promoPriceDecimal.toFixed(2)} €)`,
      );
    }

    return this.prisma.promotion.create({
      data: {
        code: data.code,
        name: data.name,
        description: data.description,
        promoPrice: promoPriceDecimal,
        isActive: true,
        items: {
          create: data.items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            allocatedUnitPrice: DecimalUtil.round(i.allocatedUnitPrice),
            esBonificado: i.esBonificado,
          })),
        },
      },
      include: {
        items: {
          include: {
            product: true,
          },
        },
      },
    });
  }

  async togglePromotionStatus(id: string, isActive: boolean) {
    await this.findPromotionById(id);
    return this.prisma.promotion.update({
      where: { id },
      data: { isActive },
    });
  }

  // COLA DE CUARENTENA / ARTÍCULOS NO CATALOGADOS (CatalogReviewItem)
  async findAllReviews(status?: ReviewStatus) {
    return this.prisma.catalogReviewItem.findMany({
      where: status ? { status } : {},
      include: {
        orderNote: {
          select: {
            id: true,
            officialNumber: true,
            tempCode: true,
            createdOfflineAt: true,
            customer: {
              select: { id: true, businessName: true, code: true },
            },
          },
        },
        seller: {
          select: { id: true, fullName: true, devicePrefix: true },
        },
        mappedProduct: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async resolveReview(
    id: string,
    action: 'MAP_EXISTING' | 'PROMOTE_TO_PRODUCT' | 'DISMISS',
    data?: {
      mappedProductId?: string;
      newSku?: string;
      category?: string;
      brand?: string;
      basePrice?: number | string;
      notes?: string;
    },
  ) {
    const review = await this.prisma.catalogReviewItem.findUnique({
      where: { id },
      include: { orderItem: true },
    });
    if (!review) throw new NotFoundException('Ítem de revisión no encontrado en cuarentena.');

    if (action === 'MAP_EXISTING') {
      if (!data?.mappedProductId) {
        throw new BadRequestException('Se requiere mappedProductId para vincular al producto existente.');
      }
      const product = await this.prisma.product.findUnique({ where: { id: data.mappedProductId } });
      if (!product) throw new NotFoundException('Producto destino no encontrado.');

      const updatedReview = await this.prisma.catalogReviewItem.update({
        where: { id },
        data: {
          status: ReviewStatus.APPROVED_MAPPED,
          mappedProductId: product.id,
          resolutionNotes: data.notes || `Mapeado a ${product.sku} - ${product.name}`,
        },
      });

      await this.prisma.orderNoteItem.update({
        where: { id: review.orderItemId },
        data: { productId: product.id },
      });

      return updatedReview;
    }

    if (action === 'PROMOTE_TO_PRODUCT') {
      if (!data?.newSku) {
        throw new BadRequestException('Se requiere newSku para crear el nuevo producto oficial.');
      }
      const existing = await this.prisma.product.findUnique({ where: { sku: data.newSku } });
      if (existing) {
        throw new BadRequestException(`El SKU '${data.newSku}' ya existe en el catálogo.`);
      }

      const price = data.basePrice !== undefined ? DecimalUtil.round(data.basePrice) : review.soldPrice;

      const newProduct = await this.prisma.product.create({
        data: {
          sku: data.newSku,
          name: review.requestedName,
          category: data.category || 'General',
          brand: data.brand || review.requestedBrand || 'GENERAL',
          basePrice: price,
          isActive: true,
        },
      });

      const updatedReview = await this.prisma.catalogReviewItem.update({
        where: { id },
        data: {
          status: ReviewStatus.APPROVED_MAPPED,
          mappedProductId: newProduct.id,
          resolutionNotes: data.notes || `Promovido a nuevo producto oficial con SKU ${newProduct.sku}`,
        },
      });

      await this.prisma.orderNoteItem.update({
        where: { id: review.orderItemId },
        data: { productId: newProduct.id },
      });

      return { review: updatedReview, newProduct };
    }

    if (action === 'DISMISS') {
      return this.prisma.catalogReviewItem.update({
        where: { id },
        data: {
          status: ReviewStatus.DISMISSED,
          resolutionNotes: data?.notes || 'Desestimado por administración (ítem puntual libre).',
        },
      });
    }

    throw new BadRequestException(`Acción de resolución desconocida: ${action}`);
  }

  // ACTUALIZACIÓN MASIVA DE PRECIOS
  async bulkUpdatePrices(criteria: {
    familyName?: string;
    line?: string;
    brand?: string;
    newPrice?: number | string;
    percentageChange?: number;
    skuPriceList?: Array<{ sku: string; basePrice: number | string }>;
  }) {
    let updatedCount = 0;

    if (criteria.skuPriceList && criteria.skuPriceList.length > 0) {
      for (const item of criteria.skuPriceList) {
        const price = DecimalUtil.round(item.basePrice);
        const res = await this.prisma.product.updateMany({
          where: { sku: item.sku },
          data: { basePrice: price },
        });
        updatedCount += res.count;
      }
      return { updatedCount, message: `${updatedCount} precios actualizados por lista de SKUs.` };
    }

    const whereClause: any = {};
    if (criteria.brand) whereClause.brand = criteria.brand;
    if (criteria.line) whereClause.line = criteria.line;
    if (criteria.familyName) whereClause.familyName = criteria.familyName;

    if (Object.keys(whereClause).length === 0 && !criteria.newPrice && !criteria.percentageChange) {
      throw new BadRequestException('Debe especificar un filtro (brand, line, familyName) o lista de SKUs.');
    }

    if (criteria.newPrice !== undefined) {
      const fixedPrice = DecimalUtil.round(criteria.newPrice);
      const res = await this.prisma.product.updateMany({
        where: whereClause,
        data: { basePrice: fixedPrice },
      });
      return { updatedCount: res.count, message: `${res.count} productos actualizados con precio ${fixedPrice} €` };
    }

    if (criteria.percentageChange !== undefined) {
      const factor = 1 + criteria.percentageChange / 100;
      const products = await this.prisma.product.findMany({ where: whereClause, select: { id: true, basePrice: true } });
      for (const p of products) {
        const updated = DecimalUtil.round(new Decimal(p.basePrice).times(factor));
        await this.prisma.product.update({
          where: { id: p.id },
          data: { basePrice: updated },
        });
        updatedCount++;
      }
      return { updatedCount, message: `${updatedCount} productos actualizados con variación del ${criteria.percentageChange}%` };
    }

    throw new BadRequestException('Debe indicar newPrice, percentageChange o skuPriceList');
  }
}
