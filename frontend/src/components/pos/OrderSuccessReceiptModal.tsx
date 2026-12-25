import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, LocalOrder, LocalCustomer } from '../../db/dexie.db';
import { OfflinePdfService } from '../../services/offline-pdf.service';
import { CheckCircle2, MessageSquare, FileText, PlusCircle, Mail, Sparkles, RefreshCw } from 'lucide-react';

interface OrderSuccessReceiptModalProps {
  order: LocalOrder;
  customer: LocalCustomer;
  onNewOrder: () => void;
}

export const OrderSuccessReceiptModal: React.FC<OrderSuccessReceiptModalProps> = ({
  order,
  customer,
  onNewOrder,
}) => {
  // Suscripción reactiva en tiempo real a la orden en Dexie
  const liveOrder = useLiveQuery(() => db.orders_local.get(order.id), [order.id]) || order;
  const isSynced = liveOrder.syncStatus === 'SYNCED';

  const handleOpenPdf = () => {
    if (liveOrder.publicPdfUrl && isSynced) {
      window.open(liveOrder.publicPdfUrl, '_blank');
    } else {
      const localPdfUrl = OfflinePdfService.generateOrderPdfUrl(liveOrder, customer);
      window.open(localPdfUrl, '_blank');
    }
  };

  const hasPhone = Boolean(customer.phoneWhatsapp && customer.phoneWhatsapp.trim());

  const handleWhatsApp = () => {
    if (liveOrder.whatsappClickToChatUrl) {
      window.open(liveOrder.whatsappClickToChatUrl, '_blank');
    } else {
      const phone = (customer.phoneWhatsapp || '').replace(/\D/g, '');
      const cleanPhone = phone.length === 9 ? `34${phone}` : phone;
      const text = encodeURIComponent(
        `Hola *${customer.businessName}*, te enviamos la Nota de Pedido *${liveOrder.officialNumber || liveOrder.tempCode}* de *AlmeriaBeauty*.\n\n` +
          `🧾 *Base Imponible:* ${Number(liveOrder.subtotalGross).toFixed(2)} € + *IVA (${Number(liveOrder.vatRate ?? 21).toFixed(0)}%):* ${Number(liveOrder.vatAmount ?? 0).toFixed(2)} €\n` +
          `📦 *Total Albarán:* ${Number(liveOrder.totalAmount).toFixed(2)} €\n` +
          `💶 *Entregado en mano:* ${Number(liveOrder.paidAmount).toFixed(2)} €\n` +
          `📊 *Saldo en Cuenta Corriente:* ${Number(liveOrder.customerResultingBalance).toFixed(2)} €\n\n` +
          `_AlmeriaBeauty • Roquetas de Mar, Almería_\n` +
          `¡Muchas gracias por su confianza!`,
      );
      window.open(cleanPhone ? `https://wa.me/${cleanPhone}?text=${text}` : `https://api.whatsapp.com/send?text=${text}`, '_blank');
    }
  };

  return (
    <div className="fixed inset-0 bg-obsidian/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-surface rounded-2xl shadow-floating max-w-lg w-full p-6 text-center border border-border animate-in zoom-in-95 duration-150">
        <div className="w-16 h-16 bg-safe-bg text-safe rounded-full flex items-center justify-center mx-auto mb-4 border border-safe/30">
          <CheckCircle2 className="w-10 h-10" />
        </div>

        <h2 className="text-xl sm:text-2xl font-black text-ink-primary leading-tight">
          ¡Albarán Registrado con Éxito!
        </h2>

        {/* Indicador reactivo del número oficial correlativo */}
        <div className="mt-2.5 inline-flex items-center gap-2 px-3.5 py-1 bg-canvas border border-border rounded-full text-xs font-mono font-bold text-ink-primary">
          <span>{liveOrder.officialNumber || liveOrder.tempCode}</span>
          <span
            className={`w-2 h-2 rounded-full ${
              isSynced ? 'bg-safe' : 'bg-amber-400 animate-pulse'
            }`}
          ></span>
          <span className="text-[11px] font-sans font-medium text-ink-secondary">
            {isSynced ? 'Correlativo Oficial Sincronizado' : 'Guardado Localmente (Pendiente Sync)'}
          </span>
        </div>

        {/* Resumen Económico */}
        <div className="my-5 bg-canvas border border-border rounded-xl p-4 text-left space-y-2 text-xs">
          <div className="flex justify-between text-ink-secondary">
            <span>Salón / Cliente:</span>
            <strong className="text-ink-primary">{customer.businessName}</strong>
          </div>
          <div className="flex justify-between text-ink-secondary">
            <span>Base Imponible + IVA ({Number(liveOrder.vatRate ?? 21).toFixed(0)}%):</span>
            <span className="font-mono font-semibold text-ink-primary tabular-nums">
              {Number(liveOrder.subtotalGross).toFixed(2)} € + {Number(liveOrder.vatAmount ?? 0).toFixed(2)} €
            </span>
          </div>
          <div className="flex justify-between text-ink-secondary">
            <span>Total Albarán (IVA incl.):</span>
            <span className="font-mono font-bold text-ink-primary tabular-nums">
              {Number(liveOrder.totalAmount).toFixed(2)} €
            </span>
          </div>
          <div className="flex justify-between text-safe">
            <span>Entrega en Mano:</span>
            <span className="font-mono font-bold tabular-nums">
              -{Number(liveOrder.paidAmount).toFixed(2)} €
            </span>
          </div>
          <div className="pt-2 border-t border-border flex justify-between font-black text-sm text-ink-primary">
            <span>Nuevo Saldo Cuenta Corriente:</span>
            <span className="font-mono text-base text-coral-600 font-extrabold tabular-nums">
              {Number(liveOrder.customerResultingBalance).toFixed(2)} €
            </span>
          </div>
        </div>

        {/* Estado Email */}
        <div className="flex items-center justify-center gap-2 text-xs text-ink-secondary mb-5 bg-canvas py-2 rounded-xl border border-border">
          <Mail className="w-4 h-4 text-ink-muted" />
          <span>
            {isSynced
              ? `Email oficial enviado a ${customer.email || 'correo del salón'}`
              : 'El email oficial se enviará al conectar con el servidor'}
          </span>
        </div>

        {/* Botones de Envío y PDF */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleWhatsApp}
            className="w-full h-12 bg-safe hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2"
          >
            <MessageSquare className="w-4 h-4" />
            <span>{hasPhone ? `Enviar por WhatsApp (${customer.phoneWhatsapp})` : 'Compartir por WhatsApp (elegir contacto)'}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPdf}
            className="w-full h-11 bg-surface hover:bg-surface-muted active:scale-[0.99] text-ink-primary border border-border font-bold text-xs rounded-xl transition flex items-center justify-center gap-2"
          >
            <FileText className="w-4 h-4 text-ink-secondary" />
            <span>Visualizar / Imprimir Albarán (PDF)</span>
          </button>

          <button
            type="button"
            onClick={onNewOrder}
            className="w-full h-12 bg-coral-500 hover:bg-coral-600 active:scale-[0.99] text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2 mt-3"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Emitir Siguiente Albarán</span>
          </button>
        </div>
      </div>
    </div>
  );
};
