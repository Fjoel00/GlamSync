import React, { useState } from 'react';
import { CartItem } from '../../store/cart.store';
import { Minus, Plus, Trash2, Gift, AlertCircle, Pencil, Check, X } from 'lucide-react';
import Decimal from 'decimal.js';

interface OrderLineItemProps {
  item: CartItem;
  hasBonifiedChild: boolean;
  onUpdateQty: (delta: number) => void;
  onUpdatePrice?: (newPrice: string) => void;
  onAddBonification: () => void;
  onRemove: () => void;
}

export const OrderLineItem: React.FC<OrderLineItemProps> = ({
  item,
  hasBonifiedChild,
  onUpdateQty,
  onUpdatePrice,
  onAddBonification,
  onRemove,
}) => {
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState(item.unitPrice);

  const isPriceModified = !new Decimal(item.unitPrice || 0).equals(
    new Decimal(item.referenceUnitPrice || 0),
  );

  const handleSavePrice = () => {
    const num = Number(priceDraft.replace(',', '.'));
    if (Number.isFinite(num) && num >= 0 && onUpdatePrice) {
      onUpdatePrice(new Decimal(num).toFixed(2));
      setIsEditingPrice(false);
    }
  };

  return (
    <div className="bg-surface border border-border rounded-xl p-3 shadow-card hover:border-border-strong transition my-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-mono text-ink-muted font-bold">{item.productSku}</span>
            {item.promotionId && (
              <span className="bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold px-1.5 py-0.2 rounded">
                COMBO
              </span>
            )}
            {item.isCustomItem && (
              <span className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold px-1.5 py-0.2 rounded flex items-center gap-1">
                <AlertCircle className="w-3 h-3 text-amber-600" />
                <span>PENDIENTE CATALOGAR</span>
              </span>
            )}
            {isPriceModified && !item.isCustomItem && (
              <span className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold px-1.5 py-0.2 rounded">
                PRECIO EDITADO
              </span>
            )}
          </div>
          <h4 className="font-bold text-ink-primary text-sm truncate mt-0.5">{item.productName}</h4>

          {/* Precio unitario editable en 1 toque */}
          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
            {isEditingPrice && onUpdatePrice ? (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={priceDraft}
                  onChange={(e) => setPriceDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSavePrice();
                    if (e.key === 'Escape') setIsEditingPrice(false);
                  }}
                  className="w-20 h-7 px-2 rounded-lg border-2 border-coral-500 bg-canvas font-mono text-xs font-bold text-ink-primary focus:outline-none"
                  autoFocus
                  aria-label="Editar precio unitario sin IVA"
                />
                <span className="text-[11px] text-ink-muted">€</span>
                <button
                  type="button"
                  onClick={handleSavePrice}
                  className="w-7 h-7 rounded-lg bg-coral-500 text-white flex items-center justify-center hover:bg-coral-600"
                  title="Guardar precio"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingPrice(false)}
                  className="w-7 h-7 rounded-lg bg-canvas border border-border text-ink-secondary flex items-center justify-center hover:bg-surface-muted"
                  title="Cancelar"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!onUpdatePrice}
                onClick={() => {
                  setPriceDraft(item.unitPrice);
                  setIsEditingPrice(true);
                }}
                className="group inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-coral-600 font-mono font-semibold transition rounded-md px-1.5 py-0.5 -ml-1.5 hover:bg-coral-50"
                title="Tocar para modificar el precio unitario manualmente"
              >
                <span>{Number(item.unitPrice).toFixed(2)} € / ud.</span>
                {isPriceModified && !item.isCustomItem && (
                  <span className="text-[10px] line-through text-ink-muted">
                    {Number(item.referenceUnitPrice).toFixed(2)} €
                  </span>
                )}
                {onUpdatePrice && (
                  <Pencil className="w-3 h-3 text-ink-muted group-hover:text-coral-600" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Total de Línea (Base sin IVA) */}
        <div className="text-right shrink-0">
          <span className="text-sm font-extrabold text-ink-primary font-mono block tabular-nums">
            {Number(item.lineTotal).toFixed(2)} €
          </span>
          <span className="text-[10px] text-ink-muted font-medium">sin IVA</span>
        </div>
      </div>

      <div className="mt-2.5 pt-2 border-t border-border flex items-center justify-between gap-2">
        {/* Botón "+ Bonificar" (Mecánica 3+3) */}
        {!item.promotionId && (
          <button
            type="button"
            onClick={onAddBonification}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition active:scale-95 ${
              hasBonifiedChild
                ? 'bg-safe-bg text-safe hover:bg-emerald-100 border border-safe/30'
                : 'bg-safe text-white hover:bg-emerald-700 shadow-sm'
            }`}
            title="Agregar línea bonificada (3+3 / Regalo)"
          >
            <Gift className="w-3.5 h-3.5" />
            <span>{hasBonifiedChild ? '+ Más Bonif.' : '+ Bonificar (3+3)'}</span>
          </button>
        )}

        <div className="flex items-center gap-2 ml-auto">
          <div className="flex items-center bg-canvas border border-border rounded-xl overflow-hidden shadow-inner">
            <button
              type="button"
              onClick={() => onUpdateQty(-1)}
              className="w-9 h-9 flex items-center justify-center text-ink-secondary hover:bg-surface-muted active:scale-95 transition"
              aria-label="Restar unidad"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-9 text-center text-xs font-extrabold text-ink-primary font-mono tabular-nums">
              {item.quantity}
            </span>
            <button
              type="button"
              onClick={() => onUpdateQty(1)}
              className="w-9 h-9 flex items-center justify-center text-ink-secondary hover:bg-surface-muted active:scale-95 transition"
              aria-label="Sumar unidad"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onRemove}
            className="w-9 h-9 flex items-center justify-center text-ink-muted hover:text-red-500 rounded-xl hover:bg-red-50 transition"
            title="Eliminar ítem"
            aria-label="Eliminar ítem"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
