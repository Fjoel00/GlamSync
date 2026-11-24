import React from 'react';
import { LocalPromotion, LocalProduct } from '../../db/dexie.db';
import { Sparkles, Plus, Gift } from 'lucide-react';

interface PromotionComboCardProps {
  promotion: LocalPromotion;
  allProducts: LocalProduct[];
  onDeploy: (promo: LocalPromotion) => void;
}

export const PromotionComboCard: React.FC<PromotionComboCardProps> = ({
  promotion,
  allProducts,
  onDeploy,
}) => {
  const productMap = new Map(allProducts.map((p) => [p.id, p]));

  return (
    <div className="bg-surface border-2 border-coral/30 rounded-2xl p-4 shadow-soft hover:shadow-md transition flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="flex items-center gap-1 bg-coral text-white text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full tracking-wider shadow-sm font-mono">
            <Sparkles className="w-3 h-3 text-amber-200" />
            <span>COMBO ESPECIAL</span>
          </span>
          <span className="text-xs font-mono font-bold text-coral">{promotion.code}</span>
        </div>

        <h3 className="font-extrabold text-obsidian text-sm leading-snug">{promotion.name}</h3>
        {promotion.description && (
          <p className="text-xs text-muted mt-1 line-clamp-2">{promotion.description}</p>
        )}

        {/* Detalle de ítems incluidos */}
        <div className="mt-3 bg-canvas rounded-xl p-2.5 border border-border divide-y divide-border">
          {promotion.items.map((item, idx) => {
            const prod = productMap.get(item.productId);
            return (
              <div key={idx} className="flex items-center justify-between py-1 text-xs">
                <div className="flex items-center gap-1.5 truncate">
                  {item.esBonificado ? (
                    <Gift className="w-3.5 h-3.5 text-coral shrink-0" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-obsidian shrink-0"></span>
                  )}
                  <span className="text-obsidian font-medium truncate">
                    {item.quantity}x {prod?.name || 'Producto'}
                  </span>
                </div>
                {item.esBonificado ? (
                  <span className="text-[10px] font-bold text-coral bg-coral/10 px-1.5 py-0.5 rounded font-mono">
                    0,00 € (BONIF)
                  </span>
                ) : (
                  <span className="text-muted text-[11px] font-mono">
                    {Number(item.allocatedUnitPrice).toFixed(2)} € c/u
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
        <div>
          <span className="text-[10px] text-muted block uppercase tracking-wider font-bold">Precio Fijo Combo</span>
          <span className="text-xl font-black text-obsidian font-mono">
            {Number(promotion.promoPrice).toFixed(2)} €
          </span>
        </div>

        <button
          type="button"
          onClick={() => onDeploy(promotion)}
          className="h-10 px-4 bg-coral hover:bg-coral-dark text-white font-bold text-xs rounded-xl shadow-sm flex items-center gap-1.5 active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Agregar Combo</span>
        </button>
      </div>
    </div>
  );
};