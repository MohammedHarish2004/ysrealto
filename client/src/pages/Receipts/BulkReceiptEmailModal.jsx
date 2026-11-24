import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Mail,
  Send,
  FileText,
  AlertCircle,
  Paperclip,
  CheckCircle2,
  Building2,
  AlertTriangle,
  ExternalLink,
  Palette,
  Bold,
  Italic,
  Underline,
} from 'lucide-react';
import { receiptService, settingsService } from '../../services/api';
import { Button } from '../../components/Button';
import { formatINR } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { parseColorTagsToHtml, insertTagInTextarea } from '../../utils/emailFormatter';

export const BulkReceiptEmailModal = ({
  isOpen,
  onClose,
  selectedReceipts = [],
  receipts = [],
  customerName = '',
  onSuccess,
}) => {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const [fromAddress, setFromAddress] = useState('');
  const [toEmail, setToEmail] = useState('');
  const [ccEmail, setCcEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [customColor, setCustomColor] = useState('#dc2626');
  const emailTextareaRef = useRef(null);

  const handleApplyColor = (openTag, closeTag, placeholder = 'Text') => {
    insertTagInTextarea(
      emailTextareaRef.current,
      body,
      setBody,
      openTag,
      closeTag,
      placeholder
    );
  };

  const toast = useToast();

  const receiptItems = receipts && receipts.length > 0 ? receipts : selectedReceipts;

  useEffect(() => {
    if (!isOpen || receiptItems.length === 0) return;

    setError(null);
    setPreviewMode(false);
    const first = receiptItems[0];
    setToEmail(first.customer_email || '');
    setCcEmail('');

    // Determine month name from first receipt description or payment date
    let monthName = '';
    if (first.description) {
      const match = first.description.match(/(?:Month of\s+)([A-Za-z]+\s+\d{4})/i);
      if (match) {
        monthName = match[1];
      }
    }
    if (!monthName && first.payment_date) {
      const [y, m] = first.payment_date.split('-');
      const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
      monthName = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    }

    const receiptNums = receiptItems.map((r) => r.receipt_number).join(', ');

    // Load configured template from settings
    settingsService
      .get()
      .then((res) => {
        if (res?.success && res.data) {
          const sender = res.data.smtp_from || res.data.smtp_user || '';
          if (sender) setFromAddress(sender);

          const sub = (res.data.receipt_email_subject_template || `Payment Receipts ({receipt_number}) from Y's Rialto`)
            .replace(/{month}/g, monthName || 'November 2026')
            .replace(/{receipt_number}/g, receiptNums)
            .replace(/{customer_name}/g, first.customer_name || customerName || '');
          setSubject(sub);

          const b = (res.data.receipt_email_body_template || '')
            .replace(/{month}/g, monthName || 'November 2026')
            .replace(/{receipt_number}/g, receiptNums)
            .replace(/{customer_name}/g, first.customer_name || customerName || '');
          if (b) {
            setBody(b);
          } else {
            setBody(
`Dear Sir/Madam,
Greetings of the day.
Please find attached the official Payment Receipts [${receiptNums}] for the Month of ${monthName || 'October 2026'}.

Thank you for your prompt payment.

Regards,
Mohammed Yaser Panakkat`
            );
          }
        }
      })
      .catch(() => {
        setSubject(`Payment Receipts (${receiptItems.length}) from Y's Rialto`);
        setBody(
`Dear Sir/Madam,
Greetings of the day.
Please find attached the payment receipts for the Month of ${monthName || 'October 2026'}.

Regards,
Mohammed Yaser Panakkat`
        );
      });
  }, [isOpen, receiptItems, customerName]);

  if (!isOpen || receiptItems.length === 0) return null;

  // Check tenant isolation
  const tenantIds = new Set(receiptItems.map((r) => r.customer_id));
  const isMultiTenant = tenantIds.size > 1;

  const handleSend = async (e) => {
    e.preventDefault();
    if (isMultiTenant) {
      setError('Cannot send to multiple tenants at once. Please select receipts from a single tenant.');
      return;
    }
    if (!toEmail || !toEmail.trim()) {
      setError('Please provide a valid recipient email address.');
      return;
    }
    if (!subject || !subject.trim()) {
      setError('Email subject cannot be empty.');
      return;
    }
    if (!body || !body.trim()) {
      setError('Email message body cannot be empty.');
      return;
    }

    try {
      setSending(true);
      setError(null);
      const res = await receiptService.bulkSendEmail({
        receipt_ids: receiptItems.map((r) => r.id),
        recipient_email: toEmail.trim(),
        cc: ccEmail.trim() || undefined,
        custom_subject: subject.trim(),
        custom_body: body.trim(),
      });

      if (res && res.success) {
        toast.success(res.message || `Successfully sent ${receiptItems.length} receipt(s) to ${toEmail.trim()}!`);
        if (onSuccess) onSuccess();
        onClose();
      } else {
        throw new Error(res?.message || 'Failed to dispatch bulk receipt email');
      }
    } catch (err) {
      console.error('Bulk receipt email error:', err);
      setError(err.message || 'Failed to send bulk receipt email');
      toast.error(err.message || 'Failed to send email');
    } finally {
      setSending(false);
    }
  };

  const totalSettled = receiptItems.reduce((sum, r) => sum + (r.total_settlement_paise || r.amount_received_paise || 0), 0);

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-sm">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-lg font-bold text-slate-800">Send Consolidated Receipts Email</h3>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-mono">
                  {receiptItems.length} Selected
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Dispatch all selected PDF receipts in one consolidated email to tenant
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-2 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-sm flex-1">
          {isMultiTenant ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-start space-x-3 text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-semibold">Multiple Tenants Selected</p>
                <p className="text-xs mt-1 text-amber-700">
                  You have selected receipts belonging to different tenants. Consolidated email dispatch is only allowed for a single tenant at a time to prevent data leaks.
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3.5 bg-blue-50/80 border border-blue-200/80 rounded-xl flex items-center justify-between text-blue-900">
              <div>
                <div className="font-bold text-xs">
                  {receiptItems.length} Receipt(s) for {receiptItems[0]?.customer_name || customerName}
                </div>
                <div className="text-[11px] text-blue-700">
                  Receipts: {receiptItems.map((r) => r.receipt_number).join(', ')}
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-blue-600 uppercase font-semibold">Total Settled</span>
                <div className="font-bold text-sm text-blue-950">{formatINR(totalSettled)}</div>
              </div>
            </div>
          )}

          <form id="bulk-receipt-email-form" onSubmit={handleSend} className="space-y-4">
            {error && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-start space-x-3 text-sm">
                <AlertCircle className="w-5 h-5 shrink-0 text-red-500 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold">Unable to Send Email</p>
                  <p className="text-xs mt-1 text-red-600 leading-relaxed whitespace-pre-wrap">{error}</p>
                </div>
              </div>
            )}

            {/* From, To & CC Addresses */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                  From (Sender)
                </label>
                <div className="flex items-center px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-mono text-xs truncate">
                  <Mail className="w-3.5 h-3.5 text-slate-400 mr-1.5 shrink-0" />
                  <span className="truncate">{fromAddress || 'rental@ysrialto.com'}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                  To (Tenant Email) <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={toEmail}
                  onChange={(e) => setToEmail(e.target.value)}
                  required
                  disabled={isMultiTenant}
                  placeholder="e.g. tenant@domain.com"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs disabled:bg-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                  CC Email (Optional)
                </label>
                <input
                  type="email"
                  value={ccEmail}
                  onChange={(e) => setCcEmail(e.target.value)}
                  disabled={isMultiTenant}
                  placeholder="e.g. accounts@domain.com"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs disabled:bg-slate-100 font-mono"
                />
              </div>
            </div>

            {/* Subject */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                Subject Line <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
                disabled={isMultiTenant}
                placeholder="Subject"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs disabled:bg-slate-100"
              />
            </div>

            {/* Attached Receipts Box */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                <span className="flex items-center">
                  <Paperclip className="w-3.5 h-3.5 mr-1 text-slate-500" />
                  {receiptItems.length} PDF Receipt(s) will be attached:
                </span>
                <span className="text-[11px] text-slate-500 font-normal">All will be attached in 1 email</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                {receiptItems.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-slate-200/80 text-xs hover:border-slate-300 transition-colors shadow-2xs"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0 mr-2">
                      <div className="w-7 h-7 rounded-lg bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate font-mono text-[11px]">
                          Receipt_{r.receipt_number}.pdf
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {r.owner_name} • Settled: {formatINR(r.total_settlement_paise || r.amount_received_paise)}
                        </p>
                      </div>
                    </div>
                    <a
                      href={receiptService.getPDFUrl(r.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2 py-1 bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-900 text-[10px] font-medium rounded transition-colors flex items-center space-x-1 shrink-0"
                    >
                      <span>View PDF</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>

            {/* Email Body */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Email Message Body <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewMode(false)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${!previewMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    ✏️ Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode(true)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${previewMode ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    👁️ Email Preview
                  </button>
                </div>
              </div>

              {!previewMode ? (
                <div>
                  {/* Quick Formatting Toolbar */}
                  <div className="flex flex-wrap items-center gap-1.5 p-2 bg-slate-100/90 border border-slate-200 border-b-0 rounded-t-xl">
                    <span className="text-[11px] font-semibold text-slate-600 mr-1 flex items-center gap-1">
                      <Palette className="w-3.5 h-3.5 text-slate-500" /> Color:
                    </span>
                    <button
                      type="button"
                      onClick={() => handleApplyColor('[red]', '[/red]', 'Important Notice')}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-red-700 bg-red-100 hover:bg-red-200 border border-red-300 rounded shadow-2xs"
                    >
                      <span className="w-2 h-2 rounded-full bg-red-600 inline-block"></span> Red
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyColor('[blue]', '[/blue]', 'Information')}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-blue-700 bg-blue-100 hover:bg-blue-200 border border-blue-300 rounded shadow-2xs"
                    >
                      <span className="w-2 h-2 rounded-full bg-blue-600 inline-block"></span> Blue
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyColor('[green]', '[/green]', 'Payment Confirmed')}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-emerald-700 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded shadow-2xs"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block"></span> Green
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyColor('[orange]', '[/orange]', 'Notice')}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded shadow-2xs"
                    >
                      <span className="w-2 h-2 rounded-full bg-amber-500 inline-block"></span> Orange
                    </button>

                    {/* Custom color picker */}
                    <div className="inline-flex items-center gap-1 pl-1 ml-1 border-l border-slate-300">
                      <input
                        type="color"
                        value={customColor}
                        onChange={(e) => setCustomColor(e.target.value)}
                        className="w-4 h-4 rounded cursor-pointer border border-slate-300 p-0"
                        title="Pick custom color"
                      />
                      <button
                        type="button"
                        onClick={() => handleApplyColor(`[color=${customColor}]`, '[/color]', 'Custom Colored Text')}
                        className="px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded shadow-2xs"
                      >
                        Custom
                      </button>
                    </div>

                    {/* Bold / Italic / Underline */}
                    <div className="inline-flex items-center gap-1 pl-1 ml-1 border-l border-slate-300">
                      <button
                        type="button"
                        onClick={() => handleApplyColor('[b]', '[/b]', 'Bold text')}
                        className="p-1 text-slate-700 hover:bg-white rounded border border-transparent hover:border-slate-300"
                        title="Bold"
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyColor('[i]', '[/i]', 'Italic text')}
                        className="p-1 text-slate-700 hover:bg-white rounded border border-transparent hover:border-slate-300"
                        title="Italic"
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyColor('[u]', '[/u]', 'Underlined text')}
                        className="p-1 text-slate-700 hover:bg-white rounded border border-transparent hover:border-slate-300"
                        title="Underline"
                      >
                        <Underline className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    ref={emailTextareaRef}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    required
                    disabled={isMultiTenant}
                    rows={8}
                    className="w-full p-3.5 border border-slate-200 rounded-b-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-sans leading-relaxed disabled:bg-slate-100"
                  />
                </div>
              ) : (
                /* Email Preview View */
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-inner">
                  <div className="bg-slate-50 border-b border-slate-200 px-4 py-2 flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-slate-700 truncate mr-2">Subject: {subject}</span>
                    <span className="text-[11px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-medium shrink-0">
                      Formatted Inbox Preview
                    </span>
                  </div>
                  <div
                    className="p-4 text-xs leading-relaxed max-h-[240px] overflow-y-auto"
                    dangerouslySetInnerHTML={{
                      __html: parseColorTagsToHtml(body || ''),
                    }}
                  />
                </div>
              )}
            </div>
          </form>
        </div>

        {/* Pinned Footer */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
          <div className="flex items-center text-xs text-slate-500">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 mr-1.5" />
            <span>Ready to dispatch via Microsoft Office 365 SMTP</span>
          </div>
          <div className="flex items-center space-x-3">
            <Button variant="outline" size="sm" onClick={onClose} disabled={sending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={Send}
              isLoading={sending}
              disabled={isMultiTenant}
              onClick={handleSend}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              Send Consolidated Receipts ({receiptItems.length})
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BulkReceiptEmailModal;
