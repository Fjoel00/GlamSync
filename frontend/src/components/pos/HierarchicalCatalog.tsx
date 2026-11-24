import React, { useState, useMemo } from 'react';
import { LocalProduct, LocalPromotion } from '../../db/dexie.db';
import { Search, Plus, Layers, Sparkles, PlusCircle, Tag, Grid } from 'lucide-react';
import { VariantMatrixModal } from './VariantMatrixModal';
import { CustomItemModal } from './CustomItemModal';
import { PromotionComboCard } from './PromotionComboCard';

interface HierarchicalCatalogProps {
  products: LocalProduct[];
  promotions: LocalPromotion[];
  onAddProduct: (product: LocalProduct, quantity?: number) => void;
  onDeployCombo: (promo: LocalPromotion) => void;
  onAddCustomItem: (name: string, price: number, quantity: number, brandHint?: string) => void;
  onAddMatrixShades: (entries: Array<{ product: LocalProduct; quantity: number }>) => void;
}

export const HierarchicalCatalog: React.FC<HierarchicalCatalogProps> = ({
  products,
  promotions,
  onAddProduct,
  onDeployCombo,
  onAddCustomItem,
  onAddMatrixShades,
}) => {
  const [selectedBrand, setSelectedBrand] = useState<string>('TODAS');
  const [selectedCategory, setSelectedCategory] = useState<string>('TODAS');
  const [search, setSearch] = useState<string>('');
  const [activeMatrixFamily, setActiveMatrixFamily] = useState<{ familyName: string; brand: string; variants: LocalProduct[] } | null>(null);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

  // Extraer lista única de marcas ordenadas
  const brands = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.brand && p.brand.trim()) set.add(p.brand.trim());
    });
    return ['TODAS', ...Array.from(set).sort()];
  }, [products]);

  // Extraer lista única de categorías
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    return ['TODAS', ...Array.from(set).sort()];
  }, [products]);

  // Agrupamiento por familia de productos
  const familyGroups = useMemo(() => {
    let list = products.filter((p) => p.isActive);

    if (selectedBrand !== 'TODAS') {
      list = list.filter((p) => p.brand === selectedBrand);
    }
    if (selectedCategory !== 'TODAS') {
      list = list.filter((p) => p.category === selectedCategory);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.includes(q)) ||
          (p.familyName && p.familyName.toLowerCase().includes(q)),
      );
    }

    // Agrupar por familyName
    const groups = new Map<string, { familyName: string; brand: string; category: string; items: LocalProduct[] }>();

    for (const prod of list) {
      const famKey = `${prod.brand}__${prod.familyName || prod.name}`;
      if (!groups.has(famKey)) {
        groups.set(famKey, {
          familyName: prod.familyName || prod.name,
          brand: prod.brand,
          category: prod.category,
          items: [],
        });
      }
      groups.get(famKey)!.items.push(prod);
    }

    return Array.from(groups.values());
  }, [products, selectedBrand, selectedCategory, search]);

  const activePromotions = useMemo(() => {
    if (selectedBrand !== 'TODAS' && selectedBrand !== 'GENERAL') return [];
    return promotions.filter((p) => p.isActive);
  }, [promotions, selectedBrand]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-canvas">
      {/* 1. Barra de Búsqueda y Acción Rápida */}
      <div className="p-3 bg-surface border-b border-border shrink-0 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, tono, SKU o código de barras..."
            className="w-full h-9 pl-9 pr-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
          />
        </div>

        {/* Botón "+ No Catalogado" */}
        <button
          type="button"
          onClick={() => setIsCustomModalOpen(true)}
          className="h-9 px-3 bg-coral-50 hover:bg-coral-100 border border-coral-200 text-coral-600 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 active:scale-95"
          title="Agregar ítem no registrado en catálogo"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">No Catalogado</span>
        </button>
      </div>

      {/* 2. Filtro Horizontal de Marcas */}
      <div className="px-3 py-2 bg-surface border-b border-border shrink-0 overflow-x-auto no-scrollbar flex items-center gap-1.5">
        <span className="text-[10px] font-bold text-ink-muted uppercase mr-1 shrink-0">Marca:</span>
        {brands.map((brand) => (
          <button
            key={brand}
            onClick={() => setSelectedBrand(brand)}
            className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition shrink-0 ${
              selectedBrand === brand
                ? 'bg-obsidian text-white shadow-sm'
                : 'bg-canvas text-ink-secondary hover:bg-surface-muted hover:text-ink-primary border border-border'
            }`}
          >
            {brand}
          </button>
        ))}
      </div>

      {/* 3. Filtro Secundario de Categorías */}
      <div className="px-3 py-1.5 bg-canvas/80 border-b border-border shrink-0 overflow-x-auto no-scrollbar flex items-center gap-1.5">
        <span className="text-[10px] font-bold text-ink-muted uppercase mr-1 shrink-0">Línea:</span>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap transition shrink-0 ${
              selectedCategory === cat
                ? 'bg-coral-500 text-white font-bold'
                : 'bg-surface text-ink-secondary hover:text-ink-primary border border-border/60'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 4. Lista Principal de Familias y Productos */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Promociones / Combos si aplica */}
        {activePromotions.length > 0 && !search && selectedCategory === 'TODAS' && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-coral-500" />
              <h3 className="font-bold text-xs uppercase tracking-wider text-ink-primary">
                Promociones Especiales y Combos
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {activePromotions.map((promo) => (
                <PromotionComboCard
                  key={promo.id}
                  promotion={promo}
                  allProducts={products}
                  onDeploy={() => onDeployCombo(promo)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Familias de Productos */}
        {familyGroups.length === 0 ? (
          <div className="py-12 text-center text-ink-muted">
            <Tag className="w-10 h-10 mx-auto mb-2 text-ink-muted/50" />
            <p className="font-bold text-xs text-ink-secondary">No se encontraron productos coincidentes</p>
            <p className="text-[11px] mt-1">Prueba con otra marca o agrega un artículo no catalogado.</p>
          </div>
        ) : (
          familyGroups.map((group) => {
            const hasMultipleVariants = group.items.length > 1;
            const isMassiveMatrix = group.items.length >= 4;

            return (
              <div
                key={`${group.brand}__${group.familyName}`}
                className="bg-surface rounded-xl border border-border p-3 shadow-card"
              >
                {/* Cabecera de la Familia */}
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-border/70">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded bg-canvas text-ink-secondary border border-border">
                      {group.brand}
                    </span>
                    <h4 className="font-bold text-xs text-ink-primary truncate">
                      {group.familyName}
                    </h4>
                    <span className="text-[10px] text-ink-muted">
                      ({group.items.length} {group.items.length === 1 ? 'presentación' : 'tonos'})
                    </span>
                  </div>

                  {/* Si es una familia con múltiples tonos (ej. Tintes), botón para abrir Matriz */}
                  {isMassiveMatrix && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveMatrixFamily({
                          familyName: group.familyName,
                          brand: group.brand,
                          variants: group.items,
                        })
                      }
                      className="px-2.5 py-1 bg-coral-50 hover:bg-coral-100 border border-coral-200 text-coral-600 rounded-lg text-[11px] font-bold transition flex items-center gap-1 shrink-0"
                    >
                      <Grid className="w-3.5 h-3.5" />
                      <span>Matriz de Tonos</span>
                    </button>
                  )}
                </div>

                {/* Grilla de Ítems / Presentaciones Individuales */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {group.items.slice(0, isMassiveMatrix ? 3 : 12).map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-lg bg-canvas border border-border/70 flex items-center justify-between gap-2 hover:border-coral-200 transition"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-ink-muted font-bold">
                            {item.sku}
                          </span>
                          {item.format && (
                            <span className="text-[10px] text-ink-secondary font-medium">
                              {item.format}
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-xs text-ink-primary leading-tight truncate mt-0.5">
                          {item.name}
                        </p>
                        <p className="font-mono text-xs font-extrabold text-coral-600 mt-0.5">
                          {Number(item.basePrice).toFixed(2)} €
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onAddProduct(item, 1)}
                        className="w-8 h-8 rounded-lg bg-surface border border-border text-ink-primary hover:bg-coral-50 hover:text-coral-600 hover:border-coral-200 flex items-center justify-center shrink-0 active:scale-95 transition shadow-sm"
                        title="Agregar 1 unidad"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Aviso para familias masivas si se muestran solo las primeras */}
                {isMassiveMatrix && (
                  <div className="mt-2 pt-2 border-t border-border/50 text-center">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveMatrixFamily({
                          familyName: group.familyName,
                          brand: group.brand,
                          variants: group.items,
                        })
                      }
                      className="text-xs text-coral-600 hover:underline font-bold inline-flex items-center gap-1"
                    >
                      <span>Ver los {group.items.length} tonos en la Matriz Rápida</span>
                      <span>&rarr;</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Modal Matriz de Tonos si está activa */}
      {activeMatrixFamily && (
        <VariantMatrixModal
          familyName={activeMatrixFamily.familyName}
          brand={activeMatrixFamily.brand}
          variants={activeMatrixFamily.variants}
          onAddMatrixShades={onAddMatrixShades}
          onClose={() => setActiveMatrixFamily(null)}
        />
      )}

      {/* Modal Artículo No Catalogado */}
      {isCustomModalOpen && (
        <CustomItemModal
          onAddCustomItem={onAddCustomItem}
          onClose={() => setIsCustomModalOpen(false)}
        />
      )}
    </div>
  );
};
