import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { formatINR, paiseToRupees, rupeesToPaise } from '../../utils/formatters';
import { receiptService } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Building2, User, RefreshCw, FileText } from 'lucide-react';

export const EditReceiptModal = ({ isOpen, onClose, receipt, onSuccess }) => {
  const [submitting, setSubmitting] = useState(false);
  const [paymentDate, setPaymentDate] = useState('');
  const [paymentMode, setPaymentMode] = useState('Bank Transfer');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [description, setDescription] = useState('');
  const [amountReceived, setAmountReceived] = useState('');

  const toast = useToast();

  const isCredit =
    receipt?.payment_mode === 'Credit' ||
    String(receipt?.receipt_number || '').startsWith('CR-') ||
    (receipt?.amount_received_paise === 0 && (receipt?.credit_applied_paise || 0) > 0);

  useEffect(() => {
    if (receipt) {
      setPaymentDate(receipt.payment_date || new Date().toISOString().split('T')[0]);
      setPaymentMode(receipt.payment_mode || 'Bank Transfer');
      setReferenceNumber(receipt.reference_number || '');
      setDescription(receipt.description || '');
      setAmountReceived(String(paiseToRupees(receipt.amount_received_paise || 0)));
    }
  }, [receipt]);

  if (!receipt) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!paymentDate) {
      toast.error('Payment Date is required');
      return;
    }

    let cashPaise = receipt.amount_received_paise || 0;
    if (!isCredit) {
      const parsedAmount = parseFloat(amountReceived);
      if (isNaN(parsedAmount) || parsedAmount < 0) {
        toast.error('Please enter a valid amount received');
        return;
      }
      cashPaise = rupeesToPaise(parsedAmount);
    }

    try {
      setSubmitting(true);
      const payload = {
        payment_date: paymentDate,
        payment_mode: isCredit ? 'Credit' : paymentMode,
        reference_number: referenceNumber.trim() || null,
        description: description.trim() || null,
        amount_received_paise: cashPaise,
      };

      const res = await receiptService.update(receipt.id, payload);
      if (res && res.success) {
        toast.success(res.message || 'Receipt updated and PDF regenerated successfully!');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        toast.error(res?.message || 'Failed to update receipt');
      }
    } catch (err) {
      console.error('Error updating receipt:', err);
      toast.error(err.message || 'Error updating receipt');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Edit Receipt - ${receipt.receipt_number}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Top Info Banner */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900 text-sm">{receipt.receipt_number}</span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                isCredit
                  ? 'bg-purple-100 text-purple-800 border border-purple-200'
                  : 'bg-blue-100 text-blue-800 border border-blue-200'
              }`}
            >
              {isCredit ? 'Credit Settlement' : 'Bank Receipt'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 pt-1 border-t border-slate-200">
            <div>
              <span className="text-slate-400 block flex items-center gap-1">
                <Building2 className="w-3 h-3" /> Tenant
              </span>
              <span className="font-semibold text-slate-800">{receipt.customer_name}</span>
            </div>
            <div>
              <span className="text-slate-400 block flex items-center gap-1">
                <User className="w-3 h-3" /> Co-Owner
              </span>
              <span className="font-semibold text-slate-800">
                {receipt.owner_name} [{receipt.owner_suffix}]
              </span>
            </div>
          </div>

          {receipt.invoice_number && (
            <div className="text-[11px] text-blue-700 bg-blue-50 border border-blue-100 rounded p-1.5 flex items-center gap-1.5 font-medium">
              <FileText className="w-3.5 h-3.5" />
              <span>Linked to Invoice #{receipt.invoice_number}</span>
            </div>
          )}
        </div>

        {/* Payment Date */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Payment Date <span className="text-red-500">*</span>
          </label>
          <input
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            required
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 bg-white"
          />
        </div>

        {/* Payment Mode */}
        {!isCredit ? (
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Payment Mode</label>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
            >
              <option value="Bank Transfer">Bank Transfer (NEFT/RTGS/IMPS)</option>
              <option value="Cheque">Cheque</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Other">Other</option>
            </select>
          </div>
        ) : (
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-2.5 text-purple-900 text-[11px]">
            <span className="font-bold block">Payment Mode: Credit</span>
            <span>Settled against customer credit balance.</span>
          </div>
        )}

        {/* Amount Received into Bank (₹) */}
        {!isCredit ? (
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Amount Received into Bank (₹) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2 text-emerald-600 font-bold text-sm">₹</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={amountReceived}
                onChange={(e) => setAmountReceived(e.target.value)}
                required
                className="w-full pl-7 pr-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-600 bg-white"
              />
            </div>
            {receipt.invoice_number && (
              <p className="text-[10px] text-slate-500 mt-1">
                Changing this amount will re-calculate invoice #{receipt.invoice_number} paid balance and any excess credits automatically.
              </p>
            )}
          </div>
        ) : (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-700 text-[11px]">
            <span className="text-slate-500 block">Credit Amount Settled:</span>
            <span className="font-bold text-purple-900 text-sm">
              {formatINR(receipt.credit_applied_paise || receipt.total_settlement_paise)}
            </span>
          </div>
        )}

        {/* Transaction Ref / UTR */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Transaction Ref / UTR
          </label>
          <input
            type="text"
            placeholder="e.g. UTR987654321"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 bg-white"
          />
        </div>

        {/* Description */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Description / Notes</label>
          <textarea
            rows="2"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Payment notes..."
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 bg-white resize-none"
          />
        </div>

        {/* Regeneration Note */}
        {!isCredit && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-[11px] text-emerald-800 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Saving will automatically delete the old receipt PDF and regenerate a brand new PDF on disk with the updated details.
            </span>
          </div>
        )}

        {/* Modal Buttons */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
          <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            loading={submitting}
            icon={RefreshCw}
          >
            {isCredit ? 'Save Changes' : 'Save & Regenerate PDF'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
