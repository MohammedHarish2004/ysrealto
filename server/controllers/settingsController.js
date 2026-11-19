import { all, get, run } from '../database/db.js';
import { logActivity } from '../utils/logger.js';
import nodemailer from 'nodemailer';

const DEFAULT_EMAIL_BODY = `Dear Sir/Madam, 

Greetings of the day.

Please find attached the Invoice Copy for your reference.

Kindly request you to arrange the payment on or before the due date mentioned in the invoice.

This is a digitally signed document and does not require any signature.

In case of any query on this invoice, Please contact rental@ysrialto.com duly mentioning the invoice number. 

Kind Reminder: As I am a Non-Resident Indian (NRI), I am required by the Indian Income Tax Act to receive rent payments after the deduction of Tax Deducted at Source (TDS). The current TDS rate for rent paid to an NRI is 31.2%.

Please arrange to pay the monthly rent after deducting this TDS amount. You are responsible for depositing the deducted amount with the Indian government and providing me with the TDS certificate on a quarterly basis.

Thanking you with best regards

Mohammed Yaser Panakkat
Mobile No: +91 9633404080
Whats App No (UAE Contact No) : +97150 4000674`;

// Default system settings
const DEFAULT_SETTINGS = {
  dsc_signer_name: 'MOHAMMED MAAZIN YASER',
  dsc_designation: 'Authorized Signatory',
  dsc_location: 'Kannur, Kerala, India',
  dsc_reason: 'Rental Invoice Authentication',
  dsc_mode: 'proxkey_token',
  dsc_token_provider: 'Watchdata PROXKey (e-Mudhra Class 3)',
  dsc_show_green_tick: 'true',
  starting_invoice_number: '301',
  starting_receipt_number: '101',
  starting_tds_number: '1',
  default_tds_rate: '31.2',
  invoice_day_of_month: '24',
  due_day_of_month: '10',
  smtp_host: 'smtp.office365.com',
  smtp_port: '587',
  smtp_user: 'rental@ysrialto.com',
  smtp_pass: 'Welcome@2025',
  smtp_from: 'rental@ysrialto.com',
  smtp_from_name: "Y's Rialto",
  email_subject_template: "Rental Invoice for {month} from Y's Rialto",
  email_body_template: DEFAULT_EMAIL_BODY,
};

// GET /api/settings - Get all settings
export const getSettings = async (req, res) => {
  try {
    const rows = await all('SELECT key, value FROM settings');
    const settingsMap = { ...DEFAULT_SETTINGS };

    for (const r of rows) {
      if (r.key !== 'dsc_driver_path') {
        settingsMap[r.key] = r.value;
      }
    }

    res.json({
      success: true,
      data: settingsMap,
    });
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve settings', error: error.message });
  }
};

// PUT /api/settings - Update settings
export const updateSettings = async (req, res) => {
  try {
    const entries = req.body;

    if (!entries || typeof entries !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid settings payload' });
    }

    for (const [key, value] of Object.entries(entries)) {
      if (key === 'dsc_driver_path') continue; // Skip deprecated field
      await run(
        `INSERT INTO settings (key, value, updated_at) 
         VALUES (?, ?, CURRENT_TIMESTAMP) 
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
        [key, String(value ?? '')]
      );
    }

    await logActivity({
      module: 'Settings',
      action: 'UPDATE',
      entityId: 'global',
      details: { keys: Object.keys(entries) },
    });

    const rows = await all('SELECT key, value FROM settings');
    const settingsMap = { ...DEFAULT_SETTINGS };
    for (const r of rows) {
      if (r.key !== 'dsc_driver_path') {
        settingsMap[r.key] = r.value;
      }
    }

    res.json({
      success: true,
      message: 'Settings updated successfully',
      data: settingsMap,
    });
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ success: false, message: 'Failed to update settings', error: error.message });
  }
};

// POST /api/settings/test-smtp - Test SMTP connection & send test email
export const testSmtpConnection = async (req, res) => {
  try {
    const {
      smtp_host,
      smtp_port,
      smtp_user,
      smtp_pass,
      smtp_from,
      smtp_from_name,
      test_recipient,
    } = req.body || {};

    const host = smtp_host || 'smtp.office365.com';
    const port = parseInt(smtp_port || '587', 10);
    const user = smtp_user || '';
    const pass = smtp_pass || '';
    const from = smtp_from || user || 'rental@ysrialto.com';
    const fromName = smtp_from_name || "Y's Rialto";
    const to = test_recipient || user || from;

    if (!host || !user || !pass) {
      return res.status(400).json({
        success: false,
        message: 'SMTP Host, Username, and Password are required to test connection.',
      });
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      tls: {
        ciphers: 'SSLv3',
        rejectUnauthorized: false,
      },
    });

    // 1. Verify connection
    await transporter.verify();

    // 2. Dispatch a verification email
    const info = await transporter.sendMail({
      from: `"${fromName}" <${from}>`,
      to,
      subject: "Test Email from Y's Rialto Managing System",
      text: `Hello,\n\nThis is a test email confirming that your SMTP settings are configured and functioning correctly.\n\nServer: ${host}:${port}\nUser: ${user}\nTimestamp: ${new Date().toLocaleString()}\n\nBest Regards,\nY's Rialto Managing System`,
    });

    res.json({
      success: true,
      message: `SMTP connection verified and test email sent to ${to}! (Message ID: ${info.messageId})`,
      messageId: info.messageId,
    });
  } catch (error) {
    console.error('SMTP Test Error:', error);
    let friendlyMessage = error.message;
    if (error.code === 'EAUTH' || (error.response && error.response.includes('535 5.7.139'))) {
      friendlyMessage = 'Authentication failed: Microsoft 365 SMTP AUTH is disabled for this tenant. Please enable Authenticated SMTP for this mailbox in Microsoft 365 Admin Center.';
    } else if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
      friendlyMessage = `Cannot connect to SMTP server: ${error.message}`;
    }

    res.status(400).json({
      success: false,
      message: friendlyMessage,
      error: error.message,
    });
  }
};
