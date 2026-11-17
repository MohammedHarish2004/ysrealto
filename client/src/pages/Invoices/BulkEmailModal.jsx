import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  Send,
  FileText,
  AlertCircle,
  Paperclip,
  CheckCircle2,
  Building2,
  Calendar,
} from 'lucide-react';
import { invoiceService } from '../../services/api';
import { Button } from '../../components/Button';
import { useToast } from '../../context/ToastContext';

export const BulkEmailModal = ({ isOpen, invoiceIds = [], onClose, onSuccess }) => {
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const [fromAddress, setFromAddress] = useState('rental@ysrialto.com');
  const [toEmail, setToEmail] = useState('');
  const [ccEmail, setCcEmail] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [invoices, setInvoices] = useState([]);

  const toast = useToast();

  useEffect(() => {
    if (isOpen && Array.isArray(invoiceIds) && invoiceIds.length > 0) {
      loadBulkEmailPreview();
    } else {
      resetState();
    }
  }, [isOpen, invoiceIds]);

  const resetState = () => {
    setError(null);
    setLoading(true);
    setToEmail('');
    setCcEmail('');
    setCustomerName('');
    setSubject('');
    setBody('');
    setAttachments([]);
    setInvoices([]);
  };

  const loadBulkEmailPreview = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await invoiceService.getBulkEmailPreview(invoiceIds);
      if (res && res.success && res.data) {
        const d = res.data;
        setFromAddress(d.from || 'rental@ysrialto.com');
        setToEmail(d.to || '');
        setCustomerName(d.customer_name || '');
        setSubject(d.subject || '');
        setBody(d.body || '');
        setAttachments(d.attachments || []);
        setInvoices(d.invoices || []);
      }
    } catch (err) {
      console.error('Error loading bulk email preview:', err);
      setError(err.message || 'Failed to prepare bulk email preview');
      toast.error('Failed to load bulk email preview');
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
      const res = await invoiceService.bulkSendEmail({
        invoice_ids: invoiceIds,
        to: toEmail.trim(),
        cc: ccEmail.trim() || undefined,
        subject: subject.trim(),
        body: body.trim(),
      });

      if (res && res.success) {
        toast.success(`Successfully sent ${invoiceIds.length} invoices to ${toEmail.trim()} in 1 email!`);
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        throw new Error(res?.message || 'Failed to send bulk email');
      }
    } catch (err) {
      console.error('Error sending bulk email:', err);
      setError(err.message || 'Error occurred while dispatching email');
      toast.error(err.message || 'Failed to send bulk email');
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-100 flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Pinned Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600/30 flex items-center justify-center text-blue-400">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base leading-tight">
                Send Invoices as Email ({invoiceIds.length} Attached)
              </h3>
              <p className="text-xs text-slate-300">
                Dispatch {invoiceIds.length} invoice PDF{invoiceIds.length > 1 ? 's' : ''} in a single consolidated email to tenant
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="text-slate-400 hover:text-white transition p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        {loading ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500 font-medium">Preparing email preview and attachments...</p>
          </div>
        ) : (
          <form onSubmit={handleSend} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="overflow-y-auto p-6 space-y-4 text-xs flex-1 min-h-0">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              {/* Recipient & CC Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-blue-600" />
                    Recipient Email Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    required
                    placeholder="e.g. tenant@domain.com"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono text-slate-800"
                  />
                  {customerName && (
                    <span className="text-[10px] text-slate-400 mt-0.5 block truncate">
                      Tenant: {customerName}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    CC Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={ccEmail}
                    onChange={(e) => setCcEmail(e.target.value)}
                    placeholder="e.g. accounts@domain.com"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono text-slate-800"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    From: <span className="font-mono">{fromAddress}</span>
                  </span>
                </div>
              </div>

              {/* Subject */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Email Subject Line <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium text-slate-800"
                />
              </div>

              {/* Email Body */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Email Message Body
                </label>
                <textarea
                  rows={8}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  required
                  className="w-full p-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 leading-relaxed font-sans text-slate-800"
                />
              </div>

              {/* Attachments Section */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                    Attached Invoices ({attachments.length})
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">
                    All will be attached in 1 email
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {attachments.map((att) => (
                    <div
                      key={att.invoice_id}
                      className="flex items-center gap-2 p-2 bg-white rounded-lg border border-slate-200 shadow-2xs"
                    >
                      <div className="w-6 h-6 rounded bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 font-mono text-[11px]">
                            {att.invoice_number}
                          </span>
                          <span className="text-[10px] text-slate-500 truncate">
                            ({att.owner_name})
                          </span>
                        </div>
                        <span className="text-[9px] text-slate-400 font-mono block truncate">
                          {att.filename}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Pinned Footer */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0">
              <span className="text-[11px] text-slate-500 font-medium">
                Sending to: <strong className="font-mono text-slate-800">{toEmail || '—'}</strong>
              </span>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                  disabled={sending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  icon={Send}
                  isLoading={sending}
                >
                  Send Email ({attachments.length} Attachments)
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

