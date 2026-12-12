import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface MailSendResult {
  simulated: boolean;
  providerMessageId: string;
}

export interface MailAdapter {
  readonly mode: 'simulated' | 'smtp';
  sendMail(message: OutboundEmail): Promise<MailSendResult>;
}

export interface SmtpAdapterConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
  transporter?: Pick<nodemailer.Transporter, 'sendMail'>;
}

export class SimulatedMailAdapter implements MailAdapter {
  readonly mode = 'simulated' as const;

  async sendMail(_message: OutboundEmail): Promise<MailSendResult> {
    return {
      simulated: true,
      providerMessageId: `sim-${crypto.randomUUID()}`,
    };
  }
}

export class SmtpMailAdapter implements MailAdapter {
  readonly mode = 'smtp' as const;
  private readonly from: string;
  private readonly transporter: Pick<nodemailer.Transporter, 'sendMail'>;

  constructor(config: SmtpAdapterConfig) {
    if (!config.host.trim()) {
      throw new Error('SMTP_HOST is required when MAIL_MODE=smtp');
    }
    this.from = config.from;
    this.transporter =
      config.transporter ??
      nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure || config.port === 465,
        ...(config.user ? { auth: { user: config.user, pass: config.pass ?? '' } } : {}),
      });
  }

  async sendMail(message: OutboundEmail): Promise<MailSendResult> {
    const info = await this.transporter.sendMail({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return {
      simulated: false,
      providerMessageId:
        typeof info?.messageId === 'string' && info.messageId.length > 0
          ? info.messageId
          : `smtp-${crypto.randomUUID()}`,
    };
  }
}

export function createMailAdapter(
  options: {
    mailMode: 'simulated' | 'smtp';
    smtp?: SmtpAdapterConfig;
  },
): MailAdapter {
  if (options.mailMode === 'smtp') {
    if (!options.smtp) {
      throw new Error('SMTP configuration is required when mailMode is smtp');
    }
    return new SmtpMailAdapter(options.smtp);
  }
  return new SimulatedMailAdapter();
}

let cachedAdapter: MailAdapter | null = null;

export function getMailAdapter(): MailAdapter {
  if (!cachedAdapter) {
    cachedAdapter = createMailAdapter({
      mailMode: env.MAIL_MODE,
      smtp: {
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
        from: env.MAIL_FROM,
      },
    });
  }
  return cachedAdapter;
}

export function resetMailAdapterCache(): void {
  cachedAdapter = null;
}
