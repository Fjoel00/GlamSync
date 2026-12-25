import React, { useState, useMemo } from 'react';
import { LocalProduct, LocalPromotion } from '../../db/dexie.db';
import {
  Search,
  Plus,
  Sparkles,
  PlusCircle,
  Tag,
  Grid,
  ChevronLeft,
  ChevronRight,
  Layers,
  X,
  Package,
} from 'lucide-react';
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

type BrowseMode = 'brands' | 'categories' | 'promos';

export const HierarchicalCatalog: React.FC<HierarchicalCatalogProps> = ({
  products,
  promotions,
  onAddProduct,
  onDeployCombo,
  onAddCustomItem,
  onAddMatrixShades,
}) => {
  const [browseMode, setBrowseMode] = useState<BrowseMode>('brands');
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const [activeMatrixFamily, setActiveMatrixFamily] = useState<{
    familyName: string;
    brand: string;
    variants: LocalProduct[];
  } | null>(null);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);
  const activePromotions = useMemo(() => promotions.filter((p) => p.isActive), [promotions]);

  // Resumen de marcas para tarjetas táctiles limpias (sin volcar 1000 productos de golpe)
  const brandSummaries = useMemo(() => {
    const map = new Map<
      string,
      { brand: string; productCount: number; families: Set<string>; categories: Set<string> }
    >();
    for (const p of activeProducts) {
      const b = (p.brand || 'GENERAL').trim();
      const entry = map.get(b) || {
        brand: b,
        productCount: 0,
        families: new Set<string>(),
        categories: new Set<string>(),
      };
      entry.productCount += 1;
      entry.families.add(p.familyName || p.name);
      if (p.category) entry.categories.add(p.category);
      map.set(b, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.productCount - a.productCount || a.brand.localeCompare(b.brand));
  }, [activeProducts]);

  // Resumen de líneas / categorías
  const categorySummaries = useMemo(() => {
    const map = new Map<
      string,
      { category: string; productCount: number; brands: Set<string>; families: Set<string> }
    >();
    for (const p of activeProducts) {
      const cat = (p.category || 'General').trim();
      const entry = map.get(cat) || {
        category: cat,
        productCount: 0,
        brands: new Set<string>(),
        families: new Set<string>(),
      };
      entry.productCount += 1;
      if (p.brand) entry.brands.add(p.brand);
      entry.families.add(`${p.brand}__${p.familyName || p.name}`);
      map.set(cat, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.productCount - a.productCount);
  }, [activeProducts]);

  // Sub-categorías disponibles dentro de la marca seleccionada
  const brandCategories = useMemo(() => {
    if (!selectedBrand) return [];
    const set = new Set<string>();
    activeProducts.forEach((p) => {
      if ((p.brand || 'GENERAL').trim() === selectedBrand && p.category) {
        set.add(p.category);
      }
    });
    return Array.from(set).sort();
  }, [activeProducts, selectedBrand]);

  const isSearching = search.trim().length > 0;
  const isDrilledDown = Boolean(selectedBrand) || (browseMode === 'categories' && Boolean(selectedCategory));

  // Familias filtradas para drill-down o búsqueda global
  const familyGroups = useMemo(() => {
    if (!isSearching && !isDrilledDown) return [];

    let list = activeProducts;
    if (selectedBrand) {
      list = list.filter((p) => (p.brand || 'GENERAL').trim() === selectedBrand);
    }
    if (selectedCategory) {
      list = list.filter((p) => (p.category || 'General').trim() === selectedCategory);
    }
    if (isSearching) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)) ||
          (p.familyName && p.familyName.toLowerCase().includes(q)),
      );
    }

    const groups = new Map<
      string,
      { familyName: string; brand: string; category: string; items: LocalProduct[] }
    >();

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

    return Array.from(groups.values()).sort((a, b) => a.familyName.localeCompare(b.familyName));
  }, [activeProducts, selectedBrand, selectedCategory, search, isSearching, isDrilledDown]);

  const handleResetDrillDown = () => {
    setSelectedBrand(null);
    setSelectedCategory(null);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-canvas">
      {/* 1. Barra superior: Buscador instantáneo + Producto no catalogado */}
      <div className="p-3 bg-surface border-b border-border shrink-0 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto, tono, SKU, marca o código de barras..."
              className="w-full h-10 pl-10 pr-9 bg-canvas border border-border rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
            />
            {isSearching && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-2.5 p-0.5 text-ink-muted hover:text-ink-primary rounded-md"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsCustomModalOpen(true)}
            aria-label="Agregar producto no catalogado"
            className="h-10 px-3.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 active:scale-95"
            title="Añadir producto no registrado (irá a pendientes de asignación)"
          >
            <PlusCircle className="w-4 h-4 text-amber-600" />
            <span className="hidden sm:inline">No catalogado</span>
          </button>
        </div>

        {/* 2. Selector de vista limpio (cuando no hay búsqueda ni drill-down) o Breadcrumb (cuando entras a una marca/línea) */}
        {!isSearching && !isDrilledDown ? (
          <div className="flex items-center gap-1.5 bg-canvas p-1 rounded-xl border border-border">
            <button
              type="button"
              onClick={() => setBrowseMode('brands')}
              className={`flex-1 h-8 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                browseMode === 'brands'
                  ? 'bg-surface text-coral-600 shadow-card'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Marcas ({brandSummaries.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setBrowseMode('categories')}
              className={`flex-1 h-8 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                browseMode === 'categories'
                  ? 'bg-surface text-coral-600 shadow-card'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Líneas ({categorySummaries.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setBrowseMode('promos')}
              className={`flex-1 h-8 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                browseMode === 'promos'
                  ? 'bg-surface text-coral-600 shadow-card'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Combos ({activePromotions.length})</span>
            </button>
          </div>
        ) : !isSearching && isDrilledDown ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleResetDrillDown}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-coral-600 hover:text-coral-700 bg-coral-50 border border-coral-200 px-3 py-1.5 rounded-xl transition active:scale-95"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{browseMode === 'brands' ? 'Todas las marcas' : 'Todas las líneas'}</span>
              </button>

              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-extrabold text-xs sm:text-sm text-ink-primary truncate">
                  {selectedBrand || selectedCategory}
                </span>
                <span className="text-[11px] font-mono text-ink-muted bg-canvas px-2 py-0.5 rounded-full border border-border shrink-0">
                  {familyGroups.length} {familyGroups.length === 1 ? 'familia' : 'familias'}
                </span>
              </div>
            </div>

            {/* Chips de sub-líneas dentro de una marca */}
            {selectedBrand && brandCategories.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border transition ${
                    !selectedCategory
                      ? 'bg-ink-primary text-white border-ink-primary'
                      : 'bg-canvas text-ink-secondary border-border hover:bg-surface-muted'
                  }`}
                >
                  Todas
                </button>
                {brandCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat === selectedCategory ? null : cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border transition ${
                      selectedCategory === cat
                        ? 'bg-coral-500 text-white border-coral-500'
                        : 'bg-canvas text-ink-secondary border-border hover:bg-surface-muted'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between text-[11px] text-ink-secondary">
            <span>
              Resultados para <strong className="text-ink-primary">"{search.trim()}"</strong>
            </span>
            <span className="font-mono font-bold text-coral-600">
              {familyGroups.length} {familyGroups.length === 1 ? 'familia' : 'familias'}
            </span>
          </div>
        )}
      </div>

      {/* 3. Contenido principal */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
        {/* A) PORTADA DE MARCAS (Landing limpio, sin ruido visual) */}
        {!isSearching && !isDrilledDown && browseMode === 'brands' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Elige una marca para ver sus productos (precios base sin IVA)
              </p>
            </div>

            {brandSummaries.length === 0 ? (
              <div className="py-16 text-center text-ink-muted bg-surface rounded-2xl border border-border">
                <Package className="w-10 h-10 mx-auto mb-2 text-ink-muted/40" />
                <p className="font-bold text-sm text-ink-primary">Catálogo vacío</p>
                <p className="text-xs mt-1">Sincroniza con el servidor o añade un producto no catalogado.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {brandSummaries.map((b) => {
                  const initials = b.brand
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join('')
                    .toUpperCase();
                  const previewCats = Array.from(b.categories).slice(0, 2).join(' · ');

                  return (
                    <button
                      key={b.brand}
                      type="button"
                      onClick={() => {
                        setSelectedBrand(b.brand);
                        setSelectedCategory(null);
                      }}
                      className="group bg-surface hover:bg-coral-50/40 border border-border hover:border-coral-500/60 rounded-2xl p-3.5 text-left shadow-card transition active:scale-[0.98] flex flex-col justify-between min-h-[104px]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="w-9 h-9 rounded-xl bg-coral-50 group-hover:bg-coral-500 text-coral-700 group-hover:text-white font-extrabold text-xs flex items-center justify-center transition shrink-0">
                          {initials}
                        </span>
                        <ChevronRight className="w-4 h-4 text-ink-muted group-hover:text-coral-600 group-hover:translate-x-0.5 transition shrink-0 mt-1" />
                      </div>

                      <div className="mt-2.5">
                        <h3 className="font-extrabold text-xs sm:text-sm text-ink-primary leading-tight truncate">
                          {b.brand}
                        </h3>
                        <p className="text-[11px] text-ink-secondary mt-0.5 font-medium truncate">
                          {b.families.size} {b.families.size === 1 ? 'familia' : 'familias'} · {b.productCount} ref.
                        </p>
                        {previewCats && (
                          <p className="text-[10px] text-ink-muted truncate mt-0.5">{previewCats}</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* B) PORTADA DE LÍNEAS / CATEGORÍAS */}
        {!isSearching && !isDrilledDown && browseMode === 'categories' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {categorySummaries.map((c) => (
              <button
                key={c.category}
                type="button"
                onClick={() => {
                  setSelectedCategory(c.category);
                  setSelectedBrand(null);
                }}
                className="group bg-surface hover:bg-coral-50/40 border border-border hover:border-coral-500/60 rounded-2xl p-4 text-left shadow-card transition active:scale-[0.98] flex flex-col justify-between min-h-[96px]"
              >
                <div className="flex items-center justify-between">
                  <span className="w-8 h-8 rounded-xl bg-canvas group-hover:bg-coral-500 text-coral-600 group-hover:text-white flex items-center justify-center transition">
                    <Layers className="w-4 h-4" />
                  </span>
                  <ChevronRight className="w-4 h-4 text-ink-muted group-hover:text-coral-600 transition" />
                </div>
                <div className="mt-3">
                  <h3 className="font-extrabold text-xs sm:text-sm text-ink-primary truncate">
                    {c.category}
                  </h3>
                  <p className="text-[11px] text-ink-secondary mt-0.5">
                    {c.productCount} ref. · {c.brands.size} {c.brands.size === 1 ? 'marca' : 'marcas'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* C) PROMOCIONES Y COMBOS */}
        {!isSearching && !isDrilledDown && browseMode === 'promos' && (
          <div className="space-y-3">
            {activePromotions.length === 0 ? (
              <div className="py-16 text-center text-ink-muted bg-surface rounded-2xl border border-border">
                <Sparkles className="w-10 h-10 mx-auto mb-2 text-ink-muted/40" />
                <p className="font-bold text-sm text-ink-primary">Sin combos activos</p>
                <p className="text-xs mt-1">Puedes usar la bonificación 3+3 directamente en cualquier línea del pedido.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activePromotions.map((promo) => (
                  <PromotionComboCard
                    key={promo.id}
                    promotion={promo}
                    allProducts={products}
                    onDeploy={() => onDeployCombo(promo)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* D) VISTA DE PRODUCTOS / FAMILIAS (Cuando entras a una Marca/Línea o buscas) */}
        {(isSearching || isDrilledDown) && (
          <div className="space-y-2.5">
            {familyGroups.length === 0 ? (
              <div className="py-14 text-center text-ink-muted bg-surface rounded-2xl border border-border p-6">
                <Tag className="w-10 h-10 mx-auto mb-2 text-ink-muted/40" />
                <p className="font-bold text-sm text-ink-primary">No se encontraron productos</p>
                <p className="text-xs text-ink-secondary mt-1">
                  ¿Este producto aún no está en la base? Agrégalo para asignarlo después.
                </p>
                <button
                  type="button"
                  onClick={() => setIsCustomModalOpen(true)}
                  className="mt-4 px-4 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4 text-amber-600" />
                  <span>Añadir "{search.trim() || 'producto'}" como no catalogado</span>
                </button>
              </div>
            ) : (
              familyGroups.map((group) => {
                const isSingle = group.items.length === 1;
                const isMatrix = group.items.length >= 4;

                // Producto único: tarjeta compacta de 1 toque
                if (isSingle) {
                  const item = group.items[0];
                  return (
                    <div
                      key={item.id}
                      className="bg-surface rounded-xl border border-border hover:border-coral-300 p-3 shadow-card transition flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-mono font-bold text-ink-muted bg-canvas px-1.5 py-0.5 rounded border border-border">
                            {item.sku}
                          </span>
                          {!selectedBrand && (
                            <span className="text-[10px] font-bold text-coral-700 bg-coral-50 px-1.5 py-0.5 rounded">
                              {item.brand}
                            </span>
                          )}
                          {item.format && (
                            <span className="text-[10px] text-ink-secondary font-medium">
                              {item.format}
                            </span>
                          )}
                        </div>
                        <h4 className="font-bold text-xs sm:text-sm text-ink-primary truncate mt-1">
                          {item.name}
                        </h4>
                        <p className="font-mono text-xs font-extrabold text-coral-600 mt-0.5">
                          {Number(item.basePrice).toFixed(2)} €{' '}
                          <span className="text-[10px] font-sans font-medium text-ink-muted">+ IVA</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onAddProduct(item, 1)}
                        className="h-10 px-3.5 rounded-xl bg-coral-500 hover:bg-coral-600 text-white font-bold text-xs flex items-center gap-1 shrink-0 active:scale-95 transition shadow-sm"
                        title="Añadir 1 unidad al pedido"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Añadir</span>
                      </button>
                    </div>
                  );
                }

                // Familia con muchos tonos (4+ variantes): tarjeta limpia directa a Matriz de Tonos
                if (isMatrix) {
                  const prices = group.items.map((i) => Number(i.basePrice || 0));
                  const minPrice = Math.min(...prices);
                  const maxPrice = Math.max(...prices);
                  const priceLabel =
                    minPrice === maxPrice
                      ? `${minPrice.toFixed(2)} €`
                      : `${minPrice.toFixed(2)} € – ${maxPrice.toFixed(2)} €`;

                  return (
                    <div
                      key={`${group.brand}__${group.familyName}`}
                      className="bg-surface rounded-xl border border-border hover:border-coral-300 p-3.5 shadow-card transition flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold text-coral-700 bg-coral-50 border border-coral-200 px-1.5 py-0.5 rounded">
                            {group.brand}
                          </span>
                          <span className="text-[10px] text-ink-muted font-medium">
                            {group.category}
                          </span>
                        </div>
                        <h4 className="font-extrabold text-xs sm:text-sm text-ink-primary truncate mt-1">
                          {group.familyName}
                        </h4>
                        <p className="text-xs text-ink-secondary mt-0.5">
                          <strong className="text-ink-primary">{group.items.length} tonos / variantes</strong> ·{' '}
                          <span className="font-mono font-bold text-coral-600">{priceLabel}</span>{' '}
                          <span className="text-[10px] text-ink-muted">+ IVA</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setActiveMatrixFamily({
                            familyName: group.familyName,
                            brand: group.brand,
                            variants: group.items,
                          })
                        }
                        className="h-10 px-3.5 bg-ink-primary hover:bg-obsidian text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 active:scale-95 shadow-sm"
                      >
                        <Grid className="w-4 h-4" />
                        <span>Elegir tonos</span>
                      </button>
                    </div>
                  );
                }

                // Familia con 2–3 presentaciones: tarjeta agrupada limpia
                return (
                  <div
                    key={`${group.brand}__${group.familyName}`}
                    className="bg-surface rounded-xl border border-border p-3 shadow-card"
                  >
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-border/70">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-coral-50 text-coral-700 border border-coral-200">
                          {group.brand}
                        </span>
                        <h4 className="font-bold text-xs sm:text-sm text-ink-primary truncate">
                          {group.familyName}
                        </h4>
                      </div>
                      <span className="text-[10px] text-ink-muted shrink-0">
                        {group.items.length} formatos
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {group.items.map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-lg bg-canvas border border-border/80 flex items-center justify-between gap-2 hover:border-coral-300 transition"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-mono text-ink-muted font-bold block">
                              {item.sku} {item.format ? `· ${item.format}` : ''}
                            </span>
                            <p className="font-bold text-xs text-ink-primary truncate">
                              {item.variantLabel || item.name}
                            </p>
                            <p className="font-mono text-xs font-extrabold text-coral-600 mt-0.5">
                              {Number(item.basePrice).toFixed(2)} €{' '}
                              <span className="text-[10px] font-sans font-normal text-ink-muted">+ IVA</span>
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onAddProduct(item, 1)}
                            className="w-9 h-9 rounded-lg bg-surface border border-border text-ink-primary hover:bg-coral-500 hover:text-white hover:border-coral-500 flex items-center justify-center shrink-0 active:scale-95 transition shadow-sm"
                            title="Añadir 1 unidad"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Modal Matriz de Tonos */}
      {activeMatrixFamily && (
        <VariantMatrixModal
          familyName={activeMatrixFamily.familyName}
          brand={activeMatrixFamily.brand}
          variants={activeMatrixFamily.variants}
          onAddMatrixShades={onAddMatrixShades}
          onClose={() => setActiveMatrixFamily(null)}
        />
      )}

      {/* Modal Producto No Catalogado */}
      {isCustomModalOpen && (
        <CustomItemModal
          onAddCustomItem={onAddCustomItem}
          onClose={() => setIsCustomModalOpen(false)}
        />
      )}
    </div>
  );
};
