import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  Send,
  FileText,
  AlertCircle,
  ExternalLink,
  Paperclip,
  CheckCircle2,
  Building2,
  Calendar,
} from 'lucide-react';
import { invoiceService } from '../../services/api';
import { Button } from '../../components/Button';
import { useToast } from '../../context/ToastContext';

export const SendEmailModal = ({ isOpen, invoiceId, onClose, onSuccess }) => {
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const [fromAddress, setFromAddress] = useState('rental@ysrialto.com');
  const [toEmail, setToEmail] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachmentFilename, setAttachmentFilename] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');

  const toast = useToast();

  useEffect(() => {
    if (isOpen && invoiceId) {
      loadEmailPreview();
    } else {
      resetState();
    }
  }, [isOpen, invoiceId]);

  const resetState = () => {
    setError(null);
    setLoading(true);
    setToEmail('');
    setSubject('');
    setBody('');
    setAttachmentFilename('');
    setInvoiceNumber('');
  };

  const loadEmailPreview = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await invoiceService.getEmailPreview(invoiceId);
      if (res && res.success && res.data) {
        const d = res.data;
        setFromAddress(d.from || 'rental@ysrialto.com');
        setToEmail(d.to || '');
        setCustomerName(d.customer_name || '');
        setSubject(d.subject || '');
        setBody(d.body || '');
        setAttachmentFilename(d.attachment_filename || '');
        setInvoiceNumber(d.invoice_number || '');
      }
    } catch (err) {
      console.error('Error loading email preview:', err);
      setError(err.message || 'Failed to prepare email preview');
      toast.error('Failed to load email preview');
    } finally {
      setLoading(false);
    }
  };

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
      const res = await invoiceService.sendEmail(invoiceId, {
        to: toEmail.trim(),
        subject: subject.trim(),
        body: body.trim(),
      });

      if (res && res.success) {
        toast.success(`Invoice email sent successfully to ${toEmail.trim()}!`);
        if (onSuccess) onSuccess();
        onClose();
      } else {
        throw new Error(res?.message || 'Failed to send invoice email');
      }
    } catch (err) {
      console.error('Send email error:', err);
      setError(err.message || 'Failed to send invoice email');
      toast.error(err.message || 'Failed to send email');
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-sm">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-lg font-bold text-slate-800">Send Invoice via Email</h3>
                {invoiceNumber && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-mono">
                    {invoiceNumber}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Preview and confirm email before dispatching to tenant
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-2 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-sm flex-1">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-3">
              <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-slate-500">Preparing email preview and attachment...</p>
            </div>
          ) : (
            <form id="send-email-form" onSubmit={handleSend} className="space-y-4">
              {error && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-start space-x-3 text-sm">
                  <AlertCircle className="w-5 h-5 shrink-0 text-red-500 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold">Unable to Send Email</p>
                    <p className="text-xs mt-1 text-red-600 leading-relaxed whitespace-pre-wrap">{error}</p>
                  </div>
                </div>
              )}

              {/* From Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                    From (Sender)
                  </label>
                  <div className="flex items-center px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-mono text-xs">
                    <Mail className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                    <span>{fromAddress}</span>
                  </div>
                </div>

                {/* To Address */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                    To (Customer Email) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    required
                    placeholder="e.g. accounts@astonacademy.com"
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                  {customerName && (
                    <p className="text-[11px] text-slate-400 mt-1 flex items-center">
                      <Building2 className="w-3 h-3 mr-1" />
                      Recipient: {customerName}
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
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                />
              </div>

              {/* Attached PDF Box */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                  Attached Invoice File
                </label>
                <div className="flex items-center justify-between p-3 bg-blue-50/60 border border-blue-200/80 rounded-xl">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800 font-mono">
                        {attachmentFilename || `${invoiceNumber}.pdf`}
                      </p>
                      <p className="text-[11px] text-slate-500">Official Digitally Signed Invoice Copy</p>
                    </div>
                  </div>
                  <a
                    href={`/api/invoices/${invoiceId}/pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors shadow-xs"
                  >
                    <span>View PDF</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Email Body */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Message Body (Preview & Edit) <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">Y's Rialto NRI Rental Template</span>
                </div>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  required
                  rows={14}
                  className="w-full p-3.5 border border-slate-200 rounded-xl text-slate-800 text-xs font-sans focus:outline-none focus:ring-2 focus:ring-blue-500 leading-relaxed"
                />
              </div>
            </form>
          )}
        </div>

        {/* Pinned Footer */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
          <Button type="button" variant="ghost" onClick={onClose} disabled={sending}>
            Cancel
          </Button>

          <Button
            type="submit"
            form="send-email-form"
            variant="primary"
            disabled={loading || sending || !toEmail}
            className="bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20"
          >
            {sending ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                Sending Email...
              </>
            ) : (
              <>
                <Send className="w-4 h-4 mr-2" />
                Send Invoice Email
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};
