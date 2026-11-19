import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { formatINR, formatDate } from '../../utils/formatters';
import { receiptService, invoiceService } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Link2, CheckCircle2 } from 'lucide-react';

export const LinkReceiptInvoiceModal = ({ isOpen, onClose, receipt, onSuccess }) => {
  const [invoices, setInvoices] = useState([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!isOpen || !receipt) return;

    setSelectedInvoiceId(receipt.invoice_id ? String(receipt.invoice_id) : '');

    const loadInvoices = async () => {
      try {
        setLoading(true);
        // Fetch invoices for this customer and owner
        const res = await invoiceService.getAll({
          customer_id: receipt.customer_id,
          owner_id: receipt.owner_id,
        });

        if (res && res.success) {
          // Allow all unpaid or partially paid invoices for this customer & owner
          const eligible = (res.data || []).filter((inv) => {
            const isCurrentLinked = String(inv.id) === String(receipt.invoice_id);
            const total = inv.total_amount_paise || 0;
            const tds = inv.tds_amount_paise || Math.round(total * 0.312);
            const netCashDue = Math.max(0, total - tds - (inv.paid_amount_paise || 0));
            const hasDue = inv.status !== 'paid' || netCashDue > 0;

            return isCurrentLinked || hasDue;
          });
          setInvoices(eligible);
        }
      } catch (err) {
        console.error('Error loading invoices for receipt linking:', err);
        toast.error('Failed to load eligible invoices');
      } finally {
        setLoading(false);
      }
    };

    loadInvoices();
  }, [isOpen, receipt, toast]);

  if (!receipt) return null;

  const selectedInv = invoices.find((i) => String(i.id) === String(selectedInvoiceId));

  const handleSave = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);
      const invoiceIdVal = selectedInvoiceId ? parseInt(selectedInvoiceId, 10) : null;

      const res = await receiptService.linkInvoice(receipt.id, {
        invoice_id: invoiceIdVal,
      });

      if (res && res.success) {
        toast.success(res.message || 'Receipt linkage updated successfully!');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        toast.error(res?.message || 'Failed to update linkage');
      }
    } catch (err) {
      toast.error(err.message || 'Error updating receipt linkage');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Link Receipt to Invoice - ${receipt.receipt_number}`}
      size="md"
    >
      <form onSubmit={handleSave} className="space-y-4 text-xs">
        {/* Receipt Header Overview */}
        <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-blue-900 text-sm">Receipt #{receipt.receipt_number}</span>
            <span className="font-semibold text-emerald-700 bg-emerald-100/60 px-2 py-0.5 rounded text-[11px]">
              Bank Received: {formatINR(receipt.amount_received_paise || receipt.total_settlement_paise)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-slate-700 pt-1 border-t border-blue-200/50">
            <div>
              <span className="text-[10px] text-slate-500 block">Tenant</span>
              <span className="font-semibold">{receipt.customer_name}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Co-Owner</span>
              <span className="font-semibold">{receipt.owner_name} [{receipt.owner_suffix}]</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Payment Mode</span>
              <span className="font-semibold text-slate-800">{receipt.payment_mode || 'Bank Transfer'}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Payment Date</span>
              <span className="font-semibold text-slate-800">{formatDate(receipt.payment_date)}</span>
            </div>
          </div>
        </div>

        {/* Invoice Selection Dropdown */}
        <div>
          <label className="block text-[11px] font-bold text-slate-800 mb-1 flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-blue-600" />
            Select Outstanding Invoice to Link
          </label>

          {loading ? (
            <div className="p-3 bg-slate-50 rounded-lg text-slate-500 text-center">Loading invoices...</div>
          ) : invoices.length === 0 ? (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800">
              No unpaid invoices found for {receipt.customer_name} and {receipt.owner_name}.
            </div>
          ) : (
            <select
              value={selectedInvoiceId}
              onChange={(e) => setSelectedInvoiceId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
            >
              <option value="">-- Direct Payment (No Invoice Linked) --</option>
              {invoices.map((inv) => {
                const total = inv.total_amount_paise || 0;
                const tds = inv.tds_amount_paise || Math.round(total * 0.312);
                const netDue = Math.max(0, total - tds - (inv.paid_amount_paise || 0));
                return (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoice_number} • Net Due: {formatINR(netDue)} (Total: {formatINR(total)})
                  </option>
                );
              })}
            </select>
          )}

          <span className="text-[10px] text-slate-500 mt-1 block">
            Supports partial, full, or excess advance payments.
          </span>
        </div>

        {/* Selected Invoice Preview */}
        {selectedInv && (() => {
          const total = selectedInv.total_amount_paise || 0;
          const tds = selectedInv.tds_amount_paise || Math.round(total * 0.312);
          const alreadyPaid = selectedInv.paid_amount_paise || 0;
          const currentContribution = (String(selectedInv.id) === String(receipt.invoice_id))
            ? Math.max(0, (receipt.amount_received_paise || 0) + (receipt.credit_applied_paise || 0) - (receipt.excess_amount_paise || 0))
            : 0;
          const otherPaid = Math.max(0, alreadyPaid - currentContribution);
          const netDue = Math.max(0, total - tds - otherPaid);
          const recAmount = receipt.amount_received_paise || receipt.total_settlement_paise || 0;
          const diff = recAmount - netDue;

          return (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] space-y-1.5">
              <div className="font-semibold text-slate-800 flex items-center justify-between">
                <span>Invoice #{selectedInv.invoice_number}</span>
                <span className="text-slate-500">Dated {formatDate(selectedInv.invoice_date)}</span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-[10px] py-1 border-t border-b border-slate-200 text-slate-600">
                <div>Total: <span className="font-semibold text-slate-800">{formatINR(total)}</span></div>
                <div>TDS (On Invoice): <span className="font-semibold text-amber-800">{formatINR(tds)}</span></div>
                <div>Net Receivable: <span className="font-semibold text-emerald-800">{formatINR(netDue)}</span></div>
              </div>
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-slate-600">Settlement from Receipt:</span>
                <span className="font-bold text-slate-900">{formatINR(recAmount)}</span>
              </div>
              {diff < 0 && (
                <div className="flex items-center justify-between font-bold text-amber-700 bg-amber-50 p-1.5 rounded">
                  <span>Partial Payment:</span>
                  <span>{formatINR(Math.abs(diff))} remaining due</span>
                </div>
              )}
              {diff === 0 && (
                <div className="flex items-center justify-between font-bold text-emerald-700 bg-emerald-50 p-1.5 rounded">
                  <span>Full Payment:</span>
                  <span>Fully Settled ✓</span>
                </div>
              )}
              {diff > 0 && (
                <div className="flex items-center justify-between font-bold text-purple-700 bg-purple-50 p-1.5 rounded">
                  <span>Excess Payment:</span>
                  <span>Invoice Fully Settled ✓ ({formatINR(diff)} saved to Credit with 0% TDS)</span>
                </div>
              )}
            </div>
          );
        })()}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            icon={Link2}
            loading={saving}
          >
            {selectedInvoiceId ? 'Save & Link Invoice' : 'Save as Direct Payment'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
