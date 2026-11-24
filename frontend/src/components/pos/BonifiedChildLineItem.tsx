import React from 'react';
import { CartItem } from '../../store/cart.store';
import { Gift, Minus, Plus, Trash2 } from 'lucide-react';
import Decimal from 'decimal.js';

interface BonifiedChildLineItemProps {
  item: CartItem;
  onUpdateQty: (delta: number) => void;
  onSetExactQty: (qty: number) => void;
  onRemove: () => void;
}

export const BonifiedChildLineItem: React.FC<BonifiedChildLineItemProps> = ({
  item,
  onUpdateQty,
  onSetExactQty,
  onRemove,
}) => {
  const savings = new Decimal(item.referenceUnitPrice || 0).times(item.quantity).toFixed(2);

  return (
    <div className="ml-3 pl-3 py-2 pr-2.5 bg-safe-bg border-l-4 border-safe rounded-r-xl border-y border-r border-safe/20 my-1 flex items-center justify-between">
      <div className="flex-1 truncate mr-2">
        <div className="flex items-center gap-1.5">
          <Gift className="w-3.5 h-3.5 text-safe shrink-0" />
          <span className="text-xs font-black text-safe tracking-wide uppercase">
            BONIFICADO (0,00 €)
          </span>
          <span className="text-[11px] text-emerald-800/80 font-mono">
            (Ahorro: {savings} €)
          </span>
        </div>
        <p className="text-xs text-ink-primary truncate font-medium mt-0.5">{item.productName}</p>

        {/* Píldoras rápidas para bonificar 1, 2, 3 o 6 de un solo toque */}
        <div className="flex items-center gap-1 mt-1.5">
          <span className="text-[10px] text-ink-muted font-semibold mr-1">Fijar:</span>
          {[1, 2, 3, 6, 12].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => onSetExactQty(num)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border transition ${
                item.quantity === num
                  ? 'bg-safe text-white border-safe shadow-sm'
                  : 'bg-surface text-safe border-safe/30 hover:bg-emerald-100'
              }`}
            >
              {num}
            </button>
          ))}
        </div>
      </div>

      {/* Controles de Cantidad y Borrado */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center bg-surface border border-safe/30 rounded-lg shadow-sm">
          <button
            type="button"
            onClick={() => onUpdateQty(-1)}
            className="w-8 h-8 flex items-center justify-center text-ink-secondary hover:bg-safe-bg active:scale-95 transition"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="w-8 text-center text-xs font-bold text-ink-primary font-mono tabular-nums">
            {item.quantity}
          </span>
          <button
            type="button"
            onClick={() => onUpdateQty(1)}
            className="w-8 h-8 flex items-center justify-center text-ink-secondary hover:bg-safe-bg active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onRemove}
          className="p-1.5 text-ink-muted hover:text-red-500 rounded-lg transition"
          title="Quitar bonificación"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
