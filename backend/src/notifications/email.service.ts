import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import * as fs from 'fs';
import { PrismaService } from '../prisma/prisma.service';
import { CurrencyUtil } from '../common/utils/currency.util';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter;

  constructor(private prisma: PrismaService) {
    const host = process.env.SMTP_HOST || 'smtp.resend.com';
    const port = parseInt(process.env.SMTP_PORT || '465', 10);
    const user = process.env.SMTP_USER || '';
    const pass = process.env.SMTP_PASS || '';

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
    });
  }

  async sendOrderVoucherEmail(orderId: string, overrideEmail?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const order = await this.prisma.orderNote.findUnique({
        where: { id: orderId },
        include: {
          customer: true,
          seller: true,
        },
      });

      if (!order) {
        return { success: false, error: 'Nota de pedido no encontrada' };
      }

      const recipient = overrideEmail || order.customer.email;
      if (!recipient) {
        this.logger.warn(`Cliente ${order.customer.businessName} no tiene email registrado. Envío omitido.`);
        return { success: false, error: 'Cliente sin email' };
      }

      const fromAddress = process.env.SMTP_FROM || 'AlmeriaBeauty <comprobantes@almeriabeauty.es>';

      const mailOptions: nodemailer.SendMailOptions = {
        from: fromAddress,
        to: recipient,
        subject: `Albarán ${order.officialNumber} - AlmeriaBeauty`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #141416; color: white; padding: 24px; text-align: left; border-radius: 8px 8px 0 0;">
              <h1 style="margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.5px;">ALMERIABEAUTY</h1>
              <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">Avda. Sabinar, 358 • Local 4 • Roquetas de Mar, Almería • Tel: +34 667 85 69 80</p>
            </div>
            <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px; background-color: #ffffff;">
              <p style="margin-top: 0; font-size: 15px;">Estimado/a <strong>${order.customer.businessName}</strong>,</p>
              <p style="color: #475569; font-size: 14px;">Le hacemos llegar el comprobante oficial correspondiente a su albarán de entrega <strong>${order.officialNumber}</strong>.</p>
              
              <table style="width: 100%; border-collapse: collapse; margin: 20px 0; background-color: #f8fafc; border-radius: 6px; font-size: 14px;">
                <tr>
                  <td style="padding: 10px 14px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Importe Albarán:</td>
                  <td style="padding: 10px 14px; font-weight: bold; text-align: right; border-bottom: 1px solid #f1f5f9;">${CurrencyUtil.formatEUR(order.totalAmount)}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 14px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Entrega / Cobro en mano:</td>
                  <td style="padding: 10px 14px; color: #16a34a; font-weight: bold; text-align: right; border-bottom: 1px solid #f1f5f9;">-${CurrencyUtil.formatEUR(order.paidAmount)}</td>
                </tr>
                <tr style="background-color: #f1f5f9;">
                  <td style="padding: 12px 14px; font-weight: bold; color: #0f172a;">Saldo Total en Cuenta Corriente:</td>
                  <td style="padding: 12px 14px; font-weight: 700; color: #e05a3f; text-align: right; font-size: 16px;">${CurrencyUtil.formatEUR(order.customerResultingBalance)}</td>
                </tr>
              </table>

              <p style="font-size: 13px; color: #64748b; margin-bottom: 24px;">Adjunto encontrará el documento PDF oficial con el desglose detallado de unidades vendidas y bonificadas.</p>
              
              <div style="border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 11px; color: #94a3b8; text-align: center;">
                AlmeriaBeauty Profesionales • Distribución de Peluquería y Estética
              </div>
            </div>
          </div>
        `,
        attachments: order.pdfFilePath && fs.existsSync(order.pdfFilePath)
          ? [
              {
                filename: `${order.officialNumber}.pdf`,
                path: order.pdfFilePath,
                contentType: 'application/pdf',
              },
            ]
          : undefined,
      };

      await this.transporter.sendMail(mailOptions);
      this.logger.log(`Albarán ${order.officialNumber} enviado por email a ${recipient}`);

      await this.prisma.orderNote.update({
        where: { id: order.id },
        data: {
          emailSentAt: new Date(),
          emailError: null,
        },
      });

      return { success: true };
    } catch (err: any) {
      this.logger.error(`Error enviando email de albarán ${orderId}: ${err.message}`);
      await this.prisma.orderNote.update({
        where: { id: orderId },
        data: {
          emailError: err.message,
        },
      });
      return { success: false, error: err.message };
    }
  }
}
