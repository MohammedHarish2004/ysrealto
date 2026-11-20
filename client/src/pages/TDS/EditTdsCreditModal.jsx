import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { formatINR, paiseToRupees, rupeesToPaise } from '../../utils/formatters';
import { tdsService } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Wallet } from 'lucide-react';

export const EditTdsCreditModal = ({ isOpen, onClose, creditRecord, onSuccess }) => {
  const [submitting, setSubmitting] = useState(false);
  const [creditAmount, setCreditAmount] = useState('');
  const [notes, setNotes] = useState('');

  const toast = useToast();

  useEffect(() => {
    if (creditRecord) {
      setCreditAmount(String(paiseToRupees(creditRecord.credit_amount_paise || 0)));
      setNotes(creditRecord.notes || '');
    }
  }, [creditRecord]);

  if (!creditRecord) return null;

  const usedPaise = creditRecord.used_amount_paise || 0;
  const currentTotalPaise = rupeesToPaise(parseFloat(creditAmount) || 0);
  const liveBalancePaise = Math.max(0, currentTotalPaise - usedPaise);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const parsedAmount = parseFloat(creditAmount);
    if (isNaN(parsedAmount) || parsedAmount < 0) {
      toast.error('Please enter a valid credit amount');
      return;
    }

    const newPaise = rupeesToPaise(parsedAmount);
    if (newPaise < usedPaise) {
      toast.error(`Credit amount cannot be less than already used amount (${formatINR(usedPaise)})`);
      return;
    }

    try {
      setSubmitting(true);
      const res = await tdsService.updateCredit(creditRecord.id, {
        credit_amount_paise: newPaise,
        notes: notes.trim() || null,
      });

      if (res && res.success) {
        toast.success(res.message || 'TDS Credit updated successfully');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        toast.error(res?.message || 'Failed to update TDS credit');
      }
    } catch (err) {
      console.error('Error updating TDS credit:', err);
      toast.error(err.message || 'Error updating TDS credit');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Edit TDS Credit - ${creditRecord.credit_number}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Info Banner */}
        <div className="bg-purple-50/70 border border-purple-200 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-purple-950 text-sm font-mono flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-purple-600" />
              {creditRecord.credit_number}
            </span>
            <span className="text-[11px] font-semibold text-purple-800 bg-purple-100 border border-purple-200 px-2 py-0.5 rounded">
              TDS Credit
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700 pt-1 border-t border-purple-200/60">
            <div>
              <span className="text-slate-500 block">Tenant:</span>
              <span className="font-semibold text-slate-900 truncate block">{creditRecord.customer_name}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Beneficiary Co-Owner:</span>
              <span className="font-semibold text-slate-900 block">
                {creditRecord.owner_name} [{creditRecord.owner_suffix}]
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Already Used on Invoices:</span>
              <span className="font-semibold text-slate-700 block">
                {formatINR(usedPaise)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Available Balance:</span>
              <span className="font-bold text-emerald-700 block">
                {formatINR(liveBalancePaise)}
              </span>
            </div>
          </div>
        </div>

        {/* Credit Amount Input */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Total TDS Credit Amount (₹) <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3 top-2 font-bold text-purple-600">₹</span>
            <input
              type="number"
              step="0.01"
              min={paiseToRupees(usedPaise)}
              placeholder="0.00"
              value={creditAmount}
              onChange={(e) => setCreditAmount(e.target.value)}
              required
              className="w-full pl-7 pr-3 py-2 border border-purple-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-purple-600"
            />
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">
            Minimum allowed is {formatINR(usedPaise)} (already used on invoices).
          </span>
        </div>

        {/* Notes */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Notes / Remarks
          </label>
          <textarea
            rows="2"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Reason for adjustment or notes..."
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default EditTdsCreditModal;
