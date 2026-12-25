import React, { useState } from 'react';
import { LocalCustomer } from '../../db/dexie.db';
import { CreditCard, Banknote, Landmark, FileText, CheckCircle2, X, Sparkles } from 'lucide-react';
import Decimal from 'decimal.js';

interface CheckoutPaymentModalProps {
  customer: LocalCustomer;
  subtotalGross: string;
  vatRate: string;
  vatAmount: string;
  totalBonifiedValue: string;
  totalAmount: string;
  profitAnalysis?: React.ReactNode;
  onConfirmOrder: (data: {
    paymentCondition: 'UNPAID_CC' | 'PAID_FULL' | 'PARTIAL_PAYMENT';
    paidAmount: string;
    paymentMethod: string;
    reference?: string;
    notes?: string;
  }) => Promise<void>;
  onClose: () => void;
}

export const CheckoutPaymentModal: React.FC<CheckoutPaymentModalProps> = ({
  customer,
  subtotalGross,
  vatRate,
  vatAmount,
  totalBonifiedValue,
  totalAmount,
  profitAnalysis,
  onConfirmOrder,
  onClose,
}) => {
  const [paymentCondition, setPaymentCondition] = useState<'UNPAID_CC' | 'PAID_FULL' | 'PARTIAL_PAYMENT'>('PAID_FULL');
  const [paidAmountInput, setPaidAmountInput] = useState<string>(totalAmount);
  const [paymentMethod, setPaymentMethod] = useState<string>('CASH');
  const [reference, setReference] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const totalDec = new Decimal(totalAmount || 0);
  const prevCustomerBalance = new Decimal(customer.currentBalance || 0).plus(new Decimal(customer.pendingLocalDelta || 0));

  let effectivePaidAmount = new Decimal(0);
  if (paymentCondition === 'PAID_FULL') {
    effectivePaidAmount = totalDec;
  } else if (paymentCondition === 'PARTIAL_PAYMENT') {
    effectivePaidAmount = new Decimal(paidAmountInput || 0);
  }

  const pendingNoteAmount = totalDec.minus(effectivePaidAmount);
  const newCustomerAccumulatedBalance = prevCustomerBalance.plus(pendingNoteAmount);

  const handleSelectCondition = (condition: 'UNPAID_CC' | 'PAID_FULL' | 'PARTIAL_PAYMENT') => {
    setPaymentCondition(condition);
    setError(null);
    if (condition === 'UNPAID_CC') {
      setPaidAmountInput('0.00');
    } else if (condition === 'PAID_FULL') {
      setPaidAmountInput(totalDec.toFixed(2));
    } else if (condition === 'PARTIAL_PAYMENT') {
      setPaidAmountInput(totalDec.dividedBy(2).toFixed(2));
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (effectivePaidAmount.isNegative()) {
      setError('El monto a pagar no puede ser negativo.');
      return;
    }
    if (effectivePaidAmount.greaterThan(totalDec)) {
      setError('El pago en mano no puede superar el total del albarán.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirmOrder({
        paymentCondition,
        paidAmount: effectivePaidAmount.toFixed(2),
        paymentMethod,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    } catch (err: any) {
      setError(err.message || 'Error confirmando pedido');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-obsidian/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-surface rounded-2xl shadow-floating max-w-2xl w-full border border-border overflow-hidden flex flex-col max-h-[95vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Cabecera del Modal */}
        <div className="bg-obsidian text-white px-5 sm:px-6 py-4 flex items-center justify-between border-b border-obsidian-border shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold">Cierre y Liquidación de Albarán</h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-coral-500/20 text-coral-500 font-bold border border-coral-500/30">
                Oficial
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5 truncate">
              Salón: <strong className="text-slate-200">{customer.businessName}</strong> ({customer.code}) • {customer.city || 'Almería'}
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-ink-muted hover:text-white rounded-lg transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Resumen de Importes (Base + IVA 21% = Total) */}
          <div className="bg-canvas border border-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs text-ink-secondary font-semibold block uppercase tracking-wider">
                Total Albarán (IVA {Number(vatRate).toFixed(0)}% incluido)
              </span>
              <span className="text-2xl sm:text-3xl font-black text-ink-primary font-mono tabular-nums">
                {totalDec.toFixed(2)} €
              </span>
              <span className="text-[11px] text-ink-secondary font-mono block mt-0.5">
                Base: {Number(subtotalGross).toFixed(2)} € + IVA ({Number(vatRate).toFixed(0)}%): {Number(vatAmount).toFixed(2)} €
              </span>
            </div>
            {new Decimal(totalBonifiedValue).greaterThan(0) && (
              <div className="text-right bg-safe-bg border border-safe/30 px-3 py-1.5 rounded-xl">
                <span className="text-[10px] text-safe font-bold block uppercase tracking-wider flex items-center gap-1 justify-end">
                  <Sparkles className="w-3 h-3 text-safe" />
                  <span>Ahorro Mercadería Regalo</span>
                </span>
                <span className="text-sm font-extrabold text-safe font-mono tabular-nums">
                  +{Number(totalBonifiedValue).toFixed(2)} €
                </span>
              </div>
            )}
          </div>

          {/* 3 Opciones Táctiles de Pago Excluyentes */}
          <div>
            <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-2">
              ¿Cómo abona el cliente en este momento de entrega?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => handleSelectCondition('UNPAID_CC')}
                className={`p-3.5 rounded-xl border-2 text-left transition flex flex-col justify-between h-22 ${
                  paymentCondition === 'UNPAID_CC'
                    ? 'border-coral-500 bg-coral-50/50 shadow-sm'
                    : 'border-border hover:border-border-strong bg-surface'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-black text-ink-primary">1. NO PAGA</span>
                  {paymentCondition === 'UNPAID_CC' && <CheckCircle2 className="w-4 h-4 text-coral-500" />}
                </div>
                <span className="text-[11px] text-ink-secondary">100% a Cuenta Corriente</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectCondition('PAID_FULL')}
                className={`p-3.5 rounded-xl border-2 text-left transition flex flex-col justify-between h-22 ${
                  paymentCondition === 'PAID_FULL'
                    ? 'border-safe bg-safe-bg/60 shadow-sm'
                    : 'border-border hover:border-border-strong bg-surface'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-black text-ink-primary">2. PAGA TOTAL</span>
                  {paymentCondition === 'PAID_FULL' && <CheckCircle2 className="w-4 h-4 text-safe" />}
                </div>
                <span className="text-xs font-bold text-safe font-mono tabular-nums">{totalDec.toFixed(2)} €</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectCondition('PARTIAL_PAYMENT')}
                className={`p-3.5 rounded-xl border-2 text-left transition flex flex-col justify-between h-22 ${
                  paymentCondition === 'PARTIAL_PAYMENT'
                    ? 'border-ink-primary bg-surface-muted shadow-sm'
                    : 'border-border hover:border-border-strong bg-surface'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-black text-ink-primary">3. ENTREGA PARCIAL</span>
                  {paymentCondition === 'PARTIAL_PAYMENT' && <CheckCircle2 className="w-4 h-4 text-ink-primary" />}
                </div>
                <span className="text-[11px] text-ink-secondary">Entrega a cuenta ahora</span>
              </button>
            </div>
          </div>

          {/* Si eligió Pago Parcial o Total: Monto y Medio de Pago */}
          {paymentCondition !== 'UNPAID_CC' && (
            <div className="bg-canvas border border-border rounded-xl p-4 space-y-4">
              {paymentCondition === 'PARTIAL_PAYMENT' && (
                <div>
                  <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1.5">
                    Monto entregado en mano (€):
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-44">
                      <input
                        type="number"
                        step="0.01"
                        value={paidAmountInput}
                        onChange={(e) => setPaidAmountInput(e.target.value)}
                        className="h-11 w-full pl-3 pr-7 bg-surface border-2 border-coral-500 rounded-xl font-bold text-base font-mono text-ink-primary focus:outline-none"
                      />
                      <span className="absolute right-3 top-3 text-xs font-bold text-ink-muted">€</span>
                    </div>

                    {/* Atajos Rápidos */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setPaidAmountInput(totalDec.dividedBy(2).toFixed(2))}
                        className="h-9 px-2.5 bg-surface border border-border hover:bg-surface-muted rounded-lg text-xs font-bold text-ink-primary transition font-mono"
                      >
                        50% ({totalDec.dividedBy(2).toFixed(2)} €)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaidAmountInput('20.00')}
                        className="h-9 px-2.5 bg-surface border border-border hover:bg-surface-muted rounded-lg text-xs font-bold text-ink-primary transition font-mono"
                      >
                        20 €
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaidAmountInput('50.00')}
                        className="h-9 px-2.5 bg-surface border border-border hover:bg-surface-muted rounded-lg text-xs font-bold text-ink-primary transition font-mono"
                      >
                        50 €
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaidAmountInput('100.00')}
                        className="h-9 px-2.5 bg-surface border border-border hover:bg-surface-muted rounded-lg text-xs font-bold text-ink-primary transition font-mono"
                      >
                        100 €
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Selector de Método de Pago */}
              <div>
                <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1.5">
                  Medio de Pago:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { key: 'CASH', label: 'Efectivo', icon: Banknote },
                    { key: 'BANK_TRANSFER', label: 'Transferencia', icon: Landmark },
                    { key: 'DEBIT_CARD', label: 'Tarjeta', icon: CreditCard },
                    { key: 'CHECK', label: 'Talón / Pagaré', icon: FileText },
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setPaymentMethod(m.key)}
                        className={`h-11 px-2.5 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition ${
                          paymentMethod === m.key
                            ? 'bg-obsidian text-white border-obsidian shadow-sm'
                            : 'bg-surface text-ink-primary border-border hover:bg-surface-muted'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Referencia opcional */}
              <div>
                <input
                  type="text"
                  placeholder="Referencia de pago opcional (ej: Nro. Transferencia, banco)..."
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="w-full h-10 px-3 bg-surface border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
                />
              </div>
            </div>
          )}

          {profitAnalysis}

          {/* Observaciones de la nota */}
          <div>
            <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
              Observaciones / Recepción:
            </label>
            <input
              type="text"
              placeholder="Ej: Entregado en recepción a Carmen Ruiz..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full h-11 px-3 bg-canvas border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
            />
          </div>

          {/* Ecuación de Cuenta Corriente (Se estampará en el PDF) */}
          <div className="bg-surface rounded-xl border border-border p-4 text-xs space-y-1.5 font-medium shadow-card">
            <span className="font-bold text-ink-primary uppercase tracking-wider block text-[11px] mb-2">
              ESTADO DE CUENTA CORRIENTE (IMPACTO EN LIBRO MAYOR)
            </span>
            <div className="flex justify-between text-ink-secondary">
              <span>Saldo Anterior del Salón:</span>
              <span className="font-mono font-bold tabular-nums">{prevCustomerBalance.toFixed(2)} €</span>
            </div>
            <div className="flex justify-between text-ink-secondary">
              <span>+ Total de este Albarán:</span>
              <span className="font-mono font-bold tabular-nums">+{totalDec.toFixed(2)} €</span>
            </div>
            <div className="flex justify-between text-safe">
              <span>- Entregado en mano en el momento:</span>
              <span className="font-mono font-bold tabular-nums">-{effectivePaidAmount.toFixed(2)} €</span>
            </div>
            <div className="pt-2 border-t border-border flex justify-between items-center text-ink-primary font-black text-sm">
              <span>NUEVO SALDO TOTAL ACUMULADO:</span>
              <span className="font-mono text-base text-coral-600 font-extrabold tabular-nums">
                {newCustomerAccumulatedBalance.toFixed(2)} €
              </span>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold">
              {error}
            </div>
          )}
        </div>

        {/* Botones de Acción */}
        <div className="p-4 bg-canvas border-t border-border flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-12 px-4 rounded-xl border border-border text-ink-secondary font-bold text-xs hover:bg-surface transition"
          >
            Volver a Editar
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="flex-1 h-12 bg-coral-500 hover:bg-coral-600 active:scale-[0.99] text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              <span>Confirmando...</span>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                <span>CONFIRMAR Y EMITIR ALBARÁN</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
