import Dexie, { Table } from 'dexie';

export interface LocalProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  brandCode?: string;
  line?: string;
  familyName?: string;
  variantLabel?: string;
  format?: string;
  barcode?: string;
  description?: string;
  basePrice: string;
  isActive: boolean;
  updatedAt: string;
}

export interface LocalPromotionItem {
  id?: string;
  productId: string;
  quantity: number;
  allocatedUnitPrice: string;
  esBonificado: boolean;
  product?: LocalProduct;
}

export interface LocalPromotion {
  id: string;
  code: string;
  name: string;
  description?: string;
  promoPrice: string;
  isActive: boolean;
  items: LocalPromotionItem[];
  updatedAt: string;
}

export interface LocalCustomer {
  id: string;
  code: string;
  businessName: string;
  contactName?: string;
  taxId?: string;
  email?: string;
  phoneWhatsapp?: string;
  address?: string;
  city?: string;
  zone?: string;
  postalCode?: string;
  province?: string;
  bankName?: string;
  bankAccount?: string;
  paymentTerm?: string;
  creditLimit: string;
  currentBalance: string; // Saldo oficial reportado por el servidor
  pendingLocalDelta: string; // Modificaciones de saldo hechas offline pendientes de sync
  isActive: boolean;
  updatedAt: string;
}

export interface LocalOrderItem {
  id: string;
  productId?: string | null;
  promotionId?: string | null;
  parentLineId?: string | null;
  productSkuSnapshot: string;
  productNameSnapshot: string;
  quantity: number;
  esBonificado: boolean;
  referenceUnitPrice: string;
  unitPrice: string;
  lineTotal: string;
  isCustomItem?: boolean;
  customBrandHint?: string | null;
}

export interface LocalOrder {
  id: string;
  idempotencyKey: string;
  tempCode: string;
  officialNumber?: string;
  status?: 'CONFIRMED' | 'CANCELLED';
  cancelReason?: string;
  customerId: string;
  paymentCondition: 'UNPAID_CC' | 'PAID_FULL' | 'PARTIAL_PAYMENT';
  subtotalGross: string;
  vatRate?: string;
  vatAmount?: string;
  totalBonifiedValue: string;
  totalAmount: string;
  paidAmount: string;
  pendingAmount: string;
  customerPreviousBalance: string;
  customerResultingBalance: string;
  notes?: string;
  syncStatus: 'PENDING' | 'SYNCED' | 'ERROR';
  syncError?: string;
  publicPdfUrl?: string;
  whatsappClickToChatUrl?: string;
  createdOfflineAt: string;
  items: LocalOrderItem[];
  initialPayment?: {
    id: string;
    tempCode: string;
    amount: string;
    paymentMethod: string;
    reference?: string;
  };
}

export interface LocalPayment {
  id: string;
  idempotencyKey: string;
  tempCode: string;
  officialReceiptNumber?: string;
  customerId: string;
  orderNoteId?: string;
  amount: string;
  paymentMethod: string;
  reference?: string;
  notes?: string;
  syncStatus: 'PENDING' | 'SYNCED' | 'ERROR';
  syncError?: string;
  createdOfflineAt: string;
}

export interface LocalCatalogReview {
  id: string;
  orderNoteId: string;
  orderItemId: string;
  requestedName: string;
  requestedBrand?: string;
  soldPrice: string;
  quantity: number;
  status: 'PENDING_REVIEW' | 'APPROVED_MAPPED' | 'DISMISSED';
  resolutionNotes?: string;
  createdAt: string;
}

export interface OutboxItem {
  id: string;
  operationType: 'CREATE_ORDER' | 'CREATE_PAYMENT';
  entityId: string;
  idempotencyKey: string;
  payload: any;
  status: 'QUEUED' | 'SYNCING' | 'DONE' | 'ERROR';
  retryCount: number;
  lastError?: string;
  createdAt: string;
}

export interface AppMetadata {
  key: string;
  value: any;
}

class AlmeriaBeautyDexieDB extends Dexie {
  products!: Table<LocalProduct, string>;
  promotions!: Table<LocalPromotion, string>;
  customers!: Table<LocalCustomer, string>;
  orders_local!: Table<LocalOrder, string>;
  payments_local!: Table<LocalPayment, string>;
  catalog_reviews!: Table<LocalCatalogReview, string>;
  sync_outbox!: Table<OutboxItem, string>;
  app_metadata!: Table<AppMetadata, string>;

  constructor() {
    super('AlmeriaBeautyDB');
    this.version(1).stores({
      products: 'id, sku, name, category, isActive, updatedAt',
      promotions: 'id, code, name, isActive, updatedAt',
      customers: 'id, code, businessName, phoneWhatsapp, isActive, updatedAt',
      orders_local: 'id, idempotencyKey, tempCode, customerId, syncStatus, createdOfflineAt',
      payments_local: 'id, idempotencyKey, tempCode, customerId, syncStatus, createdOfflineAt',
      sync_outbox: 'id, operationType, entityId, idempotencyKey, status, createdAt',
      app_metadata: 'key',
    });

    this.version(2).stores({
      products: 'id, sku, name, category, brand, line, familyName, barcode, isActive, updatedAt',
      promotions: 'id, code, name, isActive, updatedAt',
      customers: 'id, code, businessName, phoneWhatsapp, zone, city, isActive, updatedAt',
      orders_local: 'id, idempotencyKey, tempCode, customerId, syncStatus, createdOfflineAt',
      payments_local: 'id, idempotencyKey, tempCode, customerId, syncStatus, createdOfflineAt',
      catalog_reviews: 'id, orderNoteId, requestedName, status, createdAt',
      sync_outbox: 'id, operationType, entityId, idempotencyKey, status, createdAt',
      app_metadata: 'key',
    });
  }
}

export const db = new AlmeriaBeautyDexieDB();
