import React, { useState } from 'react';
import { LocalProduct, LocalPromotion } from '../../db/dexie.db';
import { PromotionComboCard } from './PromotionComboCard';
import { Search, X, Plus, Sparkles } from 'lucide-react';

interface ProductGridProps {
  products: LocalProduct[];
  promotions: LocalPromotion[];
  onAddProduct: (product: LocalProduct) => void;
  onDeployCombo: (promo: LocalPromotion) => void;
}

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  promotions,
  onAddProduct,
  onDeployCombo,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('TODOS');

  // Obtener categorías únicas
  const categories = ['TODOS', ...Array.from(new Set(products.map((p) => p.category)))];

  const filteredProducts = products.filter((p) => {
    if (!p.isActive) return false;
    const matchesCategory = selectedCategory === 'TODOS' || p.category === selectedCategory;
    if (!matchesCategory) return false;

    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      p.name.toLowerCase().includes(term) ||
      p.sku.toLowerCase().includes(term) ||
      (p.description && p.description.toLowerCase().includes(term))
    );
  });

  const filteredPromotions = promotions.filter((pr) => {
    if (!pr.isActive) return false;
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return pr.name.toLowerCase().includes(term) || pr.code.toLowerCase().includes(term);
  });

  return (
    <div className="flex flex-col h-full bg-slate-100 p-3">
      {/* Barra de Búsqueda Instantánea */}
      <div className="relative mb-3">
        <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Buscar producto por nombre o SKU..."
          className="w-full h-12 pl-11 pr-10 bg-white border border-slate-300 rounded-xl text-sm font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Selector de Categorías (Pills Táctiles Grandes) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none shrink-0">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`h-10 px-4 rounded-xl text-xs font-bold whitespace-nowrap transition active:scale-95 ${
              selectedCategory === cat
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}

        <button
          onClick={() => setSelectedCategory('COMBOS')}
          className={`h-10 px-4 rounded-xl text-xs font-black whitespace-nowrap flex items-center gap-1.5 transition active:scale-95 ${
            selectedCategory === 'COMBOS'
              ? 'bg-purple-600 text-white shadow-md'
              : 'bg-purple-50 text-purple-800 hover:bg-purple-100 border border-purple-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          <span>COMBOS ({promotions.length})</span>
        </button>
      </div>

      {/* Grid de Productos o Combos */}
      <div className="flex-1 overflow-y-auto mt-2 pr-1">
        {selectedCategory === 'COMBOS' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredPromotions.length === 0 ? (
              <div className="col-span-2 py-12 text-center text-slate-400 text-sm">
                No hay promociones activas registradas.
              </div>
            ) : (
              filteredPromotions.map((promo) => (
                <PromotionComboCard
                  key={promo.id}
                  promotion={promo}
                  allProducts={products}
                  onDeploy={onDeployCombo}
                />
              ))
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredProducts.length === 0 ? (
              <div className="col-span-3 py-12 text-center text-slate-400 text-sm">
                No se encontraron productos coincidentes.
              </div>
            ) : (
              filteredProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono mb-1">
                      <span>{prod.sku}</span>
                      <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-[10px]">
                        {prod.category}
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2">
                      {prod.name}
                    </h4>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-base font-extrabold text-slate-900 font-mono">
                      ${Number(prod.basePrice).toFixed(2)}
                    </span>

                    <button
                      type="button"
                      onClick={() => onAddProduct(prod)}
                      className="h-10 px-3 bg-sky-600 hover:bg-sky-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-sm flex items-center gap-1 transition"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Agregar</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
