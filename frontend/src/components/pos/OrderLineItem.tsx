import React from 'react';
import { CartItem } from '../../store/cart.store';
import { Minus, Plus, Trash2, Gift, AlertCircle } from 'lucide-react';

interface OrderLineItemProps {
  item: CartItem;
  hasBonifiedChild: boolean;
  onUpdateQty: (delta: number) => void;
  onAddBonification: () => void;
  onRemove: () => void;
}

export const OrderLineItem: React.FC<OrderLineItemProps> = ({
  item,
  hasBonifiedChild,
  onUpdateQty,
  onAddBonification,
  onRemove,
}) => {
  return (
    <div className="bg-surface border border-border rounded-xl p-3 shadow-card hover:border-border-strong transition my-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 truncate">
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
                <span>NO CATALOGADO (CUARENTENA)</span>
              </span>
            )}
          </div>
          <h4 className="font-bold text-ink-primary text-sm truncate mt-0.5">{item.productName}</h4>
          <span className="text-xs text-ink-secondary font-mono font-medium">
            {Number(item.unitPrice).toFixed(2)} € c/u
          </span>
        </div>

        {/* Total de Línea */}
        <div className="text-right shrink-0">
          <span className="text-sm font-extrabold text-ink-primary font-mono block tabular-nums">
            {Number(item.lineTotal).toFixed(2)} €
          </span>
        </div>
      </div>

      <div className="mt-2.5 pt-2 border-t border-border flex items-center justify-between">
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
            <span>{hasBonifiedChild ? '+ Más Bonificados' : '+ Bonificar (3+3)'}</span>
          </button>
        )}

        <div className="flex items-center gap-2 ml-auto">
          {/* Stepper Táctil */}
          <div className="flex items-center bg-canvas border border-border rounded-xl overflow-hidden shadow-inner">
            <button
              type="button"
              onClick={() => onUpdateQty(-1)}
              className="w-9 h-9 flex items-center justify-center text-ink-secondary hover:bg-surface-muted active:scale-95 transition"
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
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onRemove}
            className="w-9 h-9 flex items-center justify-center text-ink-muted hover:text-red-500 rounded-xl hover:bg-red-50 transition"
            title="Eliminar ítem"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
