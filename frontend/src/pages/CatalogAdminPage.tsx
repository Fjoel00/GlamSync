import React, { useState, useEffect } from 'react';
import { ApiClient } from '../services/api.client';
import { SyncManager } from '../sync/sync-manager';
import {
  Package,
  Check,
  X,
  Edit2,
  RefreshCw,
  Search,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Percent,
  SlidersHorizontal,
  CheckCircle2,
  PlusCircle,
  Filter,
  Layers,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { SupplierCostsTab } from '../components/catalog/SupplierCostsTab';

type TabType = 'reviews' | 'bulk_prices' | 'products' | 'costs';

export const CatalogAdminPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('reviews');
  const [products, setProducts] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Estados para Maestro de Catálogo
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBrandFilter, setSelectedBrandFilter] = useState('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState<string>('');

  // Estados para Cuarentena / Reseñas
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'ALL' | 'PENDING_REVIEW' | 'APPROVED_MAPPED' | 'DISMISSED'>('PENDING_REVIEW');
  const [selectedReviewForMap, setSelectedReviewForMap] = useState<any | null>(null);
  const [selectedReviewForPromote, setSelectedReviewForPromote] = useState<any | null>(null);
  const [targetProductId, setTargetProductId] = useState<string>('');
  const [promoteForm, setPromoteForm] = useState({
    newSku: '',
    name: '',
    brand: '',
    category: 'Tintes',
    basePrice: '',
  });

  // Estados para Actualización Masiva de Precios
  const [bulkCriteria, setBulkCriteria] = useState({
    brand: '',
    line: '',
    familyName: '',
    mode: 'fixed' as 'fixed' | 'percentage',
    newPrice: '',
    percentageChange: '',
  });
  const [bulkStatus, setBulkStatus] = useState<{ success?: string; error?: string } | null>(null);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);

  const fetchData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [prods, revs] = await Promise.all([
        ApiClient.get('/products?includeInactive=true').catch(() => []),
        ApiClient.get('/catalog/reviews').catch(() => []),
      ]);
      setProducts(prods || []);
      setReviews(revs || []);
    } catch (err: any) {
      setError(err.message || 'Error cargando datos del catálogo');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Extraer marcas únicas para filtros
  const uniqueBrands = Array.from(
    new Set(products.map((p) => p.brand).filter(Boolean))
  ).sort();

  // Filtrado de productos en catálogo
  const filteredProducts = products.filter((p) => {
    const matchesBrand =
      selectedBrandFilter === 'ALL' || p.brand === selectedBrandFilter;
    if (!matchesBrand) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (p.sku && p.sku.toLowerCase().includes(q)) ||
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.familyName && p.familyName.toLowerCase().includes(q)) ||
      (p.line && p.line.toLowerCase().includes(q)) ||
      (p.barcode && p.barcode.toLowerCase().includes(q))
    );
  });

  // Filtrado de ítems de cuarentena
  const filteredReviews = reviews.filter((r) => {
    if (reviewStatusFilter === 'ALL') return true;
    return r.status === reviewStatusFilter;
  });

  // Acciones sobre productos individuales
  const handleToggleActive = async (id: string, currentActive: boolean) => {
    try {
      await ApiClient.patch(`/products/${id}`, { isActive: !currentActive });
      setProducts(products.map((p) => (p.id === id ? { ...p, isActive: !currentActive } : p)));
      SyncManager.syncBootstrap().catch(() => {});
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSavePrice = async (id: string) => {
    try {
      await ApiClient.patch(`/products/${id}`, { basePrice: editPrice });
      setProducts(products.map((p) => (p.id === id ? { ...p, basePrice: editPrice } : p)));
      setEditingId(null);
      SyncManager.syncBootstrap().catch(() => {});
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Acciones de resolución de cuarentena
  const handleMapToExisting = async () => {
    if (!selectedReviewForMap || !targetProductId) return;
    try {
      await ApiClient.patch(`/catalog/reviews/${selectedReviewForMap.id}/resolve`, {
        action: 'MAP_EXISTING',
        mappedProductId: targetProductId,
      });
      setSelectedReviewForMap(null);
      setTargetProductId('');
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error al mapear a producto existente');
    }
  };

  const handlePromoteToNewProduct = async () => {
    if (!selectedReviewForPromote || !promoteForm.newSku || !promoteForm.name) {
      alert('Por favor complete el SKU y el nombre del producto.');
      return;
    }
    try {
      await ApiClient.patch(`/catalog/reviews/${selectedReviewForPromote.id}/resolve`, {
        action: 'PROMOTE_TO_PRODUCT',
        newSku: promoteForm.newSku.trim(),
        name: promoteForm.name.trim(),
        brand: promoteForm.brand.trim() || 'GENERAL',
        category: promoteForm.category || 'General',
        basePrice: parseFloat(promoteForm.basePrice) || 0,
      });
      setSelectedReviewForPromote(null);
      await fetchData();
      SyncManager.syncBootstrap().catch(() => {});
    } catch (err: any) {
      alert(err.message || 'Error al promover a nuevo producto oficial');
    }
  };

  const handleDismissReview = async (id: string) => {
    if (!confirm('¿Desea desestimar este artículo? Quedará archivado como ítem excepcional.')) return;
    try {
      await ApiClient.patch(`/catalog/reviews/${id}/resolve`, {
        action: 'DISMISS',
        notes: 'Desestimado por administración.',
      });
      await fetchData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Envío de actualización masiva
  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkStatus(null);
    setIsBulkSubmitting(true);

    try {
      const payload: any = {};
      if (bulkCriteria.brand) payload.brand = bulkCriteria.brand;
      if (bulkCriteria.line) payload.line = bulkCriteria.line;
      if (bulkCriteria.familyName) payload.familyName = bulkCriteria.familyName;

      if (bulkCriteria.mode === 'fixed') {
        if (!bulkCriteria.newPrice || isNaN(Number(bulkCriteria.newPrice))) {
          throw new Error('Ingrese un precio fijo numérico válido');
        }
        payload.newPrice = Number(bulkCriteria.newPrice);
      } else {
        if (!bulkCriteria.percentageChange || isNaN(Number(bulkCriteria.percentageChange))) {
          throw new Error('Ingrese un porcentaje numérico válido (ej: 5 o -10)');
        }
        payload.percentageChange = Number(bulkCriteria.percentageChange);
      }

      const res = await ApiClient.post('/products/bulk-prices', payload);
      setBulkStatus({ success: res.message || 'Precios actualizados exitosamente.' });
      await fetchData();
      SyncManager.syncBootstrap().catch(() => {});
    } catch (err: any) {
      setBulkStatus({ error: err.message || 'Error al actualizar precios de forma masiva.' });
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-canvas overflow-y-auto p-4 md:p-6 lg:p-8 space-y-6">
      {/* Cabecera Principal SeMF */}
      <div className="bg-surface p-5 md:p-6 rounded-2xl border border-border shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-ink-primary text-white flex items-center justify-center shrink-0 shadow-sm">
            <Package className="w-6 h-6 text-coral-600" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted font-bold">
                Administración de Productos
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-coral-500"></span>
              <span className="text-[10px] font-mono text-coral-600 font-bold">
                {products.length} SKUs Registrados
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black text-ink-primary tracking-tight">
              Catálogo, Cuarentena y Precios
            </h1>
            <p className="text-xs text-ink-muted max-w-xl mt-0.5">
              Gestión centralizada del catálogo maestro, homologación de artículos fuera de lista cargados en la tablet y tarifas de venta.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={fetchData}
            disabled={isLoading}
            className="p-2.5 text-ink-muted hover:text-ink-primary bg-canvas hover:bg-slate-200 border border-border rounded-xl transition flex items-center gap-2 text-xs font-bold"
            title="Recargar datos"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-coral-600' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* Selector de Pestañas (SeMF Pill Tabs) */}
      <div className="flex items-center gap-2 bg-surface p-1.5 rounded-2xl border border-border shadow-card overflow-x-auto">
        <button
          onClick={() => setActiveTab('reviews')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'reviews'
              ? 'bg-ink-primary text-white shadow-sm'
              : 'text-ink-muted hover:text-ink-primary hover:bg-canvas'
          }`}
        >
          <AlertTriangle className={`w-4 h-4 ${activeTab === 'reviews' ? 'text-coral-600' : 'text-amber-500'}`} />
          <span>Cola de Cuarentena</span>
          {reviews.filter((r) => r.status === 'PENDING_REVIEW').length > 0 && (
            <span className="bg-coral-500 text-white text-[10px] font-mono px-2 py-0.5 rounded-full font-bold">
              {reviews.filter((r) => r.status === 'PENDING_REVIEW').length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('bulk_prices')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'bulk_prices'
              ? 'bg-ink-primary text-white shadow-sm'
              : 'text-ink-muted hover:text-ink-primary hover:bg-canvas'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4 text-coral-600" />
          <span>Actualización Masiva de Precios</span>
        </button>

        <button
          onClick={() => setActiveTab('products')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'products'
              ? 'bg-ink-primary text-white shadow-sm'
              : 'text-ink-secondary hover:text-ink-primary hover:bg-canvas'
          }`}
        >
          <Layers className="w-4 h-4 text-coral-500" />
          <span>Maestro de Catálogo ({products.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('costs')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'costs'
              ? 'bg-ink-primary text-white shadow-sm'
              : 'text-ink-secondary hover:text-ink-primary hover:bg-canvas'
          }`}
        >
          <Wallet className="w-4 h-4 text-coral-500" />
          <span>Costes de Proveedor</span>
        </button>
      </div>

      {/* PESTAÑA 4: COSTES DE PROVEEDOR (SOLO ADMIN) */}
      {activeTab === 'costs' && <SupplierCostsTab products={products} />}

      {/* PESTAÑA 1: COLA DE CUARENTENA */}
      {activeTab === 'reviews' && (
        <div className="bg-surface rounded-2xl border border-border shadow-card overflow-hidden flex flex-col space-y-4 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
            <div>
              <h2 className="text-base font-bold text-ink-primary tracking-tight">
                Artículos Cargados Fuera de Catálogo
              </h2>
              <p className="text-xs text-ink-muted">
                Mercadería escrita manualmente por el vendedor en la calle. Requiere validación comercial antes de ser homologada.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-ink-muted font-bold">Filtrar estado:</span>
              <select
                value={reviewStatusFilter}
                onChange={(e: any) => setReviewStatusFilter(e.target.value)}
                className="bg-canvas border border-border rounded-xl px-3 py-1.5 text-xs font-bold text-ink-primary outline-none"
              >
                <option value="PENDING_REVIEW">Pendientes de Revisión</option>
                <option value="APPROVED_MAPPED">Mapeados / Aprobados</option>
                <option value="DISMISSED">Desestimados</option>
                <option value="ALL">Todos los Estados</option>
              </select>
            </div>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="py-16 text-center text-ink-muted">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
              <p className="text-sm font-bold text-ink-primary">No hay artículos en cuarentena</p>
              <p className="text-xs text-ink-muted">Todos los productos vendidos corresponden al catálogo oficial.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-canvas text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-border">
                    <th className="py-3 px-4">Fecha / Estado</th>
                    <th className="py-3 px-4">Marca Sugerida</th>
                    <th className="py-3 px-4">Concepto / Nombre Escrito</th>
                    <th className="py-3 px-4 text-right">Cant.</th>
                    <th className="py-3 px-4 text-right">Precio (€)</th>
                    <th className="py-3 px-4 text-right">Acciones de Homologación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {filteredReviews.map((rev) => {
                    const isPending = rev.status === 'PENDING_REVIEW';
                    return (
                      <tr key={rev.id} className="hover:bg-canvas/50 transition">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold mb-1 ${
                              rev.status === 'PENDING_REVIEW'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : rev.status === 'APPROVED_MAPPED'
                                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {rev.status === 'PENDING_REVIEW'
                              ? 'PENDIENTE'
                              : rev.status === 'APPROVED_MAPPED'
                              ? 'HOMOLOGADO'
                              : 'DESESTIMADO'}
                          </span>
                          <span className="text-[11px] text-ink-muted block font-mono">
                            {new Date(rev.createdAt).toLocaleDateString('es-ES')}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-ink-primary uppercase">
                          {rev.requestedBrand || rev.customBrandHint || 'SIN MARCA'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-ink-primary text-sm block">
                            {rev.requestedName || rev.rawDescription}
                          </span>
                          {rev.resolutionNotes && (
                            <span className="text-[11px] text-emerald-700 font-medium block mt-0.5">
                              {rev.resolutionNotes}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-ink-primary">
                          {rev.quantity || rev.soldQuantity || 1}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-black text-emerald-700">
                          {Number(rev.soldPrice || rev.declaredUnitPrice || 0).toLocaleString('es-ES', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{' '}
                          €
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {isPending ? (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => {
                                  setSelectedReviewForMap(rev);
                                  setTargetProductId('');
                                }}
                                className="px-3 py-1.5 bg-ink-primary hover:bg-coral-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm"
                                title="Vincular a un producto ya existente en el catálogo"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                                <span>Mapear a SKU</span>
                              </button>

                              <button
                                onClick={() => {
                                  setSelectedReviewForPromote(rev);
                                  setPromoteForm({
                                    newSku: '',
                                    name: rev.requestedName || rev.rawDescription,
                                    brand: rev.requestedBrand || rev.customBrandHint || 'GENERAL',
                                    category: 'Tintes',
                                    basePrice: (rev.soldPrice || rev.declaredUnitPrice || '').toString(),
                                  });
                                }}
                                className="px-3 py-1.5 bg-coral-50 hover:bg-coral-500 text-coral-600 hover:text-white rounded-xl text-xs font-bold transition flex items-center gap-1"
                                title="Crear un nuevo producto oficial a partir de este ítem"
                              >
                                <PlusCircle className="w-3.5 h-3.5" />
                                <span>Promover</span>
                              </button>

                              <button
                                onClick={() => handleDismissReview(rev.id)}
                                className="px-2.5 py-1.5 text-ink-muted hover:text-red-600 hover:bg-red-50 rounded-xl text-xs font-bold transition"
                                title="Desestimar ítem (quedará archivado)"
                              >
                                Desestimar
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-ink-muted font-mono italic">Resuelto</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PESTAÑA 2: ACTUALIZACIÓN MASIVA DE PRECIOS */}
      {activeTab === 'bulk_prices' && (
        <div className="bg-surface rounded-2xl border border-border shadow-card p-6 max-w-3xl space-y-6">
          <div className="border-b border-border pb-4">
            <h2 className="text-lg font-black text-ink-primary tracking-tight">
              Actualizador Masivo de Tarifas
            </h2>
            <p className="text-xs text-ink-muted mt-1">
              Modifica precios de forma agrupada por Marca, Línea o Familia. Los cambios se sincronizarán en tiempo real con las tablets de los comerciales.
            </p>
          </div>

          {bulkStatus?.success && (
            <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-900 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{bulkStatus.success}</span>
            </div>
          )}

          {bulkStatus?.error && (
            <div className="p-4 bg-red-50 border border-red-300 rounded-xl text-red-900 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{bulkStatus.error}</span>
            </div>
          )}

          <form onSubmit={handleBulkSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-ink-primary mb-1">
                  1. Filtrar por Marca:
                </label>
                <select
                  value={bulkCriteria.brand}
                  onChange={(e) => setBulkCriteria({ ...bulkCriteria, brand: e.target.value })}
                  className="w-full bg-canvas border border-border rounded-xl px-3 py-2 text-xs font-bold text-ink-primary outline-none focus:border-coral-500 transition"
                >
                  <option value="">Todas las Marcas</option>
                  {uniqueBrands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink-primary mb-1">
                  Filtrar por Familia / Categoría (Opcional):
                </label>
                <input
                  type="text"
                  placeholder="Ej: Tinte Permanente, Oxigenada, etc."
                  value={bulkCriteria.familyName}
                  onChange={(e) => setBulkCriteria({ ...bulkCriteria, familyName: e.target.value })}
                  className="w-full bg-canvas border border-border rounded-xl px-3 py-2 text-xs font-medium text-ink-primary outline-none focus:border-coral-500 transition"
                />
              </div>
            </div>

            <div className="p-4 bg-canvas rounded-2xl border border-border space-y-3">
              <label className="block text-xs font-bold text-ink-primary">
                2. Tipo de Ajuste de Precio:
              </label>

              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-xs font-bold text-ink-primary cursor-pointer">
                  <input
                    type="radio"
                    name="bulkMode"
                    checked={bulkCriteria.mode === 'fixed'}
                    onChange={() => setBulkCriteria({ ...bulkCriteria, mode: 'fixed' })}
                    className="accent-coral-500"
                  />
                  <span>Precio Fijo Nuevo (€)</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-bold text-ink-primary cursor-pointer">
                  <input
                    type="radio"
                    name="bulkMode"
                    checked={bulkCriteria.mode === 'percentage'}
                    onChange={() => setBulkCriteria({ ...bulkCriteria, mode: 'percentage' })}
                    className="accent-coral-500"
                  />
                  <span>Variación Porcentual (%)</span>
                </label>
              </div>

              {bulkCriteria.mode === 'fixed' ? (
                <div>
                  <div className="relative w-48">
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Ej: 4.50"
                      value={bulkCriteria.newPrice}
                      onChange={(e) => setBulkCriteria({ ...bulkCriteria, newPrice: e.target.value })}
                      className="w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm font-mono font-bold text-ink-primary outline-none focus:border-coral-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono font-black text-ink-muted">
                      €
                    </span>
                  </div>
                  <span className="text-[11px] text-ink-muted block mt-1">
                    Todos los productos seleccionados pasarán a tener exactamente este precio base.
                  </span>
                </div>
              ) : (
                <div>
                  <div className="relative w-48">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Ej: 5 o -10"
                      value={bulkCriteria.percentageChange}
                      onChange={(e) => setBulkCriteria({ ...bulkCriteria, percentageChange: e.target.value })}
                      className="w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm font-mono font-bold text-ink-primary outline-none focus:border-coral-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono font-black text-ink-muted">
                      %
                    </span>
                  </div>
                  <span className="text-[11px] text-ink-muted block mt-1">
                    Ingrese valor positivo para aumento (ej. 5) o negativo para descuento (ej. -10).
                  </span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isBulkSubmitting}
              className="px-6 py-3 bg-coral-500 hover:bg-coral-600 text-white rounded-xl text-xs font-black uppercase tracking-wider transition shadow-sm flex items-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isBulkSubmitting ? 'Aplicando tarifas...' : 'Aplicar Actualización Masiva'}</span>
            </button>
          </form>
        </div>
      )}

      {/* PESTAÑA 3: MAESTRO DE CATÁLOGO */}
      {activeTab === 'products' && (
        <div className="bg-surface rounded-2xl border border-border shadow-card overflow-hidden flex flex-col space-y-4 p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-border">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  placeholder="Buscar SKU, tono, código de barras..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-canvas border border-border rounded-xl text-xs text-ink-primary font-medium outline-none focus:border-coral-500 transition"
                />
              </div>

              <select
                value={selectedBrandFilter}
                onChange={(e) => setSelectedBrandFilter(e.target.value)}
                className="bg-canvas border border-border rounded-xl px-3 py-2 text-xs font-bold text-ink-primary outline-none"
              >
                <option value="ALL">Todas las Marcas ({uniqueBrands.length})</option>
                {uniqueBrands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <span className="text-xs font-mono font-bold text-ink-muted">
              Mostrando {filteredProducts.length} de {products.length} productos
            </span>
          </div>

          <div className="overflow-x-auto max-h-[600px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-canvas z-10">
                <tr className="text-[11px] font-bold text-ink-muted uppercase tracking-wider border-b border-border">
                  <th className="py-3 px-4">SKU / Barras</th>
                  <th className="py-3 px-4">Marca & Línea</th>
                  <th className="py-3 px-4">Descripción / Familia</th>
                  <th className="py-3 px-4 text-right">Precio Base (€)</th>
                  <th className="py-3 px-4 text-center">Estado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {filteredProducts.map((p) => {
                  const isEditing = editingId === p.id;
                  return (
                    <tr key={p.id} className="hover:bg-canvas/50 transition">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-ink-primary text-xs block">{p.sku}</span>
                        {p.barcode && (
                          <span className="text-[10px] font-mono text-ink-muted block">
                            EAN: {p.barcode}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-coral-600 text-[11px] block">{p.brand || 'GENERAL'}</span>
                        <span className="text-[11px] text-ink-muted">{p.line || 'Estándar'}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-ink-primary block">{p.name}</span>
                        {p.familyName && (
                          <span className="text-[10px] text-ink-muted block">{p.familyName}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-ink-primary">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.01"
                            value={editPrice}
                            onChange={(e) => setEditPrice(e.target.value)}
                            className="w-24 px-2 py-1 bg-surface border border-coral-500 rounded-lg text-right font-mono text-xs font-bold outline-none"
                            autoFocus
                          />
                        ) : (
                          `${Number(p.basePrice).toLocaleString('es-ES', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })} €`
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                            p.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {p.isActive ? 'ACTIVO' : 'INACTIVO'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {isEditing ? (
                            <>
                              <button
                                onClick={() => handleSavePrice(p.id)}
                                className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition"
                                title="Guardar precio"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setEditingId(null)}
                                className="p-1.5 bg-canvas hover:bg-border text-ink-muted rounded-lg transition"
                                title="Cancelar"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => {
                                setEditingId(p.id);
                                setEditPrice(p.basePrice.toString());
                              }}
                              className="p-1.5 text-ink-muted hover:text-coral-600 rounded-lg transition"
                              title="Editar tarifa individual"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            onClick={() => handleToggleActive(p.id, p.isActive)}
                            className={`text-[10px] font-bold px-2.5 py-1 rounded-lg transition ${
                              p.isActive
                                ? 'bg-red-50 text-red-600 hover:bg-red-100'
                                : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                            }`}
                          >
                            {p.isActive ? 'Desactivar' : 'Activar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: MAPEAR A SKU EXISTENTE */}
      {selectedReviewForMap && (
        <div className="fixed inset-0 z-50 bg-obsidian/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl border border-border shadow-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-ink-primary">
                Mapear a SKU Existente
              </h2>
              <button
                onClick={() => setSelectedReviewForMap(null)}
                className="p-1 text-ink-muted hover:text-ink-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-canvas rounded-xl text-xs space-y-1">
              <p className="font-bold text-ink-primary">Artículo en Albarán:</p>
              <p className="font-mono text-ink-muted">
                Marca: <strong>{selectedReviewForMap.requestedBrand || selectedReviewForMap.customBrandHint || 'General'}</strong>
              </p>
              <p className="font-mono text-ink-muted">
                Texto escrito: <strong>{selectedReviewForMap.requestedName || selectedReviewForMap.rawDescription}</strong>
              </p>
              <p className="font-mono text-ink-muted">
                Precio cobrado: <strong>{selectedReviewForMap.soldPrice || selectedReviewForMap.declaredUnitPrice} €</strong>
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary mb-1">
                Seleccione el Producto Maestro Oficial:
              </label>
              <select
                value={targetProductId}
                onChange={(e) => setTargetProductId(e.target.value)}
                className="w-full bg-canvas border border-border rounded-xl p-2.5 text-xs font-bold text-ink-primary outline-none focus:border-coral-500"
              >
                <option value="">-- Seleccionar SKU oficial --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} - {p.name} ({p.brand}) [${Number(p.basePrice).toFixed(2)} €]
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setSelectedReviewForMap(null)}
                className="px-4 py-2 bg-canvas hover:bg-border text-ink-muted rounded-xl text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!targetProductId}
                onClick={handleMapToExisting}
                className="px-4 py-2 bg-coral-500 hover:bg-coral-600 text-white rounded-xl text-xs font-bold disabled:opacity-50"
              >
                Confirmar Homologación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PROMOVER A NUEVO PRODUCTO OFICIAL */}
      {selectedReviewForPromote && (
        <div className="fixed inset-0 z-50 bg-obsidian/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl border border-border shadow-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-ink-primary">
                Promover a Nuevo Producto Oficial
              </h2>
              <button
                onClick={() => setSelectedReviewForPromote(null)}
                className="p-1 text-ink-muted hover:text-ink-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-ink-primary">
                    SKU Oficial (Formato Shopify: MARCA3+PROD3+VAR3):
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await ApiClient.get(
                          `/products/next-sku?brand=${encodeURIComponent(promoteForm.brand || 'GEN')}`,
                        );
                        if (res?.suggestedSku) {
                          setPromoteForm((prev) => ({ ...prev, newSku: res.suggestedSku }));
                        }
                      } catch {}
                    }}
                    className="text-[11px] font-bold text-coral-600 hover:text-coral-700 underline"
                  >
                    Sugerir SKU oficial
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Ej: ING083001"
                  value={promoteForm.newSku}
                  onChange={(e) => setPromoteForm({ ...promoteForm, newSku: e.target.value.toUpperCase() })}
                  className="w-full bg-canvas border border-border rounded-xl px-3 py-2 text-xs font-mono font-bold text-ink-primary outline-none focus:ring-2 focus:ring-coral-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink-primary mb-1">
                  Nombre Oficial del Producto:
                </label>
                <input
                  type="text"
                  value={promoteForm.name}
                  onChange={(e) => setPromoteForm({ ...promoteForm, name: e.target.value })}
                  className="w-full bg-canvas border border-border rounded-xl px-3 py-2 text-xs font-bold text-ink-primary outline-none focus:border-coral-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-ink-primary mb-1">Marca:</label>
                  <input
                    type="text"
                    value={promoteForm.brand}
                    onChange={(e) => setPromoteForm({ ...promoteForm, brand: e.target.value })}
                    className="w-full bg-canvas border border-border rounded-xl px-3 py-2 text-xs font-bold text-ink-primary outline-none focus:border-coral-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-primary mb-1">Categoría:</label>
                  <input
                    type="text"
                    value={promoteForm.category}
                    onChange={(e) => setPromoteForm({ ...promoteForm, category: e.target.value })}
                    className="w-full bg-canvas border border-border rounded-xl px-3 py-2 text-xs font-medium text-ink-primary outline-none focus:border-coral-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink-primary mb-1">
                  Precio Base Oficial (€):
                </label>
                <div className="relative w-40">
                  <input
                    type="number"
                    step="0.01"
                    value={promoteForm.basePrice}
                    onChange={(e) => setPromoteForm({ ...promoteForm, basePrice: e.target.value })}
                    className="w-full bg-canvas border border-border rounded-xl px-3 py-2 text-xs font-mono font-bold text-ink-primary outline-none focus:border-coral-500"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono font-black text-ink-muted text-xs">
                    €
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setSelectedReviewForPromote(null)}
                className="px-4 py-2 bg-canvas hover:bg-border text-ink-muted rounded-xl text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handlePromoteToNewProduct}
                className="px-4 py-2 bg-coral-500 hover:bg-coral-600 text-white rounded-xl text-xs font-bold"
              >
                Crear y Vincular
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};