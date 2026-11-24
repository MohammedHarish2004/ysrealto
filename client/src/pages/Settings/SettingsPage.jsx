import React, { useState, useEffect, useRef } from 'react';
import {
  Settings as SettingsIcon,
  ShieldCheck,
  Usb,
  CheckCircle2,
  AlertCircle,
  FileText,
  Save,
  RefreshCw,
  Sliders,
  Check,
  Mail,
  Send,
  Eye,
  EyeOff,
  Server,
  Lock,
  Download,
  Archive,
  FolderArchive,
  HardDrive,
  Database,
  Receipt,
  Palette,
  Bold,
  Italic,
  Underline,
} from 'lucide-react';
import { settingsService } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { useToast } from '../../context/ToastContext';
import { parseColorTagsToHtml, insertTagInTextarea } from '../../utils/emailFormatter';

export const SettingsPage = () => {
  const [activeTab, setActiveTab] = useState('signature'); // 'signature' | 'email' | 'invoicing'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Test SMTP state
  const [testRecipient, setTestRecipient] = useState('');
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Email template editor & preview
  const [emailBodyTab, setEmailBodyTab] = useState('edit'); // 'edit' | 'preview'
  const [templateType, setTemplateType] = useState('invoice'); // 'invoice' | 'receipt'
  const [customColor, setCustomColor] = useState('#dc2626');
  const emailTextareaRef = useRef(null);
  const receiptEmailTextareaRef = useRef(null);

  const handleApplyColor = (openTag, closeTag, placeholder = 'Text') => {
    const isReceipt = templateType === 'receipt';
    const field = isReceipt ? 'receipt_email_body_template' : 'email_body_template';
    const textarea = isReceipt ? receiptEmailTextareaRef.current : emailTextareaRef.current;
    insertTagInTextarea(
      textarea,
      settings[field] || '',
      (val) => handleChange(field, val),
      openTag,
      closeTag,
      placeholder
    );
  };

  const [settings, setSettings] = useState({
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
    email_body_template: `Dear Sir/Madam, 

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
Whats App No (UAE Contact No) : +97150 4000674`,
    receipt_email_subject_template: "Payment Receipt for {month} from Y's Rialto",
    receipt_email_body_template: `Dear Sir/Madam, 

Greetings of the day.

Please find attached the official Payment Receipt for your reference.

Thank you for your prompt payment for the Month of {month}.

In case of any query on this receipt, please contact rental@ysrialto.com duly mentioning the receipt number.

Thanking you with best regards

Mohammed Yaser Panakkat
Mobile No: +91 9633404080
Whats App No (UAE Contact No) : +97150 4000674`,
  });

  const toast = useToast();

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await settingsService.get();
      if (res && res.success && res.data) {
        setSettings((prev) => ({ ...prev, ...res.data }));
        if (res.data.smtp_user && !testRecipient) {
          setTestRecipient(res.data.smtp_user);
        }
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field, val) => {
    setSettings((prev) => ({ ...prev, [field]: val }));
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    try {
      setSaving(true);
      const res = await settingsService.update(settings);
      if (res && res.success) {
        toast.success('Configuration saved successfully');
        setSettings((prev) => ({ ...prev, ...res.data }));
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleTestSmtp = async (e) => {
    e?.preventDefault();
    const recipient = testRecipient.trim() || settings.smtp_user || settings.smtp_from;
    if (!recipient) {
      toast.error('Please enter a test recipient email address');
      return;
    }

    try {
      setTestingSmtp(true);
      setTestResult(null);

      const res = await settingsService.testSmtp({
        smtp_host: settings.smtp_host,
        smtp_port: settings.smtp_port,
        smtp_user: settings.smtp_user,
        smtp_pass: settings.smtp_pass,
        smtp_from: settings.smtp_from,
        smtp_from_name: settings.smtp_from_name,
        test_recipient: recipient,
      });

      if (res && res.success) {
        setTestResult({
          success: true,
          message: res.message || `Test email dispatched successfully to ${recipient}`,
        });
        toast.success('SMTP verified! Test email sent.');
      } else {
        throw new Error(res?.message || 'SMTP verification failed');
      }
    } catch (err) {
      console.error('SMTP test error:', err);
      setTestResult({
        success: false,
        message: err.message || 'Failed to connect to SMTP server',
      });
      toast.error(err.message || 'SMTP test failed');
    } finally {
      setTestingSmtp(false);
    }
  };

  const [backingUp, setBackingUp] = useState(false);

  const handleDownloadBackup = async () => {
    try {
      setBackingUp(true);
      toast.info('Preparing complete system backup (.zip)...');

      const response = await settingsService.downloadBackup();

      let fileName = `ys_rialto_backup_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.zip`;
      const disposition = response.headers.get('content-disposition');
      if (disposition && disposition.indexOf('filename=') !== -1) {
        const match = disposition.match(/filename="?([^";]+)"?/);
        if (match && match[1]) fileName = match[1];
      }

      const blob = await response.blob();

      // If browser supports showSaveFilePicker, prompt user to select destination folder (Downloads / custom)
      if (typeof window.showSaveFilePicker === 'function') {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: fileName,
            types: [
              {
                description: 'ZIP Archive (*.zip)',
                accept: { 'application/zip': ['.zip'] },
              },
            ],
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          toast.success(`Backup saved successfully: ${fileName}`);
          return;
        } catch (pickerErr) {
          if (pickerErr.name === 'AbortError') {
            toast.info('Backup save cancelled');
            return;
          }
          console.warn('File picker warning, using direct download:', pickerErr);
        }
      }

      // Fallback for browsers without showSaveFilePicker: direct download to Downloads folder
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Backup downloaded to your Downloads folder: ${fileName}`);
    } catch (err) {
      console.error('Backup download error:', err);
      toast.error(err.message || 'Failed to download system backup');
    } finally {
      setBackingUp(false);
    }
  };

  return (
    <div className="space-y-6 ">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">System Settings & Configuration</h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure Digital Signatures (DSC), SMTP credentials, email templates, and invoice parameters
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={Download}
            onClick={handleDownloadBackup}
            isLoading={backingUp}
            className="text-emerald-700 hover:text-emerald-800 border-emerald-300 bg-emerald-50/60 hover:bg-emerald-100/60 font-semibold"
            title="Download full backup (.zip) with database and all PDF files"
          >
            Backup System (.zip)
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            onClick={fetchSettings}
            isLoading={loading}
          >
            Reload
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={Save}
            onClick={handleSave}
            isLoading={saving}
          >
            Save All Settings
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('signature')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition ${
            activeTab === 'signature'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Digital Signature & Token
        </button>

        <button
          onClick={() => setActiveTab('email')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition ${
            activeTab === 'email'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Mail className="w-4 h-4" />
          Email & SMTP Configuration
        </button>

        <button
          onClick={() => setActiveTab('invoicing')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition ${
            activeTab === 'invoicing'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileText className="w-4 h-4" />
          Invoices, Receipts & TDS Sequences
        </button>

        <button
          onClick={() => setActiveTab('backup')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition ${
            activeTab === 'backup'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Archive className="w-4 h-4" />
          System Backup (.zip)
        </button>
      </div>

      {/* TAB 1: DIGITAL SIGNATURE */}
      {activeTab === 'signature' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Settings Form (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            <Card>
              <CardHeader
                title="Signature Configuration"
                subtitle="Configure the authorized signatory profile and certificate credentials"
              />
              <CardBody className="space-y-4 text-xs">
                {/* Signing Mode Selector */}
                <div>
                  <label className="block font-semibold text-slate-800 mb-2">Signature Mode</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => handleChange('dsc_mode', 'proxkey_token')}
                      className={`p-3.5 rounded-lg border text-left transition flex flex-col justify-between ${
                        settings.dsc_mode === 'proxkey_token' || settings.dsc_mode === 'visual_stamp'
                          ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-slate-900 text-xs">PROXKey USB Digital Signature</span>
                        {(settings.dsc_mode === 'proxkey_token' || settings.dsc_mode === 'visual_stamp') && (
                          <Check className="w-3.5 h-3.5 text-blue-600" />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 leading-tight">
                        Applies digital signature when PROXKey USB token is plugged into PC
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleChange('dsc_mode', 'none')}
                      className={`p-3.5 rounded-lg border text-left transition flex flex-col justify-between ${
                        settings.dsc_mode === 'none'
                          ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-slate-900 text-xs">Unsigned</span>
                        {settings.dsc_mode === 'none' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                      </div>
                      <span className="text-[10px] text-slate-500 leading-tight">
                        Leaves signature box blank until USB token is plugged in
                      </span>
                    </button>
                  </div>
                </div>

                {/* Signer Name */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Signer Full Name (as per DSC Certificate)
                  </label>
                  <input
                    type="text"
                    value={settings.dsc_signer_name}
                    onChange={(e) => handleChange('dsc_signer_name', e.target.value)}
                    placeholder="e.g. MOHAMMED MAAZIN YASER"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 uppercase font-mono"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Must match the Subject CN in your e-Mudhra Class 3 token certificate
                  </span>
                </div>

                {/* Designation / Authority */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Signatory Designation
                  </label>
                  <input
                    type="text"
                    value={settings.dsc_designation}
                    onChange={(e) => handleChange('dsc_designation', e.target.value)}
                    placeholder="Authorized Signatory"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                {/* Location */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Signing Location
                  </label>
                  <input
                    type="text"
                    value={settings.dsc_location}
                    onChange={(e) => handleChange('dsc_location', e.target.value)}
                    placeholder="Kannur, Kerala, India"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                {/* Signing Reason */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Signing Reason
                  </label>
                  <input
                    type="text"
                    value={settings.dsc_reason}
                    onChange={(e) => handleChange('dsc_reason', e.target.value)}
                    placeholder="Rental Invoice Authentication"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
              </CardBody>
            </Card>
          </div>

          {/* Live Preview & Info (5 cols) */}
          <div className="lg:col-span-5 space-y-6">
            <Card>
              <CardHeader
                title="Live Signature Box Preview"
                subtitle="Exact appearance on bottom-right of generated invoice PDFs"
              />
              <CardBody className="p-6 flex flex-col items-center justify-center bg-slate-50/50">
                <div className="w-56 h-28 border border-slate-300 rounded bg-white p-3 shadow-2xs relative flex flex-col justify-between">
                  <div className="space-y-1">
                    <span className="text-[9px] text-slate-400 block leading-none">Digitally signed by</span>
                    <span className="text-[10px] font-bold text-slate-900 block font-mono">
                      {settings.dsc_signer_name || 'MOHAMMED MAAZIN YASER'}
                    </span>
                    <span className="text-[9px] text-slate-500 block">
                      Date: {new Date().toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] text-slate-500 font-semibold block">Authorized Signature</span>
                  </div>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Token Compatibility & Driver Status" />
              <CardBody className="space-y-3 text-xs">
                <div className="flex items-center gap-2">
                  <Usb className="w-4 h-4 text-blue-600" />
                  <span className="font-semibold text-slate-800">Watchdata PROXKey USB (e-Mudhra Class 3)</span>
                </div>
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5 text-slate-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Native Windows CryptoAPI / PnP hardware detection</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>e-Mudhra Class 3 DSC compliant</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Batch signing for all 5 co-owners</span>
                  </div>
                </div>
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: EMAIL & SMTP CONFIGURATION */}
      {activeTab === 'email' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* SMTP Server Credentials (6 cols) */}
            <div className="lg:col-span-6 space-y-6">
              <Card>
                <CardHeader
                  title="SMTP Server Credentials"
                  subtitle="Configure your outgoing mail server (Microsoft 365, Gmail, custom SMTP)"
                />
                <CardBody className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">SMTP Host</label>
                      <input
                        type="text"
                        value={settings.smtp_host}
                        onChange={(e) => handleChange('smtp_host', e.target.value)}
                        placeholder="e.g. smtp.office365.com"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Port</label>
                      <input
                        type="number"
                        value={settings.smtp_port}
                        onChange={(e) => handleChange('smtp_port', e.target.value)}
                        placeholder="587"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                      />
                    </div>
                  </div>

                  {/* Username / Email */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      SMTP Username / Email Address
                    </label>
                    <input
                      type="email"
                      value={settings.smtp_user}
                      onChange={(e) => handleChange('smtp_user', e.target.value)}
                      placeholder="rental@ysrialto.com"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                    />
                  </div>

                  {/* Password */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      SMTP Password / App Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={settings.smtp_pass}
                        onChange={(e) => handleChange('smtp_pass', e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full px-3 py-2 pr-10 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* From Email & Name */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        From Email (Sender)
                      </label>
                      <input
                        type="email"
                        value={settings.smtp_from}
                        onChange={(e) => handleChange('smtp_from', e.target.value)}
                        placeholder="rental@ysrialto.com"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        From Name (Display)
                      </label>
                      <input
                        type="text"
                        value={settings.smtp_from_name}
                        onChange={(e) => handleChange('smtp_from_name', e.target.value)}
                        placeholder="Y's Rialto"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </CardBody>
              </Card>

              {/* SMTP Test Connection Box */}
              <Card>
                <CardHeader
                  title="Test SMTP Connection"
                  subtitle="Dispatch a live test email to verify your outgoing server connection"
                />
                <CardBody className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Test Recipient Email
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={testRecipient}
                        onChange={(e) => setTestRecipient(e.target.value)}
                        placeholder="e.g. rental@ysrialto.com"
                        className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={Send}
                        onClick={handleTestSmtp}
                        isLoading={testingSmtp}
                      >
                        Send Test Email
                      </Button>
                    </div>
                  </div>

                  {testResult && (
                    <div
                      className={`p-3 rounded-lg border text-xs flex items-start space-x-2 ${
                        testResult.success
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-800'
                      }`}
                    >
                      {testResult.success ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 whitespace-pre-wrap leading-relaxed">
                        {testResult.message}
                      </div>
                    </div>
                  )}
                </CardBody>
              </Card>
            </div>

            {/* Email Templates (6 cols) */}
            <div className="lg:col-span-6 space-y-6">
              <Card>
                <CardHeader
                  title="Email Template Customization"
                  subtitle={
                    templateType === 'invoice'
                      ? 'Configure default subject line and body text for invoice dispatches'
                      : 'Configure default subject line and body text for payment receipt dispatches'
                  }
                />
                <CardBody className="space-y-4 text-xs">
                  {/* Template Sub-Tab Toggle */}
                  <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-lg w-fit border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setTemplateType('invoice')}
                      className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                        templateType === 'invoice'
                          ? 'bg-white text-blue-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 text-blue-600" />
                      <span>Invoice Template</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemplateType('receipt')}
                      className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                        templateType === 'receipt'
                          ? 'bg-white text-emerald-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Receipt Template</span>
                    </button>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-semibold text-slate-700">
                        {templateType === 'invoice'
                          ? 'Default Invoice Subject Template'
                          : 'Default Receipt Subject Template'}
                      </label>
                      <span className="text-[10px] text-slate-400">
                        Available: {templateType === 'invoice' ? '{month}, {invoice_number}, {customer_name}' : '{month}, {receipt_number}, {customer_name}, {payment_date}, {amount}'}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={templateType === 'invoice' ? (settings.email_subject_template || '') : (settings.receipt_email_subject_template || '')}
                      onChange={(e) =>
                        handleChange(
                          templateType === 'invoice' ? 'email_subject_template' : 'receipt_email_subject_template',
                          e.target.value
                        )
                      }
                      placeholder={
                        templateType === 'invoice'
                          ? "Rental Invoice for {month} from Y's Rialto"
                          : "Payment Receipt for {month} from Y's Rialto"
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium text-slate-800"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <label className="block font-semibold text-slate-700">
                          {templateType === 'invoice'
                            ? 'Default Email Body Template (NRI TDS & Bank Notice)'
                            : 'Default Receipt Body Template (Payment Confirmation)'}
                        </label>
                        <span className="text-[11px] text-slate-500">
                          Select text and click any color to style it. All colors render directly in tenant inboxes.
                        </span>
                      </div>
                      <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
                        <button
                          type="button"
                          onClick={() => setEmailBodyTab('edit')}
                          className={`px-3 py-1 rounded-md font-medium transition-colors ${emailBodyTab === 'edit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                          ✏️ Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setEmailBodyTab('preview')}
                          className={`px-3 py-1 rounded-md font-medium transition-colors ${emailBodyTab === 'preview' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                          👁️ Preview
                        </button>
                      </div>
                    </div>

                    {emailBodyTab === 'edit' ? (
                      <div>
                        {/* Formatting & Color Palette Toolbar */}
                        <div className="flex flex-wrap items-center gap-1.5 p-2 bg-slate-100/80 border border-slate-200 border-b-0 rounded-t-lg">
                          <span className="text-[11px] font-semibold text-slate-600 mr-1 flex items-center gap-1">
                            <Palette className="w-3.5 h-3.5 text-slate-500" /> Colors:
                          </span>

                          {/* Quick Color Buttons */}
                          <button
                            type="button"
                            title="Format in Red"
                            onClick={() => handleApplyColor('[red]', '[/red]', 'Important Notice')}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-red-700 bg-red-100 hover:bg-red-200 border border-red-300 rounded shadow-2xs transition-colors"
                          >
                            <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block"></span> Red
                          </button>

                          <button
                            type="button"
                            title="Format in Blue"
                            onClick={() => handleApplyColor('[blue]', '[/blue]', 'Information')}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-blue-700 bg-blue-100 hover:bg-blue-200 border border-blue-300 rounded shadow-2xs transition-colors"
                          >
                            <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block"></span> Blue
                          </button>

                          <button
                            type="button"
                            title="Format in Green"
                            onClick={() => handleApplyColor('[green]', '[/green]', 'Approved / Paid')}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded shadow-2xs transition-colors"
                          >
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block"></span> Green
                          </button>

                          {/* Custom Color Picker */}
                          <div className="inline-flex items-center gap-1 pl-1 ml-1 border-l border-slate-300">
                            <input
                              type="color"
                              value={customColor}
                              onChange={(e) => setCustomColor(e.target.value)}
                              className="w-5 h-5 rounded cursor-pointer border border-slate-300 p-0"
                              title="Pick custom color"
                            />
                            <button
                              type="button"
                              onClick={() => handleApplyColor(`[color=${customColor}]`, '[/color]', 'Custom Colored Text')}
                              className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded shadow-2xs transition-colors"
                            >
                              Apply Custom
                            </button>
                          </div>

                          {/* Style Modifiers */}
                          <div className="inline-flex items-center gap-1 pl-1 ml-1 border-l border-slate-300">
                            <button
                              type="button"
                              title="Bold"
                              onClick={() => handleApplyColor('[b]', '[/b]', 'Bold text')}
                              className="p-1 text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded shadow-2xs"
                            >
                              <Bold className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Italic"
                              onClick={() => handleApplyColor('[i]', '[/i]', 'Italic text')}
                              className="p-1 text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded shadow-2xs"
                            >
                              <Italic className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Underline"
                              onClick={() => handleApplyColor('[u]', '[/u]', 'Underlined text')}
                              className="p-1 text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded shadow-2xs"
                            >
                              <Underline className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {templateType === 'invoice' ? (
                          <textarea
                            ref={emailTextareaRef}
                            value={settings.email_body_template || ''}
                            onChange={(e) => handleChange('email_body_template', e.target.value)}
                            rows={14}
                            className="w-full p-3 text-xs border border-slate-200 rounded-b-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-sans leading-relaxed text-slate-800"
                          />
                        ) : (
                          <textarea
                            ref={receiptEmailTextareaRef}
                            value={settings.receipt_email_body_template || ''}
                            onChange={(e) => handleChange('receipt_email_body_template', e.target.value)}
                            rows={14}
                            className="w-full p-3 text-xs border border-slate-200 rounded-b-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-sans leading-relaxed text-slate-800"
                          />
                        )}
                      </div>
                    ) : (
                      /* Live Rendered Email Preview in Settings */
                      <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50/50">
                        <div className="p-3 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
                          <div>
                            <span className="font-semibold text-slate-800">Subject: </span>
                            {templateType === 'invoice'
                              ? (settings.email_subject_template || "Rental Invoice for {month} from Y's Rialto")
                                  .replace(/{month}/g, 'November 2026')
                                  .replace(/{invoice_number}/g, '301H')
                                  .replace(/{customer_name}/g, 'ABC Corp Ltd.')
                              : (settings.receipt_email_subject_template || "Payment Receipt for {month} from Y's Rialto")
                                  .replace(/{month}/g, 'November 2026')
                                  .replace(/{receipt_number}/g, '101H')
                                  .replace(/{customer_name}/g, 'ABC Corp Ltd.')
                                  .replace(/{amount}/g, '₹45,000.00')
                                  .replace(/{payment_date}/g, '2026-11-20')}
                          </div>
                          <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-medium">
                            Live Preview
                          </span>
                        </div>
                        <div
                          className="p-5 bg-white min-h-[300px] max-h-[450px] overflow-y-auto text-xs leading-relaxed"
                          dangerouslySetInnerHTML={{
                            __html: parseColorTagsToHtml(
                              templateType === 'invoice'
                                ? (settings.email_body_template || '').replace(/{month}/g, 'November 2026')
                                : (settings.receipt_email_body_template || '')
                                    .replace(/{month}/g, 'November 2026')
                                    .replace(/{receipt_number}/g, '101H')
                                    .replace(/{customer_name}/g, 'ABC Corp Ltd.')
                                    .replace(/{amount}/g, '₹45,000.00')
                                    .replace(/{payment_date}/g, '2026-11-20'),
                              { previewVariables: true }
                            ),
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="p-3 bg-blue-50/60 rounded-lg border border-blue-200/80 text-[11px] text-blue-900 leading-relaxed space-y-1">
                    <span className="font-semibold block mb-0.5">Template & Formatting Guide</span>
                    <div>
                      Highlight any text in the editor and click <span className="font-bold text-red-600">[Red]</span>, <span className="font-bold text-blue-600">[Blue]</span>, <span className="font-bold text-emerald-600">[Green]</span>, or use the color picker to format text in any color.
                    </div>
                    <div className="text-[10px] text-blue-700 pt-0.5">
                      Available placeholders:
                      <code className="bg-white/80 px-1 py-0.2 rounded border border-blue-200 font-mono ml-1">{'{month}'}</code>, 
                      <code className="bg-white/80 px-1 py-0.2 rounded border border-blue-200 font-mono ml-1">{templateType === 'invoice' ? '{invoice_number}' : '{receipt_number}'}</code>, 
                      <code className="bg-white/80 px-1 py-0.2 rounded border border-blue-200 font-mono ml-1">{'{customer_name}'}</code>
                      {templateType === 'receipt' && (
                        <>
                          , <code className="bg-white/80 px-1 py-0.2 rounded border border-blue-200 font-mono ml-1">{'{payment_date}'}</code>, 
                          <code className="bg-white/80 px-1 py-0.2 rounded border border-blue-200 font-mono ml-1">{'{amount}'}</code>
                        </>
                      )}.
                    </div>
                  </div>
                </CardBody>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: GENERAL INVOICING, RECEIPTS & TDS */}
      {activeTab === 'invoicing' && (
        <Card>
          <CardHeader
            title="Invoices, Receipts & TDS Configuration"
            subtitle="Default sequence numbering, receipt starting numbers, and tax withholding rates"
          />
          <CardBody className="space-y-4 max-w-lg text-xs">
            {/* Invoice Sequence */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Starting Invoice Sequence Number
              </label>
              <input
                type="number"
                value={settings.starting_invoice_number}
                onChange={(e) => handleChange('starting_invoice_number', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Initial invoice number for all owners starts at this value (e.g. 301 or 401). Subsequent invoices increment sequentially (301, 302, 303...).
              </span>
            </div>

            {/* Receipt Sequence */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Starting Receipt Sequence Number
              </label>
              <input
                type="number"
                value={settings.starting_receipt_number || '101'}
                onChange={(e) => handleChange('starting_receipt_number', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Initial receipt sequence number for co-owners (e.g. 101 or 301). Subsequent receipts increment sequentially with owner suffix (101H, 102H...).
              </span>
            </div>

            {/* TDS Sequence */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Starting TDS Sequence Number
              </label>
              <input
                type="number"
                value={settings.starting_tds_number || '1'}
                onChange={(e) => handleChange('starting_tds_number', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Initial TDS sequence number (e.g. 1). Records auto-format as 001, 002...
              </span>
            </div>

            {/* Default TDS Rate */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Default TDS Withholding Rate (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={settings.default_tds_rate || '31.2'}
                onChange={(e) => handleChange('default_tds_rate', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Default withholding tax percentage auto-applied when recording NRI rent receipts (default 31.2%).
              </span>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80 text-[11px] text-slate-600">
              <span className="font-semibold text-slate-800 block mb-0.5">Automated Multi-Owner Distribution</span>
              Sequences are maintained per owner, ensuring clean independent auditing and sequential receipt generation.
            </div>

            <div className="pt-2">
              <Button
                variant="primary"
                size="sm"
                icon={Save}
                onClick={handleSave}
                isLoading={saving}
              >
                Save Settings
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      {/* TAB 4: SYSTEM DATA & STORAGE BACKUP */}
      {activeTab === 'backup' && (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Complete System & Database Backup"
              subtitle="Generate and download a compressed (.zip) archive containing the live database and all storage files"
            />
            <CardBody className="space-y-6 text-xs text-slate-700">
              <div className="p-4 bg-blue-50/70 border border-blue-200/80 rounded-xl space-y-2">
                <div className="flex items-center gap-2 font-bold text-blue-900 text-sm">
                  <Archive className="w-4 h-4 text-blue-600" />
                  What is included in this backup archive?
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Clicking the button below creates a complete, standalone <strong>ZIP bundle</strong> of your entire system. The archive contains:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div className="p-3 bg-white rounded-lg border border-blue-100 flex items-start gap-2.5 shadow-2xs">
                    <Database className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-slate-900 block">Main Database (`storage/db/`)</span>
                      <span className="text-[11px] text-slate-500">Live main SQLite database (`ys_rialto.db`). Cleaned and checkpointed with zero temporary WAL/SHM overhead.</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded-lg border border-blue-100 flex items-start gap-2.5 shadow-2xs">
                    <FileText className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-slate-900 block">Invoice PDF Files (`storage/invoices/`)</span>
                      <span className="text-[11px] text-slate-500">All generated and itemized rental invoice PDF documents directly in one folder.</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded-lg border border-blue-100 flex items-start gap-2.5 shadow-2xs">
                    <Receipt className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-slate-900 block">Receipt PDF Files (`storage/receipts/`)</span>
                      <span className="text-[11px] text-slate-500">All generated payment, transfer, and TDS settlement receipt PDF documents.</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-xl space-y-2">
                <div className="flex items-center gap-2 font-semibold text-emerald-900 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Instant 1-Step Restoration:
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  To restore your entire system on any computer or server, simply extract and paste the backed-up <strong className="text-slate-800">storage</strong> folder directly into <strong className="text-slate-800">server/storage</strong>. All database tables, customer history, invoice PDFs, and receipt PDFs will be immediately restored with zero configuration!
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2">
                <div className="flex items-center gap-2 font-semibold text-slate-900 text-xs">
                  <Download className="w-4 h-4 text-slate-600" />
                  Selecting Download Location:
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  When you click <strong>Generate & Download Backup (.zip)</strong>, your browser will open a <strong>"Save As" dialog</strong> so you can choose the destination folder (such as <strong>Downloads</strong>, an external USB drive, or any folder on your computer). If direct save dialog is not supported by your browser, it will automatically save directly into your system's <strong>Downloads</strong> folder.
                </p>
              </div>

              <div className="pt-2 flex items-center gap-3">
                <Button
                  variant="primary"
                  size="md"
                  icon={Download}
                  onClick={handleDownloadBackup}
                  isLoading={backingUp}
                  className="bg-emerald-600 hover:bg-emerald-700 font-bold px-6 py-2.5 shadow-sm"
                >
                  Generate & Download Backup (.zip)
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
};

export default SettingsPage;
