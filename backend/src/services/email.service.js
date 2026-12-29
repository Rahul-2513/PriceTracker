import nodemailer from 'nodemailer';
import Logger from '../utils/logger.js';

const logger = new Logger('EmailService');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class EmailService {
    constructor() {
        this.transporter = null;
    }

    /**
     * Check if SMTP environment variables are configured.
     */
    isConfigured() {
        return Boolean(
            process.env.SMTP_HOST &&
            process.env.SMTP_PORT &&
            process.env.SMTP_USER &&
            process.env.SMTP_PASSWORD &&
            (process.env.EMAIL_FROM || process.env.SMTP_USER)
        );
    }

    /**
     * Lazily create Nodemailer transporter from env config.
     */
    getTransporter() {
        if (!this.isConfigured()) return null;

        if (!this.transporter) {
            const port = parseInt(process.env.SMTP_PORT, 10) || 587;
            const secure = process.env.SMTP_SECURE === 'true' || port === 465;

            this.transporter = nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port,
                secure,
                auth: {
                    user: process.env.SMTP_USER,
                    pass: process.env.SMTP_PASSWORD
                }
            });
        }

        return this.transporter;
    }

    /**
     * Validate recipient email format.
     */
    isValidEmail(email) {
        return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
    }

    /**
     * Escape HTML entities to prevent injection in email templates.
     */
    escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /**
     * Build a clean responsive HTML email template for product alerts.
     */
    buildAlertEmailHtml({ type, title, message, productTitle, previousPrice, currentPrice, targetPrice, productUrl, currency = 'INR' }) {
        const sym = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '₹';
        const fmt = (v) => (typeof v === 'number' && !Number.isNaN(v) ? `${sym}${v.toLocaleString('en-IN')}` : null);

        const badgeColor = type === 'BACK_IN_STOCK' ? '#2563eb' : type === 'OUT_OF_STOCK' ? '#e11d48' : '#059669';
        const badgeLabel =
            type === 'TARGET_PRICE_REACHED' ? 'Target Price Reached'
                : type === 'PRICE_DROP' ? 'Price Drop Alert'
                : type === 'BACK_IN_STOCK' ? 'Back in Stock'
                : type === 'OUT_OF_STOCK' ? 'Out of Stock'
                : 'Price Alert';

        const safeTitle = this.escapeHtml(title);
        const safeMessage = this.escapeHtml(message);
        const safeProductTitle = this.escapeHtml(productTitle || 'Tracked Product');
        const safeUrl = productUrl && /^https?:\/\//i.test(productUrl) ? this.escapeHtml(productUrl) : null;

        return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e4e4e7;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid #f4f4f5;">
              <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${badgeColor};color:#ffffff;font-size:11px;font-weight:600;letter-spacing:0.3px;">${badgeLabel}</span>
              <h1 style="margin:14px 0 6px;font-size:20px;line-height:1.3;color:#09090b;">${safeTitle}</h1>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#52525b;">${safeMessage}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;">
              <p style="margin:0 0 14px;font-size:15px;font-weight:600;color:#09090b;">${safeProductTitle}</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fafafa;border:1px solid #e4e4e7;border-radius:12px;margin-bottom:20px;">
                ${fmt(previousPrice) ? `<tr><td style="padding:10px 14px;font-size:13px;color:#71717a;">Previous Price</td><td align="right" style="padding:10px 14px;font-size:13px;color:#52525b;text-decoration:line-through;">${fmt(previousPrice)}</td></tr>` : ''}
                ${fmt(currentPrice) ? `<tr><td style="padding:10px 14px;font-size:13px;color:#71717a;">Current Price</td><td align="right" style="padding:10px 14px;font-size:16px;font-weight:700;color:#059669;">${fmt(currentPrice)}</td></tr>` : ''}
                ${fmt(targetPrice) ? `<tr><td style="padding:10px 14px;font-size:13px;color:#71717a;">Target Price</td><td align="right" style="padding:10px 14px;font-size:13px;font-weight:600;color:#18181b;">${fmt(targetPrice)}</td></tr>` : ''}
              </table>
              ${safeUrl ? `<a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:#09090b;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">View Product</a>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background:#fafafa;border-top:1px solid #f4f4f5;font-size:12px;color:#71717a;">
              You received this email because notifications are enabled in your Smart Price Tracker preferences.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
    }

    /**
     * Send an alert email with bounded retry logic.
     * Never exposes credentials in logs.
     * Never reports SENT unless provider confirms delivery.
     *
     * @returns {Promise<{ status: 'SENT'|'FAILED'|'SKIPPED', error?: string, messageId?: string }>}
     */
    async sendAlertEmail({ to, type, title, message, productTitle, previousPrice, currentPrice, targetPrice, productUrl, currency = 'INR', maxRetries = 2 }) {
        if (!this.isValidEmail(to)) {
            logger.warn('Skipping email: invalid recipient address');
            return { status: 'FAILED', error: 'Invalid recipient email address' };
        }

        if (!this.isConfigured()) {
            logger.info('SMTP not configured; email delivery skipped', { type });
            return { status: 'SKIPPED', error: 'SMTP credentials not configured' };
        }

        const transporter = this.getTransporter();
        const from = process.env.EMAIL_FROM || process.env.SMTP_USER;
        const html = this.buildAlertEmailHtml({
            type,
            title,
            message,
            productTitle,
            previousPrice,
            currentPrice,
            targetPrice,
            productUrl,
            currency
        });

        let lastError = null;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                const info = await transporter.sendMail({
                    from,
                    to: to.trim(),
                    subject: title,
                    text: `${title}\n\n${message}${productUrl ? `\n\nView product: ${productUrl}` : ''}`,
                    html
                });

                logger.info('Alert email sent', { type, attempt, messageId: info?.messageId });
                return { status: 'SENT', messageId: info?.messageId };
            } catch (error) {
                lastError = error?.message || 'SMTP send error';
                logger.warn('Alert email attempt failed', { type, attempt, error: lastError });
                if (attempt < maxRetries) {
                    await new Promise(resolve => setTimeout(resolve, 500 * attempt));
                }
            }
        }

        return { status: 'FAILED', error: lastError };
    }
}

const emailService = new EmailService();
export default emailService;
