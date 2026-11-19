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
  AlertTriangle,
} from 'lucide-react';
import { receiptService, settingsService } from '../../services/api';
import { Button } from '../../components/Button';
import { formatINR } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

export const BulkReceiptEmailModal = ({ isOpen, onClose, selectedReceipts = [], onSuccess }) => {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const [fromAddress, setFromAddress] = useState('');
  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const toast = useToast();

  useEffect(() => {
    if (!isOpen || selectedReceipts.length === 0) return;

    setError(null);
    const first = selectedReceipts[0];
    setToEmail(first.customer_email || '');
    setSubject(`Payment Receipts (${selectedReceipts.length}) from Y's Rialto`);

    // Load actual configured sender email from settings
    settingsService.get().then((res) => {
      if (res?.success && res.data) {
        const sender = res.data.smtp_from || res.data.smtp_user || '';
        if (sender) setFromAddress(sender);
      }
    }).catch(() => {});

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

    setBody(
`Dear Sir/Madam,
Greetings of the day.
Please find attached the payment receipts for the Month of ${monthName || 'October 2026'}.

Regards,
Mohammed Yaser Panakkat`
    );
  }, [isOpen, selectedReceipts]);

  if (!isOpen || selectedReceipts.length === 0) return null;

  // Check tenant isolation
  const tenantIds = new Set(selectedReceipts.map((r) => r.customer_id));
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
        receipt_ids: selectedReceipts.map((r) => r.id),
        recipient_email: toEmail.trim(),
        custom_subject: subject.trim(),
        custom_body: body.trim(),
      });

      if (res && res.success) {
        toast.success(res.message || `Successfully sent ${selectedReceipts.length} receipt(s)!`);
        if (onSuccess) onSuccess();
        onClose();
      } else {
        throw new Error(res?.message || 'Failed to email receipts');
      }
    } catch (err) {
      console.error('Send bulk receipts error:', err);
      setError(err.message || 'Error sending consolidated receipts');
      toast.error(err.message || 'Error sending consolidated receipts');
    } finally {
      setSending(false);
    }
  };

  const totalSettled = selectedReceipts.reduce((sum, r) => sum + (r.total_settlement_paise || 0), 0);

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
                  {selectedReceipts.length} Selected
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Preview and send multiple payment receipts to tenant in one single email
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

            {isMultiTenant ? (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start space-x-3 text-red-800">
                <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-xs">Multiple Tenants Selected</p>
                  <p className="mt-0.5 text-xs text-red-600">
                    You have selected receipts belonging to different tenants. Please select receipts belonging to the same tenant to send consolidated attachments safely.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-3.5 bg-blue-50/80 border border-blue-200/80 rounded-xl flex items-center justify-between text-blue-900">
                <div>
                  <div className="font-bold text-xs">{selectedReceipts.length} Receipt(s) for {selectedReceipts[0]?.customer_name}</div>
                  <div className="text-[11px] text-blue-700">Receipts: {selectedReceipts.map((r) => r.receipt_number).join(', ')}</div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-blue-600 uppercase font-semibold">Total Settled</span>
                  <div className="font-bold text-sm text-blue-950">{formatINR(totalSettled)}</div>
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
                  <span>{fromAddress}</span>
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
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs disabled:bg-slate-100"
                />
                {selectedReceipts[0]?.customer_name && (
                  <p className="text-[11px] text-slate-400 mt-1 flex items-center">
                    <Building2 className="w-3 h-3 mr-1" />
                    Tenant: {selectedReceipts[0].customer_name}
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
                  {selectedReceipts.length} PDF Receipts will be attached:
                </span>
                <span className="text-[11px] text-slate-500 font-normal">All single tenant PDFs combined</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                {selectedReceipts.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center space-x-2.5 p-2 bg-white rounded-lg border border-slate-200/80 text-xs"
                  >
                    <div className="w-6 h-6 rounded bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                      <FileText className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-800 truncate font-mono text-[11px]">
                        Receipt_{r.receipt_number}.pdf
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {r.owner_name} • Settled: {formatINR(r.total_settlement_paise)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Email Body */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                Email Message Body <span className="text-red-500">*</span>
              </label>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                disabled={isMultiTenant}
                rows={8}
                className="w-full p-3.5 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-sans leading-relaxed disabled:bg-slate-100"
              />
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
              Send Consolidated Receipts ({selectedReceipts.length})
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BulkReceiptEmailModal;
