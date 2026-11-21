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
 * Convert plain text email body to clean HTML with custom text colors & formatting
 * Supports: [red]...[/red], [blue]...[/blue], [green]...[/green], [orange]...[/orange],
 *           [purple]...[/purple], [color=#hex or name]...[/color], [b]...[/b], [u]...[/u], [i]...[/i]
 * Also auto-detects "Kind Reminder" as red if no explicit color tags are provided.
 */
export const formatEmailBodyToHtml = (text) => {
  if (!text) return '';

  let processed = text
    .replace(/\[red\](.*?)\[\/red\]/gis, '<span style="color: #dc2626; font-weight: bold;">$1</span>')
    .replace(/\[blue\](.*?)\[\/blue\]/gis, '<span style="color: #2563eb; font-weight: bold;">$1</span>')
    .replace(/\[green\](.*?)\[\/green\]/gis, '<span style="color: #16a34a; font-weight: bold;">$1</span>')
    .replace(/\[orange\](.*?)\[\/orange\]/gis, '<span style="color: #ea580c; font-weight: bold;">$1</span>')
    .replace(/\[purple\](.*?)\[\/purple\]/gis, '<span style="color: #9333ea; font-weight: bold;">$1</span>')
    .replace(/\[color=([^\]]+)\](.*?)\[\/color\]/gis, '<span style="color: $1;">$2</span>')
    .replace(/\[b\](.*?)\[\/b\]/gis, '<strong style="font-weight: bold;">$1</strong>')
    .replace(/\[u\](.*?)\[\/u\]/gis, '<span style="text-decoration: underline;">$1</span>')
    .replace(/\[i\](.*?)\[\/i\]/gis, '<em style="font-style: italic;">$1</em>');

  const paragraphs = processed.split(/\r?\n\s*\r?\n/);
  return paragraphs
    .map((para) => {
      const cleanPara = para.trim().replace(/\r?\n/g, '<br/>');
      if (!cleanPara) return '';

      // If the paragraph contains "Kind Reminder" and doesn't already have explicit color tags
      if (/kind\s+reminder/i.test(cleanPara) && !cleanPara.includes('style="color:')) {
        return `<p style="margin: 14px 0; line-height: 1.6; color: #dc2626; font-weight: bold; font-size: 14px;">${cleanPara}</p>`;
      }
      return `<p style="margin: 12px 0; line-height: 1.6; color: #1e293b; font-size: 14px;">${cleanPara}</p>`;
    })
    .filter(Boolean)
    .join('');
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
      html: html || (text ? formatEmailBodyToHtml(text) : ''),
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
