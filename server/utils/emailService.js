import nodemailer from 'nodemailer';
import { get, all } from '../database/db.js';

/**
 * Fetch SMTP settings from the settings table
 */
export const getSmtpSettings = async () => {
  const rows = await all("SELECT key, value FROM settings WHERE key LIKE 'smtp_%'");
  const map = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }

  return {
    host: map.smtp_host || 'smtp.office365.com',
    port: parseInt(map.smtp_port || '587', 10),
    user: map.smtp_user || 'rental@ysrialto.com',
    pass: map.smtp_pass || 'Welcome@2025',
    from: map.smtp_from || 'rental@ysrialto.com',
    fromName: map.smtp_from_name || "Y's Rialto",
  };
};

/**
 * Create Nodemailer transporter
 */
export const createTransporter = async () => {
  const settings = await getSmtpSettings();

  const isSecure = settings.port === 465;

  return {
    transporter: nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: isSecure, // true for 465, false for 587
      auth: {
        user: settings.user,
        pass: settings.pass,
      },
      tls: {
        ciphers: 'SSLv3',
        rejectUnauthorized: false, // Prevents self-signed cert blocks on corporate firewalls
      },
    }),
    settings,
  };
};

/**
 * Send an email with optional attachments
 */
export const sendEmail = async ({ to, cc, bcc, subject, text, html, attachments = [] }) => {
  try {
    const { transporter, settings } = await createTransporter();

    const fromAddress = `"${settings.fromName}" <${settings.from}>`;

    const mailOptions = {
      from: fromAddress,
      to,
      cc,
      bcc,
      replyTo: settings.from,
      subject,
      text,
      html: html || (text ? text.replace(/\n/g, '<br/>') : ''),
      attachments,
    };

    const info = await transporter.sendMail(mailOptions);
    return {
      success: true,
      messageId: info.messageId,
      response: info.response,
    };
  } catch (error) {
    console.error('Email sending failed:', error);

    let friendlyMessage = error.message;
    if (error.code === 'EAUTH' || (error.response && error.response.includes('535 5.7.139'))) {
      friendlyMessage = 'Authentication failed: Microsoft 365 SMTP AUTH is disabled for this tenant. Please enable "Authenticated SMTP" for rental@ysrialto.com in the Microsoft 365 Admin Center (Users > Active Users > Mail > Manage email apps > check Authenticated SMTP).';
    } else if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
      friendlyMessage = `Cannot connect to SMTP server (${error.address || 'smtp.office365.com'}:${error.port || 587}). Check your network connection.`;
    }

    return {
      success: false,
      error: friendlyMessage,
      rawError: error.message,
    };
  }
};
