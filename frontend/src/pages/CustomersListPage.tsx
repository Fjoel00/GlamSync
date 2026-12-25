import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, LocalCustomer } from '../db/dexie.db';
import { StandalonePaymentModal } from '../components/customers/StandalonePaymentModal';
import { CustomerEditModal } from '../components/customers/CustomerEditModal';
import { getCustomerCompleteness, MissingFieldKey } from '../utils/customer-completeness';
import {
  Search,
  UserPlus,
  ShoppingBag,
  Banknote,
  BookOpen,
  AlertTriangle,
  ShieldCheck,
  MapPin,
  Phone,
  Mail,
  Edit2,
  ClipboardCheck,
  CheckCircle2,
} from 'lucide-react';
import Decimal from 'decimal.js';

interface CustomersListPageProps {
  onSelectCustomerForOrder: (customerId: string) => void;
  onOpenLedger: (customerId: string) => void;
}

export const CustomersListPage: React.FC<CustomersListPageProps> = ({
  onSelectCustomerForOrder,
  onOpenLedger,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [debtorsOnly, setDebtorsOnly] = useState(false);
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const [missingFieldFilter, setMissingFieldFilter] = useState<MissingFieldKey | 'ALL'>('ALL');
  const [payingCustomer, setPayingCustomer] = useState<LocalCustomer | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<LocalCustomer | null | undefined>(undefined);

  const customers = useLiveQuery(() => db.customers.toArray(), [], []);

  const stats = useMemo(() => {
    const active = (customers || []).filter((c) => c.isActive);
    let debtors = 0;
    let incomplete = 0;
    let noPhone = 0;
    let noEmail = 0;
    let noTax = 0;
    let noAddress = 0;

    for (const c of active) {
      const debt = new Decimal(c.currentBalance || 0).plus(new Decimal(c.pendingLocalDelta || 0));
      if (debt.greaterThan(0)) debtors++;
      const comp = getCustomerCompleteness(c);
      if (comp.isIncomplete) incomplete++;
      if (comp.missing.some((m) => m.key === 'phone')) noPhone++;
      if (comp.missing.some((m) => m.key === 'email')) noEmail++;
      if (comp.missing.some((m) => m.key === 'taxId')) noTax++;
      if (comp.missing.some((m) => m.key === 'address')) noAddress++;
    }

    return { total: active.length, debtors, incomplete, noPhone, noEmail, noTax, noAddress };
  }, [customers]);

  const filtered = (customers || []).filter((c) => {
    if (!c.isActive) return false;
    const debt = new Decimal(c.currentBalance || 0).plus(new Decimal(c.pendingLocalDelta || 0));
    if (debtorsOnly && !debt.greaterThan(0)) return false;

    const comp = getCustomerCompleteness(c);
    if (incompleteOnly && !comp.isIncomplete) return false;
    if (missingFieldFilter !== 'ALL' && !comp.missing.some((m) => m.key === missingFieldFilter)) {
      return false;
    }

    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      c.businessName.toLowerCase().includes(term) ||
      (c.contactName && c.contactName.toLowerCase().includes(term)) ||
      c.code.toLowerCase().includes(term) ||
      (c.phoneWhatsapp && c.phoneWhatsapp.includes(term)) ||
      (c.email && c.email.toLowerCase().includes(term)) ||
      (c.city && c.city.toLowerCase().includes(term)) ||
      (c.zone && c.zone.toLowerCase().includes(term))
    );
  });

  return (
    <div className="flex-1 flex flex-col bg-canvas overflow-hidden p-3 sm:p-5 pb-20 md:pb-5">
      {/* Barra de Filtros y Trazabilidad de Cartera */}
      <div className="bg-surface p-3.5 sm:p-4 rounded-2xl shadow-card border border-border mb-4 space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar salón por nombre, email, teléfono, localidad o código..."
              className="w-full h-11 pl-10 pr-4 bg-canvas border border-border rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setDebtorsOnly(!debtorsOnly)}
              className={`h-10 px-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border ${
                debtorsOnly
                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                  : 'bg-canvas text-ink-secondary border-border hover:bg-surface-muted hover:text-ink-primary'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Con Deuda ({stats.debtors})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !incompleteOnly;
                setIncompleteOnly(next);
                if (!next) setMissingFieldFilter('ALL');
              }}
              className={`h-10 px-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border ${
                incompleteOnly
                  ? 'bg-ink-primary text-white border-ink-primary shadow-sm'
                  : 'bg-canvas text-ink-secondary border-border hover:bg-surface-muted hover:text-ink-primary'
              }`}
              title="Filtrar salones a los que les falta teléfono, email, NIF o dirección"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Datos Incompletos ({stats.incomplete})</span>
            </button>

            <button
              type="button"
              onClick={() => setEditingCustomer(null)}
              className="h-10 px-4 bg-coral-500 hover:bg-coral-600 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm active:scale-95 shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>Nuevo Salón</span>
            </button>
          </div>
        </div>

        {/* Sub-filtros de trazabilidad de datos faltantes */}
        {stats.incomplete > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-border/70">
            <span className="text-[11px] font-bold text-ink-muted uppercase tracking-wider mr-1">
              Trazabilidad:
            </span>
            {([
              { id: 'ALL', label: `Todos (${stats.total})` },
              { id: 'phone', label: `Sin teléfono (${stats.noPhone})` },
              { id: 'email', label: `Sin email (${stats.noEmail})` },
              { id: 'taxId', label: `Sin NIF/CIF (${stats.noTax})` },
              { id: 'address', label: `Sin dirección (${stats.noAddress})` },
            ] as const).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setMissingFieldFilter(chip.id);
                  if (chip.id !== 'ALL') setIncompleteOnly(true);
                  else setIncompleteOnly(false);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                  missingFieldFilter === chip.id
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-canvas text-ink-secondary border-border hover:bg-surface-muted'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Grid de Salones / Clientes */}
      <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.length === 0 ? (
          <div className="col-span-full py-16 text-center text-ink-muted text-xs">
            No se encontraron salones con los criterios seleccionados.
          </div>
        ) : (
          filtered.map((c) => {
            const debt = new Decimal(c.currentBalance || 0).plus(new Decimal(c.pendingLocalDelta || 0));
            const creditLimit = new Decimal(c.creditLimit || 0);
            const exceeds = creditLimit.greaterThan(0) && debt.greaterThan(creditLimit);
            const comp = getCustomerCompleteness(c);

            return (
              <div
                key={c.id}
                className="bg-surface border border-border rounded-2xl p-4 shadow-card hover:border-border-strong transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2 gap-2">
                    <span className="font-mono text-xs font-bold text-coral-600 bg-coral-50 border border-coral-200 px-2 py-0.5 rounded-lg">
                      {c.code}
                    </span>
                    <span
                      className={`text-xs font-bold font-mono px-2.5 py-0.5 rounded-full flex items-center gap-1 tabular-nums ${
                        exceeds
                          ? 'bg-red-50 text-red-700 border border-red-200 animate-pulse'
                          : debt.greaterThan(0)
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-safe-bg text-safe border border-safe/30'
                      }`}
                    >
                      {debt.greaterThan(0) ? (
                        <>
                          <AlertTriangle className="w-3 h-3 text-amber-600" />
                          <span>Deuda: {debt.toFixed(2)} €</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-3 h-3 text-safe" />
                          <span>Al día (0,00 €)</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-ink-primary text-sm sm:text-base leading-snug">
                      {c.businessName}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingCustomer(c)}
                      className="p-1 text-ink-muted hover:text-coral-600 rounded transition"
                      title="Editar y completar datos del salón"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-xs text-ink-secondary mt-1">
                    Contacto: <strong className="text-ink-primary">{c.contactName || '—'}</strong>
                  </p>
                  <p className="text-xs text-ink-secondary flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-coral-500 shrink-0" />
                    <span className="truncate">
                      {c.city || 'Almería'} {c.zone ? `• ${c.zone}` : ''}
                    </span>
                  </p>
                  {c.phoneWhatsapp && (
                    <p className="text-xs text-ink-secondary flex items-center gap-1 mt-0.5">
                      <Phone className="w-3.5 h-3.5 text-safe shrink-0" />
                      <span>{c.phoneWhatsapp}</span>
                    </p>
                  )}
                  {c.email && (
                    <p className="text-xs text-ink-secondary flex items-center gap-1 mt-0.5 truncate">
                      <Mail className="w-3.5 h-3.5 text-coral-500 shrink-0" />
                      <span className="truncate">{c.email}</span>
                    </p>
                  )}

                  {/* Badges claros de trazabilidad: qué datos faltan pedir */}
                  <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                    {comp.isIncomplete ? (
                      comp.missing.map((badge) => (
                        <button
                          key={badge.key}
                          type="button"
                          onClick={() => setEditingCustomer(c)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition"
                          title="Tocar para completar este dato en la ficha del salón"
                        >
                          <AlertTriangle className="w-2.5 h-2.5 text-amber-600" />
                          <span>{badge.label}</span>
                        </button>
                      ))
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-safe-bg text-safe border border-safe/20">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        <span>Ficha completa</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Acciones Rápidas */}
                <div className="mt-4 pt-3 border-t border-border grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectCustomerForOrder(c.id)}
                    className="h-10 bg-coral-500 hover:bg-coral-600 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition"
                    title="Crear nueva nota de pedido / albarán"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Pedido</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPayingCustomer(c)}
                    className="h-10 bg-safe hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition"
                    title="Registrar cobro a cuenta"
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    <span>Cobro</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenLedger(c.id)}
                    className="h-10 bg-canvas hover:bg-surface-muted active:scale-95 text-ink-secondary text-xs font-bold rounded-xl border border-border flex items-center justify-center gap-1.5 transition"
                    title="Ver Libro Mayor y Cuenta Corriente"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-coral-500" />
                    <span>Mayor</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal de Cobro Posterior Independiente */}
      {payingCustomer && (
        <StandalonePaymentModal
          customer={payingCustomer}
          onPaymentSuccess={() => setPayingCustomer(null)}
          onClose={() => setPayingCustomer(null)}
        />
      )}

      {/* Modal de Alta / Edición de Salón */}
      {editingCustomer !== undefined && (
        <CustomerEditModal
          customer={editingCustomer}
          onSaved={() => setEditingCustomer(undefined)}
          onClose={() => setEditingCustomer(undefined)}
        />
      )}
    </div>
  );
};
