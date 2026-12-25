import { create } from 'zustand';
import { LocalProduct, LocalPromotion } from '../db/dexie.db';
import Decimal from 'decimal.js';

export interface CartItem {
  cartItemId: string;
  productId?: string | null;
  promotionId?: string | null;
  parentLineId?: string | null; // Vincula la bonificación 3+3 a su venta original
  productSku: string;
  productName: string;
  quantity: number;
  esBonificado: boolean;
  referenceUnitPrice: string; // Precio base de lista (sin IVA)
  unitPrice: string; // Precio cobrado (sin IVA; 0.00 si esBonificado)
  lineTotal: string;
  isCustomItem?: boolean;
  customBrandHint?: string | null;
}

interface CartState {
  selectedCustomerId: string | null;
  items: CartItem[];
  notes: string;
  vatRate: string;

  setSelectedCustomerId: (id: string | null) => void;
  setNotes: (notes: string) => void;
  setVatRate: (rate: string) => void;

  addProduct: (product: LocalProduct, quantity?: number) => void;
  addBonificationToLine: (parentCartItemId: string, defaultQty?: number) => void;
  deployPromotionCombo: (promo: LocalPromotion, allProducts: LocalProduct[]) => void;
  addMatrixShades: (entries: Array<{ product: LocalProduct; quantity: number }>) => void;
  addCustomItem: (name: string, price: number | string, quantity?: number, brandHint?: string) => void;
  updateQuantity: (cartItemId: string, deltaOrExact: number, isExact?: boolean) => void;
  updateUnitPrice: (cartItemId: string, newPrice: number | string) => void;
  removeItem: (cartItemId: string) => void;
  clearCart: () => void;

  // Calculadoras con precisión Decimal (Base Imponible + IVA 21% = Total)
  getSubtotalGross: () => string;
  getVatAmount: () => string;
  getTotalBonifiedValue: () => string;
  getTotalAmount: () => string;
}

export const useCartStore = create<CartState>((set, get) => ({
  selectedCustomerId: null,
  items: [],
  notes: '',
  vatRate: '21.00',

  setSelectedCustomerId: (id) => set({ selectedCustomerId: id }),
  setNotes: (notes) => set({ notes }),
  setVatRate: (rate) => {
    const num = Number(rate);
    if (!Number.isFinite(num) || num < 0 || num > 100) return;
    set({ vatRate: new Decimal(num).toFixed(2) });
  },

  addProduct: (product, quantity = 1) => {
    const { items } = get();
    const existingIndex = items.findIndex(
      (it) => it.productId === product.id && !it.esBonificado && !it.promotionId && !it.isCustomItem,
    );

    if (existingIndex >= 0) {
      const updated = [...items];
      const newQty = updated[existingIndex].quantity + quantity;
      const price = new Decimal(updated[existingIndex].unitPrice);
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: newQty,
        lineTotal: price.times(newQty).toFixed(2),
      };
      set({ items: updated });
    } else {
      const price = new Decimal(product.basePrice || 0);
      const newItem: CartItem = {
        cartItemId: crypto.randomUUID(),
        productId: product.id,
        promotionId: null,
        parentLineId: null,
        productSku: product.sku,
        productName: product.name,
        quantity,
        esBonificado: false,
        referenceUnitPrice: price.toFixed(2),
        unitPrice: price.toFixed(2),
        lineTotal: price.times(quantity).toFixed(2),
        isCustomItem: false,
      };
      set({ items: [...items, newItem] });
    }
  },

  addBonificationToLine: (parentCartItemId, defaultQty) => {
    const { items } = get();
    const parent = items.find((i) => i.cartItemId === parentCartItemId);
    if (!parent) return;

    const existingChildIndex = items.findIndex((i) => i.parentLineId === parentCartItemId);
    const qtyToBonify = defaultQty !== undefined ? defaultQty : parent.quantity;

    if (existingChildIndex >= 0) {
      const updated = [...items];
      updated[existingChildIndex] = {
        ...updated[existingChildIndex],
        quantity: updated[existingChildIndex].quantity + qtyToBonify,
      };
      set({ items: updated });
    } else {
      const parentIndex = items.findIndex((i) => i.cartItemId === parentCartItemId);
      const childItem: CartItem = {
        cartItemId: crypto.randomUUID(),
        productId: parent.productId,
        promotionId: null,
        parentLineId: parent.cartItemId,
        productSku: parent.productSku,
        productName: `${parent.productName} (BONIFICADO)`,
        quantity: qtyToBonify,
        esBonificado: true,
        referenceUnitPrice: parent.referenceUnitPrice,
        unitPrice: '0.00',
        lineTotal: '0.00',
        isCustomItem: Boolean(parent.isCustomItem),
        customBrandHint: parent.customBrandHint,
      };

      const updated = [...items];
      updated.splice(parentIndex + 1, 0, childItem);
      set({ items: updated });
    }
  },

  addMatrixShades: (entries) => {
    const { items } = get();
    const updated = [...items];

    for (const { product, quantity } of entries) {
      if (quantity <= 0) continue;
      const existingIndex = updated.findIndex(
        (it) => it.productId === product.id && !it.esBonificado && !it.promotionId,
      );

      if (existingIndex >= 0) {
        const newQty = updated[existingIndex].quantity + quantity;
        const price = new Decimal(updated[existingIndex].unitPrice);
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: newQty,
          lineTotal: price.times(newQty).toFixed(2),
        };
      } else {
        const price = new Decimal(product.basePrice || 0);
        updated.push({
          cartItemId: crypto.randomUUID(),
          productId: product.id,
          promotionId: null,
          parentLineId: null,
          productSku: product.sku,
          productName: product.name,
          quantity,
          esBonificado: false,
          referenceUnitPrice: price.toFixed(2),
          unitPrice: price.toFixed(2),
          lineTotal: price.times(quantity).toFixed(2),
          isCustomItem: false,
        });
      }
    }
    set({ items: updated });
  },

  addCustomItem: (name, price, quantity = 1, brandHint) => {
    const { items } = get();
    const unitPrice = new Decimal(price || 0);
    const newItem: CartItem = {
      cartItemId: crypto.randomUUID(),
      productId: null,
      promotionId: null,
      parentLineId: null,
      productSku: 'NO-CATALOGADO',
      productName: name.trim(),
      quantity,
      esBonificado: false,
      referenceUnitPrice: unitPrice.toFixed(2),
      unitPrice: unitPrice.toFixed(2),
      lineTotal: unitPrice.times(quantity).toFixed(2),
      isCustomItem: true,
      customBrandHint: brandHint?.trim() || null,
    };
    set({ items: [...items, newItem] });
  },

  deployPromotionCombo: (promo, allProducts) => {
    const { items } = get();
    const comboGroupUuid = crypto.randomUUID();
    const productMap = new Map(allProducts.map((p) => [p.id, p]));

    const comboItems: CartItem[] = [];

    for (const item of promo.items) {
      const prod = productMap.get(item.productId);
      const sku = prod?.sku || 'SKU';
      const name = prod?.name || 'Producto';
      const refPrice = prod?.basePrice ? new Decimal(prod.basePrice).toFixed(2) : '0.00';
      const unitPrice = new Decimal(item.allocatedUnitPrice || 0).toFixed(2);
      const lineTotal = new Decimal(unitPrice).times(item.quantity).toFixed(2);

      comboItems.push({
        cartItemId: crypto.randomUUID(),
        productId: item.productId,
        promotionId: promo.id,
        parentLineId: comboGroupUuid,
        productSku: sku,
        productName: item.esBonificado ? `[${promo.code}] ${name} (Regalo)` : `[${promo.code}] ${name}`,
        quantity: item.quantity,
        esBonificado: item.esBonificado,
        referenceUnitPrice: refPrice,
        unitPrice: item.esBonificado ? '0.00' : unitPrice,
        lineTotal: item.esBonificado ? '0.00' : lineTotal,
        isCustomItem: false,
      });
    }

    set({ items: [...items, ...comboItems] });
  },

  updateQuantity: (cartItemId, deltaOrExact, isExact = false) => {
    const { items } = get();
    const updated = items
      .map((it) => {
        if (it.cartItemId !== cartItemId) return it;
        const newQty = isExact ? deltaOrExact : it.quantity + deltaOrExact;
        if (newQty <= 0) return null;

        const unitPrice = new Decimal(it.unitPrice);
        return {
          ...it,
          quantity: newQty,
          lineTotal: it.esBonificado ? '0.00' : unitPrice.times(newQty).toFixed(2),
        };
      })
      .filter(Boolean) as CartItem[];

    set({ items: updated });
  },

  /**
   * Permite modificar manualmente el precio unitario (sin IVA) de cualquier línea no bonificada o promo
   */
  updateUnitPrice: (cartItemId, newPrice) => {
    const num = Number(newPrice);
    if (!Number.isFinite(num) || num < 0) return;

    const { items } = get();
    const priceDec = new Decimal(num).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const updated = items.map((it) => {
      if (it.cartItemId !== cartItemId || it.esBonificado) return it;
      return {
        ...it,
        unitPrice: priceDec.toFixed(2),
        lineTotal: priceDec.times(it.quantity).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      };
    });
    set({ items: updated });
  },

  removeItem: (cartItemId) => {
    const { items } = get();
    const updated = items.filter(
      (it) => it.cartItemId !== cartItemId && it.parentLineId !== cartItemId,
    );
    set({ items: updated });
  },

  clearCart: () => set({ items: [], notes: '', vatRate: '21.00' }),

  // Base Imponible (suma de líneas vendidas sin IVA)
  getSubtotalGross: () => {
    const { items } = get();
    let base = new Decimal(0);
    for (const it of items) {
      if (!it.esBonificado) {
        base = base.plus(new Decimal(it.lineTotal || 0));
      }
    }
    return base.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
  },

  // IVA (21% sobre Base Imponible)
  getVatAmount: () => {
    const base = new Decimal(get().getSubtotalGross());
    const rate = new Decimal(get().vatRate || '21.00');
    return base.times(rate).dividedBy(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
  },

  // Valor referencial de unidades bonificadas (informativo)
  getTotalBonifiedValue: () => {
    const { items } = get();
    let bonif = new Decimal(0);
    for (const it of items) {
      if (it.esBonificado) {
        const refPrice = new Decimal(it.referenceUnitPrice || 0);
        bonif = bonif.plus(refPrice.times(it.quantity));
      }
    }
    return bonif.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
  },

  // Total Albarán con IVA incluido
  getTotalAmount: () => {
    const base = new Decimal(get().getSubtotalGross());
    const vat = new Decimal(get().getVatAmount());
    return base.plus(vat).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
  },
}));
