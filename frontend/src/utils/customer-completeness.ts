import { LocalCustomer } from '../db/dexie.db';

export type MissingFieldKey = 'phone' | 'email' | 'taxId' | 'address';

export interface MissingFieldBadge {
  key: MissingFieldKey;
  label: string;
}

export function getCustomerCompleteness(customer: Partial<LocalCustomer>) {
  const missing: MissingFieldBadge[] = [];

  if (!customer.phoneWhatsapp || !customer.phoneWhatsapp.trim()) {
    missing.push({ key: 'phone', label: 'Sin teléfono' });
  }
  if (!customer.email || !customer.email.trim()) {
    missing.push({ key: 'email', label: 'Sin email' });
  }
  if (!customer.taxId || !customer.taxId.trim()) {
    missing.push({ key: 'taxId', label: 'Sin NIF/CIF' });
  }
  if (!customer.address || !customer.address.trim()) {
    missing.push({ key: 'address', label: 'Sin dirección' });
  }

  const totalFields = 4;
  const completed = totalFields - missing.length;
  return {
    missing,
    isIncomplete: missing.length > 0,
    completedCount: completed,
    totalFields,
    percent: Math.round((completed / totalFields) * 100),
  };
}
