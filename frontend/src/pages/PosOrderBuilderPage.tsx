import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, LocalOrder } from '../db/dexie.db';
import { useCartStore } from '../store/cart.store';
import { useAuthStore } from '../store/auth.store';
import { LocalOrderRepository } from '../db/repositories/local-order.repo';
import { SyncManager } from '../sync/sync-manager';
import { CustomerSelectorBar } from '../components/pos/CustomerSelectorBar';
import { HierarchicalCatalog } from '../components/pos/HierarchicalCatalog';
import { OrderLineItem } from '../components/pos/OrderLineItem';
import { BonifiedChildLineItem } from '../components/pos/BonifiedChildLineItem';
import { CheckoutPaymentModal } from '../components/pos/CheckoutPaymentModal';
import { OrderSuccessReceiptModal } from '../components/pos/OrderSuccessReceiptModal';
import { ShoppingCart, Trash2, ArrowRight, AlertCircle, Sparkles, ChevronUp, X } from 'lucide-react';
import Decimal from 'decimal.js';

interface PosOrderBuilderPageProps {
  onOpenLedger: (customerId: string) => void;
}

export const PosOrderBuilderPage: React.FC<PosOrderBuilderPageProps> = ({ onOpenLedger }) => {
  const { user } = useAuthStore();
  const {
    selectedCustomerId,
    items,
    notes,
    addProduct,
    addBonificationToLine,
    deployPromotionCombo,
    addMatrixShades,
    addCustomItem,
    updateQuantity,
    removeItem,
    clearCart,
    getSubtotalGross,
    getTotalBonifiedValue,
    getTotalAmount,
  } = useCartStore();

  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<LocalOrder | null>(null);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);

  const products = useLiveQuery(() => db.products.toArray(), [], []);
  const promotions = useLiveQuery(() => db.promotions.toArray(), [], []);
  const customers = useLiveQuery(() => db.customers.toArray(), [], []);

  const selectedCustomer = customers?.find((c) => c.id === selectedCustomerId);

  const subtotalGross = getSubtotalGross();
  const totalBonifiedValue = getTotalBonifiedValue();
  const totalAmount = getTotalAmount();

  const totalItemCount = items.reduce((acc, it) => acc + it.quantity, 0);

  const handleConfirmOrder = async (paymentData: {
    paymentCondition: 'UNPAID_CC' | 'PAID_FULL' | 'PARTIAL_PAYMENT';
    paidAmount: string;
    paymentMethod: string;
    reference?: string;
    notes?: string;
  }) => {
    if (!selectedCustomerId) return;

    const savedOrder = await LocalOrderRepository.saveOrderOffline({
      devicePrefix: user?.devicePrefix || '76',
      customerId: selectedCustomerId,
      paymentCondition: paymentData.paymentCondition,
      subtotalGross,
      totalBonifiedValue,
      totalAmount,
      paidAmount: paymentData.paidAmount,
      notes: paymentData.notes || notes,
      items: items.map((it) => ({
        cartItemId: it.cartItemId,
        productId: it.productId,
        promotionId: it.promotionId,
        parentLineId: it.parentLineId,
        productSkuSnapshot: it.productSku,
        productNameSnapshot: it.productName,
        quantity: it.quantity,
        esBonificado: it.esBonificado,
        referenceUnitPrice: it.referenceUnitPrice,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
        isCustomItem: it.isCustomItem,
        customBrandHint: it.customBrandHint,
      })),
      initialPayment:
        paymentData.paymentCondition !== 'UNPAID_CC' && new Decimal(paymentData.paidAmount).greaterThan(0)
          ? {
              amount: paymentData.paidAmount,
              paymentMethod: paymentData.paymentMethod,
              reference: paymentData.reference,
            }
          : undefined,
    });

    SyncManager.drainOutbox().catch(() => {});

    setIsCheckoutOpen(false);
    setIsMobileCartOpen(false);
    setConfirmedOrder(savedOrder);
  };

  const handleNewOrder = () => {
    setConfirmedOrder(null);
    clearCart();
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-canvas">
      {/* Barra de Selección y Estado del Salón/Cliente */}
      <CustomerSelectorBar onOpenLedger={onOpenLedger} />

      {/* Contenedor Responsivo: Split en lg+, Tabs/Drawer en móvil y portrait */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Lado Izquierdo: Catálogo Jerárquico Editorial */}
        <div className="flex-1 lg:w-[56%] border-r border-border overflow-hidden flex flex-col bg-canvas pb-20 md:pb-0">
          <HierarchicalCatalog
            products={products || []}
            promotions={promotions || []}
            onAddProduct={(prod) => addProduct(prod, 1)}
            onDeployCombo={(promo) => deployPromotionCombo(promo, products || [])}
            onAddCustomItem={addCustomItem}
            onAddMatrixShades={addMatrixShades}
          />
        </div>

        {/* Lado Derecho (Desktop lg+): Constructor del Albarán */}
        <div className="hidden lg:flex lg:w-[44%] flex-col bg-surface overflow-hidden border-l border-border shadow-card">
          {/* Cabecera del Albarán */}
          <div className="p-3.5 border-b border-border bg-canvas flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-coral-50 flex items-center justify-center text-coral-500">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <h2 className="font-bold text-ink-primary text-xs uppercase tracking-wider">
                Albarán de Entrega Actual
              </h2>
              <span className="bg-canvas border border-border text-ink-secondary font-bold px-2 py-0.5 rounded-full text-xs font-mono">
                {items.length} {items.length === 1 ? 'línea' : 'líneas'} ({totalItemCount} uds)
              </span>
            </div>

            {items.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-bold text-ink-muted hover:text-red-500 flex items-center gap-1 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Vaciar</span>
              </button>
            )}
          </div>

          {/* Lista de Renglones */}
          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-ink-muted p-6 text-center">
                <ShoppingCart className="w-12 h-12 text-ink-muted/40 mb-2 stroke-[1.5]" />
                <p className="font-bold text-sm text-ink-primary">El albarán está vacío</p>
                <p className="text-xs text-ink-secondary mt-1 max-w-xs leading-relaxed">
                  Haz clic en los productos del catálogo, abre la matriz de tonos o añade un artículo no catalogado para comenzar.
                </p>
              </div>
            ) : (
              items.map((item) => {
                if (item.esBonificado) {
                  return (
                    <BonifiedChildLineItem
                      key={item.cartItemId}
                      item={item}
                      onUpdateQty={(delta) => updateQuantity(item.cartItemId, delta, false)}
                      onSetExactQty={(qty) => updateQuantity(item.cartItemId, qty, true)}
                      onRemove={() => removeItem(item.cartItemId)}
                    />
                  );
                }

                const hasBonifiedChild = items.some((i) => i.parentLineId === item.cartItemId);
                return (
                  <OrderLineItem
                    key={item.cartItemId}
                    item={item}
                    hasBonifiedChild={hasBonifiedChild}
                    onUpdateQty={(delta) => updateQuantity(item.cartItemId, delta, false)}
                    onAddBonification={() => addBonificationToLine(item.cartItemId)}
                    onRemove={() => removeItem(item.cartItemId)}
                  />
                );
              })
            )}
          </div>

          {/* Pie con Resumen en Euros y Botón de Emisión */}
          <div className="p-4 bg-canvas border-t border-border shrink-0">
            <div className="space-y-1.5 text-xs mb-3.5">
              <div className="flex justify-between text-ink-secondary">
                <span>Subtotal Mercadería Vendida:</span>
                <span className="font-mono font-bold tabular-nums">{subtotalGross} €</span>
              </div>

              {new Decimal(totalBonifiedValue).greaterThan(0) && (
                <div className="flex justify-between text-safe font-bold bg-safe-bg px-2.5 py-1 rounded-lg border border-safe/20">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Mercadería Bonificada 3+3 (Regalo):</span>
                  </span>
                  <span className="font-mono tabular-nums">+{totalBonifiedValue} €</span>
                </div>
              )}

              <div className="flex justify-between text-ink-primary font-black text-sm pt-2 border-t border-border">
                <span>TOTAL A COBRAR EN ALBARÁN:</span>
                <span className="font-mono text-xl text-coral-600 tabular-nums">{totalAmount} €</span>
              </div>
            </div>

            <button
              type="button"
              disabled={items.length === 0 || !selectedCustomerId}
              onClick={() => setIsCheckoutOpen(true)}
              className="w-full h-13 bg-coral-500 hover:bg-coral-600 active:scale-[0.99] text-white font-bold text-sm uppercase tracking-wider rounded-xl shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none"
            >
              <span>CONFIRMAR Y EMITIR ALBARÁN</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {!selectedCustomerId && items.length > 0 && (
              <p className="text-[11px] text-amber-700 font-bold flex items-center justify-center gap-1 mt-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Selecciona un salón en la barra superior antes de confirmar.</span>
              </p>
            )}
          </div>
        </div>

        {/* Barra Flotante para Móviles (< lg) que despliega el Albarán */}
        <div className="lg:hidden fixed bottom-14 left-0 right-0 p-3 bg-surface/95 backdrop-blur-md border-t border-border flex items-center justify-between z-30 shadow-floating">
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <div className="w-10 h-10 rounded-xl bg-coral-500 text-white flex items-center justify-center font-bold">
                <ShoppingCart className="w-5 h-5" />
              </div>
              {totalItemCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-obsidian text-white text-[10px] font-mono font-bold w-5 h-5 rounded-full flex items-center justify-center">
                  {totalItemCount}
                </span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-ink-secondary block font-medium">Total Pedido</span>
              <span className="text-base font-extrabold font-mono text-ink-primary tabular-nums">
                {totalAmount} €
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMobileCartOpen(true)}
              className="h-10 px-3 bg-canvas border border-border text-ink-primary font-bold text-xs rounded-xl flex items-center gap-1"
            >
              <span>Ver Líneas</span>
              <ChevronUp className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={items.length === 0 || !selectedCustomerId}
              onClick={() => setIsCheckoutOpen(true)}
              className="h-10 px-4 bg-coral-500 hover:bg-coral-600 text-white font-bold text-xs rounded-xl shadow-sm disabled:opacity-40"
            >
              Cerrar
            </button>
          </div>
        </div>

        {/* Modal / Bottom Sheet para Móviles de las Líneas del Albarán */}
        {isMobileCartOpen && (
          <div className="lg:hidden fixed inset-0 z-50 bg-obsidian/75 backdrop-blur-sm flex flex-col justify-end animate-in fade-in duration-150">
            <div className="bg-surface rounded-t-3xl max-h-[85vh] flex flex-col shadow-floating border-t border-border">
              <div className="p-4 border-b border-border bg-canvas flex items-center justify-between rounded-t-3xl">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-coral-500" />
                  <h3 className="font-bold text-sm text-ink-primary">
                    Detalle del Albarán ({items.length} líneas)
                  </h3>
                </div>
                <button
                  onClick={() => setIsMobileCartOpen(false)}
                  className="p-1.5 text-ink-muted hover:text-ink-primary rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1">
                {items.map((item) =>
                  item.esBonificado ? (
                    <BonifiedChildLineItem
                      key={item.cartItemId}
                      item={item}
                      onUpdateQty={(delta) => updateQuantity(item.cartItemId, delta, false)}
                      onSetExactQty={(qty) => updateQuantity(item.cartItemId, qty, true)}
                      onRemove={() => removeItem(item.cartItemId)}
                    />
                  ) : (
                    <OrderLineItem
                      key={item.cartItemId}
                      item={item}
                      hasBonifiedChild={items.some((i) => i.parentLineId === item.cartItemId)}
                      onUpdateQty={(delta) => updateQuantity(item.cartItemId, delta, false)}
                      onAddBonification={() => addBonificationToLine(item.cartItemId)}
                      onRemove={() => removeItem(item.cartItemId)}
                    />
                  ),
                )}
              </div>

              <div className="p-4 bg-canvas border-t border-border">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-xs text-ink-secondary font-bold">TOTAL NOTA:</span>
                  <span className="text-lg font-black font-mono text-coral-600">{totalAmount} €</span>
                </div>
                <button
                  type="button"
                  disabled={items.length === 0 || !selectedCustomerId}
                  onClick={() => {
                    setIsMobileCartOpen(false);
                    setIsCheckoutOpen(true);
                  }}
                  className="w-full h-12 bg-coral-500 text-white font-bold text-sm rounded-xl shadow-sm"
                >
                  Continuar al Cobro
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal de Cierre y Liquidación */}
      {isCheckoutOpen && selectedCustomer && (
        <CheckoutPaymentModal
          customer={selectedCustomer}
          subtotalGross={subtotalGross}
          totalBonifiedValue={totalBonifiedValue}
          totalAmount={totalAmount}
          onConfirmOrder={handleConfirmOrder}
          onClose={() => setIsCheckoutOpen(false)}
        />
      )}

      {/* Modal de Éxito y Comprobante Oficial */}
      {confirmedOrder && selectedCustomer && (
        <OrderSuccessReceiptModal
          order={confirmedOrder}
          customer={selectedCustomer}
          onNewOrder={handleNewOrder}
        />
      )}
    </div>
  );
};
