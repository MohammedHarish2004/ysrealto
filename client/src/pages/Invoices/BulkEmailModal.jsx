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
  Calendar,
  Palette,
  Bold,
  Italic,
  Underline,
} from 'lucide-react';
import { invoiceService } from '../../services/api';
import { Button } from '../../components/Button';
import { useToast } from '../../context/ToastContext';
import { parseColorTagsToHtml, insertTagInTextarea } from '../../utils/emailFormatter';

export const BulkEmailModal = ({ isOpen, invoiceIds = [], onClose, onSuccess }) => {
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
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
  const [error, setError] = useState(null);

  const [fromAddress, setFromAddress] = useState('');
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
        setFromAddress(d.from || '');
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
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      Email Message Body <span className="text-red-500">*</span>
                    </label>
                  </div>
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
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${previewMode ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                    >
                      👁️ Email Preview
                    </button>
                  </div>
                </div>

                {!previewMode ? (
                  <div>
                    {/* Quick Formatting Toolbar */}
                    <div className="flex flex-wrap items-center gap-1.5 p-2 bg-slate-100/90 border border-slate-200 border-b-0 rounded-t-lg">
                      <span className="text-[11px] font-semibold text-slate-600 mr-1 flex items-center gap-1">
                        <Palette className="w-3.5 h-3.5 text-slate-500" /> Color:
                      </span>
                      <button
                        type="button"
                        onClick={() => handleApplyColor('[red]', '[/red]', 'Important Text')}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-red-700 bg-red-100 hover:bg-red-200 border border-red-300 rounded shadow-2xs"
                      >
                        <span className="w-2 h-2 rounded-full bg-red-600 inline-block"></span> Red
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyColor('[blue]', '[/blue]', 'Info Text')}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-blue-700 bg-blue-100 hover:bg-blue-200 border border-blue-300 rounded shadow-2xs"
                      >
                        <span className="w-2 h-2 rounded-full bg-blue-600 inline-block"></span> Blue
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyColor('[green]', '[/green]', 'Paid / Received')}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-emerald-700 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded shadow-2xs"
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block"></span> Green
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyColor('[orange]', '[/orange]', 'Due Notice')}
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

                      {/* Bold / Underline */}
                      <div className="inline-flex items-center gap-1 pl-1 ml-1 border-l border-slate-300">
                        <button
                          type="button"
                          title="Bold"
                          onClick={() => handleApplyColor('[b]', '[/b]', 'Bold text')}
                          className="p-1 text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded shadow-2xs"
                        >
                          <Bold className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Underline"
                          onClick={() => handleApplyColor('[u]', '[/u]', 'Underlined text')}
                          className="p-1 text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded shadow-2xs"
                        >
                          <Underline className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <textarea
                      ref={emailTextareaRef}
                      rows={8}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      required
                      className="w-full p-3 text-xs border border-slate-200 rounded-b-lg focus:outline-none focus:ring-1 focus:ring-blue-600 leading-relaxed font-sans text-slate-800"
                    />
                  </div>
                ) : (
                  <div
                    className="w-full min-h-[160px] max-h-[250px] overflow-y-auto p-3.5 border border-slate-200 rounded-lg bg-white text-xs leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: parseColorTagsToHtml(body) }}
                  />
                )}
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

