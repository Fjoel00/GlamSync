import React, { useState } from 'react';
import { LocalCustomer, db } from '../../db/dexie.db';
import { ApiClient } from '../../services/api.client';
import { X, Building2, User, Phone, MapPin, Landmark, Check } from 'lucide-react';

interface CustomerEditModalProps {
  customer?: LocalCustomer | null;
  onSaved: () => void;
  onClose: () => void;
}

export const CustomerEditModal: React.FC<CustomerEditModalProps> = ({
  customer,
  onSaved,
  onClose,
}) => {
  const [businessName, setBusinessName] = useState(customer?.businessName || '');
  const [contactName, setContactName] = useState(customer?.contactName || '');
  const [taxId, setTaxId] = useState(customer?.taxId || '');
  const [phoneWhatsapp, setPhoneWhatsapp] = useState(customer?.phoneWhatsapp || '');
  const [email, setEmail] = useState(customer?.email || '');
  const [address, setAddress] = useState(customer?.address || '');
  const [city, setCity] = useState(customer?.city || 'Roquetas de Mar');
  const [zone, setZone] = useState(customer?.zone || 'Zona Poniente');
  const [postalCode, setPostalCode] = useState(customer?.postalCode || '04740');
  const [province, setProvince] = useState(customer?.province || 'Almería');
  const [bankName, setBankName] = useState(customer?.bankName || 'Banco Santander');
  const [bankAccount, setBankAccount] = useState(customer?.bankAccount || '');
  const [paymentTerm, setPaymentTerm] = useState(customer?.paymentTerm || 'Cuenta Corriente');
  const [creditLimit, setCreditLimit] = useState(customer?.creditLimit || '1000.00');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) {
      setError('La razón social o nombre comercial es obligatorio');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const payload = {
      businessName: businessName.trim(),
      contactName: contactName.trim() || undefined,
      taxId: taxId.trim() || undefined,
      phoneWhatsapp: phoneWhatsapp.trim() || undefined,
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      city: city.trim() || undefined,
      zone: zone.trim() || undefined,
      postalCode: postalCode.trim() || undefined,
      province: province.trim() || undefined,
      bankName: bankName.trim() || undefined,
      bankAccount: bankAccount.trim() || undefined,
      paymentTerm: paymentTerm.trim() || undefined,
      creditLimit: parseFloat(creditLimit) || 0,
    };

    try {
      if (customer?.id) {
        // Actualizar en backend y local
        await ApiClient.patch(`/customers/${customer.id}`, payload);
        await db.customers.update(customer.id, {
          ...payload,
          creditLimit: String(payload.creditLimit),
          updatedAt: new Date().toISOString(),
        });
      } else {
        // Crear nuevo
        const res = await ApiClient.post('/customers', payload);
        await db.customers.put({
          id: res.id,
          code: res.code,
          businessName: res.businessName,
          contactName: res.contactName,
          taxId: res.taxId,
          phoneWhatsapp: res.phoneWhatsapp,
          email: res.email,
          address: res.address,
          city: res.city,
          zone: res.zone,
          postalCode: res.postalCode,
          province: res.province,
          bankName: res.bankName,
          bankAccount: res.bankAccount,
          paymentTerm: res.paymentTerm,
          creditLimit: String(res.creditLimit || 0),
          currentBalance: '0.00',
          pendingLocalDelta: '0.00',
          isActive: true,
          updatedAt: res.updatedAt || new Date().toISOString(),
        });
      }
      onSaved();
    } catch (err: any) {
      setError(err.message || 'Error guardando datos del cliente');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-obsidian/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-surface rounded-2xl shadow-floating max-w-2xl w-full border border-border overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150">
        <div className="bg-obsidian text-white px-5 sm:px-6 py-4 flex items-center justify-between border-b border-obsidian-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-coral-500/20 text-coral-500 flex items-center justify-center font-bold">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold">
                {customer ? 'Editar Salón / Cliente' : 'Nuevo Salón / Cliente Oficial'}
              </h3>
              <p className="text-xs text-ink-muted">Datos comerciales y fiscales para Albaranes</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-ink-muted hover:text-white rounded-lg transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Razón Social / Nombre Salón *:
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Ej. Salón de Belleza Mediterráneo"
                className="w-full h-11 px-3.5 bg-canvas border border-border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Persona de Contacto:
              </label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Ej. Carmen Ruiz"
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                N.I.F. / C.I.F.:
              </label>
              <input
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                placeholder="Ej. B04112233"
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Teléfono / WhatsApp:
              </label>
              <input
                type="text"
                value={phoneWhatsapp}
                onChange={(e) => setPhoneWhatsapp(e.target.value)}
                placeholder="Ej. 34667856980"
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Correo Electrónico (Para envío de Albaranes):
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="salon@ejemplo.es"
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Domicilio / Dirección:
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ej. Avda. Sabinar, 358 • Local 4"
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Localidad:
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ej. Roquetas de Mar, Almería, El Ejido..."
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Zona Comercial:
              </label>
              <input
                type="text"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                placeholder="Ej. Zona Poniente, Zona Centro..."
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Código Postal:
              </label>
              <input
                type="text"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="Ej. 04740"
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Provincia:
              </label>
              <input
                type="text"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                placeholder="Almería"
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-border">
              <span className="text-xs font-bold text-ink-primary uppercase tracking-wider block mb-2">
                Datos Bancarios y Condiciones de Entrega (Albarán Físico)
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Entidad Bancaria:
              </label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Ej. Banco Santander, BBVA, CaixaBank..."
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Nº Cuenta / IBAN:
              </label>
              <input
                type="text"
                value={bankAccount}
                onChange={(e) => setBankAccount(e.target.value)}
                placeholder="ES00 0000 0000 00 0000000000"
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-mono font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Forma de Pago Habitual:
              </label>
              <input
                type="text"
                value={paymentTerm}
                onChange={(e) => setPaymentTerm(e.target.value)}
                placeholder="Ej. Cuenta Corriente 30 días, Contado..."
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Límite de Crédito (€):
              </label>
              <input
                type="number"
                step="50"
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                placeholder="1000.00"
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-border flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-11 px-4 text-xs font-bold text-ink-secondary hover:bg-canvas rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 px-6 bg-coral-500 hover:bg-coral-600 active:scale-95 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>{isSubmitting ? 'Guardando...' : 'GUARDAR SALÓN'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
