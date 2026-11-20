import React, { useState, useEffect } from 'react';
import {
  X,
  FileText,
  Download,
  RefreshCw,
  Printer,
  ShieldCheck,
  Check,
  Building2,
  Users,
  Calendar,
  Mail,
  Pencil,
} from 'lucide-react';
import { invoiceService } from '../../services/api';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { formatINR, formatDate, numberToWordsINR, getInvoiceZohoStatus } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { SendEmailModal } from './SendEmailModal';
import EditInvoiceModal from './EditInvoiceModal';

export const InvoiceDetailModal = ({ isOpen, invoiceId, onClose, onRefresh }) => {
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const toast = useToast();

  useEffect(() => {
    if (isOpen && invoiceId) {
      fetchInvoiceDetails();
    }
  }, [isOpen, invoiceId]);

  const fetchInvoiceDetails = async () => {
    try {
      setLoading(true);
      const res = await invoiceService.getById(invoiceId);
      if (res && res.success) {
        setInvoice(res.data);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load invoice details');
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = async (applySign = false) => {
    if (applySign && isSigned) {
      toast.info('This invoice is already signed');
      return;
    }
    try {
      setRegenerating(true);
      const res = await invoiceService.regeneratePDF(invoiceId, { apply_signature: applySign });
      if (res && res.success) {
        toast.success(res.message || 'Invoice PDF regenerated successfully');
        fetchInvoiceDetails();
        onRefresh?.();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to regenerate PDF');
    } finally {
      setRegenerating(false);
    }
  };

  const handleDownload = () => {
    const pdfUrl = invoiceService.getPDFUrl(invoiceId);
    window.open(pdfUrl, '_blank');
  };

  if (!isOpen) return null;

  const owner = invoice?.owner_snapshot || {};
  const customer = invoice?.customer_snapshot || {};
  const items = invoice?.items || [];
  const isSigned = invoice?.signature_status === 'signed';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full border border-slate-100 flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Header Bar */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600/30 flex items-center justify-center text-blue-400 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-white text-lg leading-tight font-mono">
                  {invoice?.invoice_number || 'Invoice Details'}
                </h3>
                {invoice && (
                  <div className="inline-flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${
                        invoice.generation_type === 'manual'
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                          : 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                      }`}
                    >
                      {invoice.generation_type === 'manual' ? 'Manual' : 'Monthly'}
                    </span>
                    {(() => {
                      const zoho = getInvoiceZohoStatus(invoice);
                      return (
                        <Badge
                          variant={zoho.variant}
                          size="sm"
                          dot
                          className="whitespace-nowrap"
                        >
                          {zoho.label}
                        </Badge>
                      );
                    })()}
                    {invoice.email_status === 'sent' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 whitespace-nowrap">
                        <Mail className="w-3 h-3" />
                        Sent
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-500/20 text-slate-300 border border-slate-400/40 whitespace-nowrap">
                        <Mail className="w-3 h-3" />
                        Not Sent
                      </span>
                    )}
                    <Badge
                      variant={isSigned ? 'success' : 'default'}
                      size="sm"
                      className="whitespace-nowrap"
                    >
                      {isSigned ? 'Digitally Signed' : 'Unsigned'}
                    </Badge>
                  </div>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5 truncate">
                Billing Month: {invoice?.billing_month || '—'} • Co-Owner Suffix: [{owner.invoice_suffix || '—'}] • Tenant: {customer.company_name || '—'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            type="button"
            className="text-slate-400 hover:text-white transition p-1.5 rounded-lg hover:bg-slate-800 shrink-0 ml-3"
            title="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Invoice View Content */}
        <div className="p-6 space-y-6 overflow-y-auto text-xs flex-1 min-h-0">
          {loading || !invoice ? (
            <div className="py-12 text-center text-slate-500">Loading invoice details...</div>
          ) : (
            <div className="border border-slate-200 rounded-xl p-6 bg-white shadow-2xs space-y-6">
              {/* Top Row: Owner Info (Right) */}
              <div className="flex justify-between items-start gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-black text-slate-900 tracking-tight">Y's Rialto</h2>
                  <p className="text-[11px] text-slate-500">Rental Property Managing System</p>
                </div>

                <div className="text-right space-y-0.5">
                  <h4 className="font-bold text-slate-900 text-xs">{owner.name}</h4>
                  {owner.pan && <p className="text-slate-600 font-mono text-[11px]">PAN: {owner.pan}</p>}
                  {owner.address && <p className="text-slate-500 max-w-xs">{owner.address}</p>}
                  {owner.mobile && <p className="text-slate-500">{owner.mobile}</p>}
                  {owner.email && <p className="text-slate-500">{owner.email}</p>}
                </div>
              </div>

              {/* Invoice Metadata Box */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-lg border border-slate-200/80">
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Invoice Number:</span>
                    <span className="font-bold text-slate-900 font-mono">{invoice.invoice_number}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Invoice Date:</span>
                    <span className="font-medium text-slate-800">{formatDate(invoice.invoice_date)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Due Date:</span>
                    <span className="font-medium text-slate-800">{formatDate(invoice.due_date)}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Period From:</span>
                    <span className="font-medium text-slate-800">{formatDate(invoice.period_from)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Period To:</span>
                    <span className="font-medium text-slate-800">{formatDate(invoice.period_to)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Billing Month:</span>
                    <span className="font-medium text-slate-800">{invoice.billing_month}</span>
                  </div>
                </div>
              </div>

              {/* Bill To */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Bill To (Tenant)
                </span>
                <h4 className="font-bold text-slate-900 text-sm">{customer.company_name}</h4>
                {customer.address && <p className="text-slate-600 mt-0.5 max-w-md">{customer.address}</p>}
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5 w-12">#</th>
                      <th className="px-4 py-2.5">Item & Description</th>
                      <th className="px-4 py-2.5 text-right w-28">Rate</th>
                      <th className="px-4 py-2.5 text-right w-28">Allocated Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-sans">
                    {items.map((item, idx) => (
                      <tr key={item.id || idx} className="hover:bg-slate-50/50">
                        <td className="px-4 py-2.5 text-slate-400 font-mono">{idx + 1}</td>
                        <td className="px-4 py-2.5">
                          <span className="font-semibold text-slate-800 block">{item.item_name}</span>
                          {item.description && (
                            <span className="text-[10px] text-slate-500 block font-mono">
                              ({item.description})
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-700">
                          {formatINR(item.allocated_amount_paise)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                          {formatINR(item.allocated_amount_paise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals & Amount in Words */}
              <div className="flex flex-col sm:flex-row justify-between gap-6 pt-2">
                <div className="space-y-2 flex-1">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Total in Words
                    </span>
                    <p className="font-bold text-slate-800 text-xs mt-0.5">
                      {numberToWordsINR(invoice.total_amount_paise)}
                    </p>
                  </div>

                  {/* Bank Details */}
                  <div className="pt-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Bank & Account Details
                    </span>
                    <pre className="text-[11px] text-slate-700 font-sans whitespace-pre-wrap bg-slate-50 p-2.5 rounded border border-slate-200">
                      {owner.bank_details || '—'}
                    </pre>
                  </div>
                </div>

                <div className="w-full sm:w-72 space-y-1.5 shrink-0">
                  <div className="flex justify-between py-1 border-b border-slate-100 text-slate-600">
                    <span>Invoice Total:</span>
                    <span className="font-mono font-bold text-slate-900">{formatINR(invoice.total_amount_paise)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 text-emerald-800">
                    <span className="font-medium">Rent Amount (68.8% Net):</span>
                    <span className="font-mono font-bold">{formatINR(invoice.rent_amount_paise || (invoice.total_amount_paise - (invoice.tds_amount_paise || Math.round((invoice.total_amount_paise || 0) * 0.312))))}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 text-amber-800">
                    <span className="font-medium">TDS Amount (31.2% Withheld):</span>
                    <span className="font-mono font-bold">{formatINR(invoice.tds_amount_paise || Math.round((invoice.total_amount_paise || 0) * 0.312))}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 text-slate-600">
                    <span>Rent Paid:</span>
                    <span className="font-mono font-bold text-emerald-700">
                      {formatINR(invoice.paid_amount_paise || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 text-slate-700 font-bold">
                    <span>Balance Due:</span>
                    <span className="font-mono text-rose-700">
                      {formatINR(invoice.outstanding_amount_paise)}
                    </span>
                  </div>

                  {/* Authorized Signature Box Preview */}
                  <div className="mt-4 border border-slate-200 rounded p-2.5 bg-slate-50 text-[10px]">
                    {isSigned ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                          <div className="w-3.5 h-3.5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </div>
                          <span className="font-bold">Digitally Signed</span>
                        </div>
                        <span className="text-[9px] text-slate-600 block font-mono">
                          MOHAMMED MAAZIN YASER
                        </span>
                        <span className="text-[8px] text-slate-400 block font-mono">
                          {invoice.signed_at ? new Date(invoice.signed_at).toLocaleString('en-IN') : ''}
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-1 text-center py-1">
                        <span className="text-[10px] text-slate-400 block italic">
                          Unsigned (Box is blank)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRegenerate(true)}
                          disabled={regenerating}
                          className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold underline block mx-auto"
                        >
                          Sign with USB Token
                        </button>
                      </div>
                    )}
                    <span className="text-[9px] text-slate-400 block uppercase tracking-wider text-center mt-2 pt-1 border-t border-slate-200">
                      Authorized Signature
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Pinned Action Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-500 font-mono truncate max-w-xs">
            {invoice?.pdf_path ? `PDF: ${invoice.invoice_number}.pdf` : 'PDF ready for download'}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" type="button" onClick={onClose}>
              Close
            </Button>
            {!isSigned && (
              <Button
                variant="outline"
                size="sm"
                icon={ShieldCheck}
                onClick={() => handleRegenerate(true)}
                isLoading={regenerating}
                className="text-emerald-700 border-emerald-300 hover:bg-emerald-50"
              >
                Sign with USB
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              icon={Pencil}
              onClick={() => setIsEditModalOpen(true)}
            >
              Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              icon={Mail}
              onClick={() => setIsEmailModalOpen(true)}
            >
              Send Email
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={Download}
              onClick={handleDownload}
            >
              Download PDF
            </Button>
          </div>
        </div>
      </div>

      {/* Send Email Modal */}
      <SendEmailModal
        isOpen={isEmailModalOpen}
        invoiceId={invoiceId}
        onClose={() => setIsEmailModalOpen(false)}
        onSuccess={() => {
          fetchInvoiceDetails();
          onRefresh?.();
        }}
      />

      {/* Edit Invoice Modal */}
      {isEditModalOpen && invoice && (
        <EditInvoiceModal
          isOpen={isEditModalOpen}
          invoice={invoice}
          onClose={() => setIsEditModalOpen(false)}
          onSuccess={() => {
            fetchInvoiceDetails();
            onRefresh?.();
          }}
        />
      )}
    </div>
  );
};

export default InvoiceDetailModal;
