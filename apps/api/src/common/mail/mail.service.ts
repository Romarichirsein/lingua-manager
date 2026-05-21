import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { Queue } from 'bullmq';
import nodemailer, { Transporter } from 'nodemailer';
import type Mail from 'nodemailer/lib/mailer';

type MailSendResult = {
  previewOnly: boolean;
  messageId?: string | null;
  accepted?: string[];
  queued?: boolean;
  jobId?: string | null;
};

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @InjectQueue('emails')
    private readonly emailQueue?: Queue,
  ) {}

  async sendVerificationEmail(input: {
    to: string;
    firstName?: string | null;
    verificationUrl: string;
  }) {
    const appName = await this.getBrandName();
    return this.sendMail({
      to: input.to,
      subject: `${appName} - Verification de votre email`,
      text: `Bonjour ${input.firstName || ''}\n\nVeuillez verifier votre email via ce lien:\n${input.verificationUrl}\n`,
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
          <h2>${appName}</h2>
          <p>Bonjour ${this.escapeHtml(input.firstName || 'partenaire')},</p>
          <p>Veuillez verifier votre email pour activer votre acces.</p>
          <p><a href="${input.verificationUrl}">Verifier mon email</a></p>
          <p>Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur:</p>
          <p>${this.escapeHtml(input.verificationUrl)}</p>
        </div>
      `,
    });
  }

  async queueVerificationEmail(input: {
    to: string;
    firstName?: string | null;
    verificationUrl: string;
  }) {
    return this.enqueueOrSend('verification-email', input, () =>
      this.sendVerificationEmail(input),
    );
  }

  async sendPasswordResetEmail(input: {
    to: string;
    firstName?: string | null;
    resetUrl: string;
  }) {
    const appName = await this.getBrandName();
    return this.sendMail({
      to: input.to,
      subject: `${appName} - Reinitialisation du mot de passe`,
      text: `Bonjour ${input.firstName || ''}\n\nUtilisez ce lien pour reinitialiser votre mot de passe:\n${input.resetUrl}\n`,
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
          <h2>${appName}</h2>
          <p>Bonjour ${this.escapeHtml(input.firstName || 'partenaire')},</p>
          <p>Une demande de reinitialisation de mot de passe a ete recue.</p>
          <p><a href="${input.resetUrl}">Reinitialiser mon mot de passe</a></p>
          <p>Si vous n'etes pas a l'origine de cette demande, ignorez simplement cet email.</p>
        </div>
      `,
    });
  }

  async queuePasswordResetEmail(input: {
    to: string;
    firstName?: string | null;
    resetUrl: string;
  }) {
    return this.enqueueOrSend('password-reset-email', input, () =>
      this.sendPasswordResetEmail(input),
    );
  }

  async sendTestEmail(to?: string | null): Promise<MailSendResult> {
    const appName = await this.getBrandName();
    const target = to || (await this.getDefaultRecipient());
    return this.sendMail({
      to: target,
      subject: `${appName} - Email de test SMTP`,
      text: `Ceci est un email de test envoye par ${appName}.`,
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
          <h2>${appName}</h2>
          <p>Ceci est un email de test envoye par la plateforme.</p>
          <p>La configuration SMTP semble operationnelle.</p>
        </div>
      `,
    });
  }

  async sendNotificationEmail(input: {
    to: string;
    subject: string;
    message: string;
    headline?: string;
  }) {
    const appName = await this.getBrandName();
    const escapedMessage = this.escapeHtml(input.message).replace(/\n/g, '<br />');
    return this.sendMail({
      to: input.to,
      subject: input.subject,
      text: input.message,
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
          <h2>${this.escapeHtml(appName)}</h2>
          <h3>${this.escapeHtml(input.headline || input.subject)}</h3>
          <p>${escapedMessage}</p>
        </div>
      `,
    });
  }

  async queueNotificationEmail(input: {
    to: string;
    subject: string;
    message: string;
    headline?: string;
  }) {
    return this.enqueueOrSend('notification-email', input, () =>
      this.sendNotificationEmail(input),
    );
  }

  async sendPaymentReminderEmail(input: {
    to: string;
    studentName: string;
    schoolName: string;
    courseLabel: string;
    balance: number;
    dueDate?: string | null;
    customMessage?: string;
  }) {
    const appName = await this.getBrandName();
    const dueDateLabel = input.dueDate
      ? new Date(input.dueDate).toLocaleDateString('fr-FR')
      : 'a confirmer';
    const bodyMessage =
      input.customMessage ||
      `Votre paiement pour ${input.courseLabel} arrive a echeance le ${dueDateLabel}.`;

    return this.sendMail({
      to: input.to,
      subject: `${appName} - Rappel de paiement`,
      text: [
        `Bonjour ${input.studentName},`,
        '',
        bodyMessage,
        `Montant restant: ${Math.round(input.balance).toLocaleString('fr-FR')} FCFA`,
        `Ecole: ${input.schoolName}`,
      ].join('\n'),
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
          <h2>${this.escapeHtml(appName)}</h2>
          <p>Bonjour ${this.escapeHtml(input.studentName)},</p>
          <p>${this.escapeHtml(bodyMessage)}</p>
          <div style="margin:16px 0;padding:16px;border:1px solid #f59e0b;background:#fffbeb;border-radius:8px">
            <div><strong>Formation:</strong> ${this.escapeHtml(input.courseLabel)}</div>
            <div><strong>Montant restant:</strong> ${Math.round(input.balance).toLocaleString('fr-FR')} FCFA</div>
            <div><strong>Echeance:</strong> ${this.escapeHtml(dueDateLabel)}</div>
            <div><strong>Ecole:</strong> ${this.escapeHtml(input.schoolName)}</div>
          </div>
        </div>
      `,
    });
  }

  async queuePaymentReminderEmail(input: {
    to: string;
    studentName: string;
    schoolName: string;
    courseLabel: string;
    balance: number;
    dueDate?: string | null;
    customMessage?: string;
  }) {
    return this.enqueueOrSend('payment-reminder-email', input, () =>
      this.sendPaymentReminderEmail(input),
    );
  }

  async sendPaymentReceiptEmail(input: {
    to: string;
    studentName: string;
    amount: number;
    method: string;
    receiptNumber: string;
    downloadUrl?: string | null;
    receiptBuffer?: Buffer;
    receiptFilename?: string;
  }) {
    const appName = await this.getBrandName();
    return this.sendMail({
      to: input.to,
      subject: `${appName} - Recu ${input.receiptNumber}`,
      text: [
        `Bonjour ${input.studentName},`,
        '',
        `Nous confirmons la reception de votre paiement de ${Math.round(input.amount).toLocaleString('fr-FR')} FCFA.`,
        `Reference: ${input.receiptNumber}`,
        `Methode: ${input.method}`,
        input.downloadUrl ? `Lien de telechargement: ${input.downloadUrl}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
          <h2>${this.escapeHtml(appName)}</h2>
          <p>Bonjour ${this.escapeHtml(input.studentName)},</p>
          <p>Nous confirmons la reception de votre paiement de <strong>${Math.round(input.amount).toLocaleString('fr-FR')} FCFA</strong>.</p>
          <p><strong>Reference:</strong> ${this.escapeHtml(input.receiptNumber)}<br /><strong>Methode:</strong> ${this.escapeHtml(input.method)}</p>
          ${
            input.downloadUrl
              ? `<p><a href="${input.downloadUrl}">Telecharger le recu</a></p>`
              : ''
          }
        </div>
      `,
      attachments:
        input.receiptBuffer && input.receiptFilename
          ? [
              {
                filename: input.receiptFilename,
                content: input.receiptBuffer,
                contentType: 'application/pdf',
              },
            ]
          : undefined,
    });
  }

  async queuePaymentReceiptEmail(input: {
    to: string;
    studentName: string;
    amount: number;
    method: string;
    receiptNumber: string;
    downloadUrl?: string | null;
    receiptBuffer?: Buffer;
    receiptFilename?: string;
  }) {
    return this.enqueueOrSend(
      'payment-receipt-email',
      {
        ...input,
        receiptBuffer: input.receiptBuffer?.toString('base64'),
      },
      () => this.sendPaymentReceiptEmail(input),
    );
  }

  private async sendMail(input: {
    to: string;
    subject: string;
    text: string;
    html: string;
    attachments?: Mail.Attachment[];
  }): Promise<MailSendResult> {
    const transport = await this.createTransport();
    if (!transport) {
      this.logger.warn(
        `SMTP non configure. Email non envoye a ${input.to}. Sujet: ${input.subject}`,
      );
      return { previewOnly: true, messageId: null, accepted: [] };
    }

    const from = await this.getFromAddress();
    const result = await transport.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
      attachments: input.attachments,
    });

    return {
      previewOnly: false,
      messageId: result.messageId,
      accepted: result.accepted.map((item) => String(item)),
    };
  }

  private async enqueueOrSend<T>(
    jobName: string,
    payload: T,
    fallback: () => Promise<MailSendResult>,
  ): Promise<MailSendResult> {
    if (!this.emailQueue) {
      return fallback();
    }

    const job = await this.emailQueue.add(jobName, payload, {
      removeOnComplete: 500,
      removeOnFail: 500,
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000,
      },
    });

    return {
      previewOnly: false,
      queued: true,
      jobId: String(job.id || ''),
      accepted: [],
      messageId: null,
    };
  }

  private async createTransport(): Promise<Transporter | null> {
    const [host, port, user, pass, secure] = await Promise.all([
      this.getSettingValue('smtp_host', process.env.SMTP_HOST || ''),
      this.getSettingValue('smtp_port', process.env.SMTP_PORT || '587'),
      this.getSettingValue('smtp_user', process.env.SMTP_USER || ''),
      this.getSettingValue('smtp_pass', process.env.SMTP_PASSWORD || ''),
      Promise.resolve(String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true'),
    ]);

    if (!host) {
      return null;
    }

    return nodemailer.createTransport({
      host,
      port: parseInt(port || '587', 10) || 587,
      secure,
      auth: user ? { user, pass } : undefined,
    });
  }

  private async getFromAddress() {
    const [fromName, fromEmail] = await Promise.all([
      this.getSettingValue('platform_name', process.env.SMTP_FROM_NAME || process.env.APP_NAME || 'LinguaManager'),
      this.getSettingValue('support_email', process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || 'noreply@linguamanager.local'),
    ]);

    return `${fromName} <${fromEmail}>`;
  }

  private async getBrandName() {
    return this.getSettingValue('platform_name', process.env.APP_NAME || 'LinguaManager');
  }

  private async getDefaultRecipient() {
    return this.getSettingValue(
      'support_email',
      process.env.SMTP_USER || process.env.SMTP_FROM_EMAIL || 'support@linguamanager.local',
    );
  }

  private async getSettingValue(key: string, fallback = '') {
    try {
      const record = await this.prisma.findPlatformSetting(key);
      return String(record?.value || fallback || '').trim();
    } catch {
      return String(fallback || '').trim();
    }
  }

  private escapeHtml(value: string) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
