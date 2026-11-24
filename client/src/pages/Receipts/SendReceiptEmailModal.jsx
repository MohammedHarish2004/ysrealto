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

export const SendReceiptEmailModal = ({ isOpen, receipt, onClose, onSuccess }) => {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const [fromAddress, setFromAddress] = useState('');
  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachmentFilename, setAttachmentFilename] = useState('');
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

  useEffect(() => {
    if (isOpen && receipt) {
      setError(null);
      setPreviewMode(false);
      setToEmail(receipt.customer_email || '');

      // Load email preview from backend (evaluates settings template)
      receiptService
        .getEmailPreview(receipt.id)
        .then((res) => {
          if (res?.success && res.data) {
            const d = res.data;
            if (d.from) setFromAddress(d.from);
            if (d.to) setToEmail(d.to);
            if (d.subject) setSubject(d.subject);
            if (d.body) setBody(d.body);
            if (d.attachment_filename) setAttachmentFilename(d.attachment_filename);
          }
        })
        .catch(() => {
          // Fallback if network or error
          settingsService
            .get()
            .then((res) => {
              if (res?.success && res.data) {
                const sender = res.data.smtp_from || res.data.smtp_user || '';
                if (sender) setFromAddress(sender);

                let monthName = '';
                if (receipt.description) {
                  const match = receipt.description.match(/(?:Month of\s+)([A-Za-z]+\s+\d{4})/i);
                  if (match) monthName = match[1];
                }
                if (!monthName && receipt.payment_date) {
                  const [y, m] = receipt.payment_date.split('-');
                  const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
                  monthName = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
                }

                const sub = (res.data.receipt_email_subject_template || "Payment Receipt for {month} from Y's Rialto")
                  .replace(/{month}/g, monthName || 'November 2026')
                  .replace(/{receipt_number}/g, receipt.receipt_number || '')
                  .replace(/{customer_name}/g, receipt.customer_name || '');
                setSubject(sub);

                const b = (res.data.receipt_email_body_template || '')
                  .replace(/{month}/g, monthName || 'November 2026')
                  .replace(/{receipt_number}/g, receipt.receipt_number || '')
                  .replace(/{customer_name}/g, receipt.customer_name || '');
                if (b) setBody(b);
              }
            })
            .catch(() => {});
        });
    }
  }, [isOpen, receipt]);

  if (!isOpen || !receipt) return null;

  const handleSend = async (e) => {
    e.preventDefault();
    if (!toEmail || !toEmail.trim()) {
      setError('Please provide a valid recipient email address.');
      return;
    }
    if (!subject || !subject.trim()) {
      setError('Email subject cannot be empty.');
      return;
    }
    if (!body || !body.trim()) {
      setError('Email body cannot be empty.');
      return;
    }

    try {
      setSending(true);
      setError(null);
      const res = await receiptService.sendEmail(receipt.id, {
        recipient_email: toEmail.trim(),
        custom_subject: subject.trim(),
        custom_body: body.trim(),
      });

      if (res && res.success) {
        toast.success(`Payment receipt emailed successfully to ${toEmail.trim()}!`);
        if (onSuccess) onSuccess();
        onClose();
      } else {
        throw new Error(res?.message || 'Failed to send receipt email');
      }
    } catch (err) {
      console.error('Send receipt email error:', err);
      setError(err.message || 'Failed to send receipt email');
      toast.error(err.message || 'Failed to send email');
    } finally {
      setSending(false);
    }
  };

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
                <h3 className="text-lg font-bold text-slate-800">Send Payment Receipt via Email</h3>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-mono">
                  {receipt.receipt_number}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Preview and edit message before dispatching PDF receipt to tenant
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
          <form id="send-receipt-email-form" onSubmit={handleSend} className="space-y-4">
            {error && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-start space-x-3 text-sm">
                <AlertCircle className="w-5 h-5 shrink-0 text-red-500 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold">Unable to Send Email</p>
                  <p className="text-xs mt-1 text-red-600 leading-relaxed whitespace-pre-wrap">{error}</p>
                </div>
              </div>
            )}

            {/* From & To Addresses */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                  From (Sender)
                </label>
                <div className="flex items-center px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-mono text-xs">
                  <Mail className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <span>{fromAddress || 'rental@ysrialto.com'}</span>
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
                  placeholder="e.g. tenant@domain.com"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs"
                />
                {receipt.customer_name && (
                  <p className="text-[11px] text-slate-400 mt-1 flex items-center">
                    <Building2 className="w-3 h-3 mr-1" />
                    Tenant: {receipt.customer_name}
                  </p>
                )}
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
                placeholder="Subject"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs"
              />
            </div>

            {/* Attached PDF Box */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate font-mono">
                    {attachmentFilename || `Receipt_${receipt.receipt_number}.pdf`}
                  </p>
                  <p className="text-[11px] text-slate-500 flex items-center">
                    <Paperclip className="w-3 h-3 mr-1" />
                    Official Payment Receipt PDF • Settled: {formatINR(receipt.total_settlement_paise)}
                  </p>
                </div>
              </div>
              <a
                href={receiptService.getPDFUrl(receipt.id)}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 bg-white border border-slate-200 hover:border-slate-300 text-slate-600 text-xs font-medium rounded-lg transition-colors flex items-center space-x-1 shrink-0 ml-3"
              >
                <span>Preview PDF</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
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
                    rows={9}
                    className="w-full p-3.5 border border-slate-200 rounded-b-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-sans leading-relaxed"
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
                    className="p-4 text-xs leading-relaxed max-h-[260px] overflow-y-auto"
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
            <span>Ready to dispatch via SMTP</span>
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
              onClick={handleSend}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              Send Receipt Email
            </Button>
          </div>
        </div>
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
              onClick={handleSend}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              Send Receipt Email
            </Button>
          </div>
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
              onClick={handleSend}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              Send Receipt Email
            </Button>
          </div>
        </div>
      </div>
  );
};

export default SendReceiptEmailModal;
