import { Injectable } from '@nestjs/common';
import { CurrencyUtil } from '../common/utils/currency.util';

@Injectable()
export class WhatsappService {
  buildClickToChatUrl(params: {
    phoneWhatsapp?: string;
    businessName: string;
    officialNumber: string;
    subtotalGross?: string | number;
    vatAmount?: string | number;
    totalAmount: string | number;
    paidAmount: string | number;
    customerResultingBalance: string | number;
    publicPdfUrl: string;
  }): string {
    const rawPhone = (params.phoneWhatsapp || '').replace(/\D/g, '');
    const cleanPhone = rawPhone.length === 9 ? `34${rawPhone}` : rawPhone; // Default España 34 si viene 9 dígitos

    const baseLine =
      params.subtotalGross !== undefined && params.vatAmount !== undefined
        ? `🧾 *Base Imponible:* ${CurrencyUtil.formatEUR(params.subtotalGross)} + *IVA (21%):* ${CurrencyUtil.formatEUR(params.vatAmount)}\n`
        : '';

    const message =
      `Hola *${params.businessName}*, te enviamos la Nota de Pedido *${params.officialNumber}* de *AlmeriaBeauty*.\n\n` +
      baseLine +
      `📦 *Total Albarán (IVA incl.):* ${CurrencyUtil.formatEUR(params.totalAmount)}\n` +
      `💶 *Entregado en mano:* ${CurrencyUtil.formatEUR(params.paidAmount)}\n` +
      `📊 *Saldo Actual en Cuenta Corriente:* ${CurrencyUtil.formatEUR(params.customerResultingBalance)}\n\n` +
      `📄 *Ver o descargar PDF aquí:*\n${params.publicPdfUrl}\n\n` +
      `_AlmeriaBeauty • Avda. Sabinar, 358 • Roquetas de Mar, Almería_\n` +
      `¡Muchas gracias por su confianza!`;

    const encoded = encodeURIComponent(message);

    if (cleanPhone) {
      return `https://wa.me/${cleanPhone}?text=${encoded}`;
    }
    return `https://api.whatsapp.com/send?text=${encoded}`;
  }
}
