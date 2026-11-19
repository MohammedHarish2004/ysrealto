import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { formatINR } from '../../utils/formatters';
import { tdsService } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ShieldCheck } from 'lucide-react';

export const AddCertificateModal = ({ isOpen, onClose, tdsRecord, onSuccess }) => {
  const [certificateNumber, setCertificateNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (tdsRecord) {
      setCertificateNumber(tdsRecord.certificate_number || '');
      setNotes(tdsRecord.notes || '');
    }
  }, [tdsRecord]);

  if (!tdsRecord) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!certificateNumber.trim()) {
      toast.error(' Certificate Number is required');
      return;
    }

    try {
      setSubmitting(true);
      const res = await tdsService.updateCertificate(tdsRecord.id, {
        certificate_number: certificateNumber.trim(),
        notes: notes.trim(),
      });

      if (res && res.success) {
        toast.success(res.message || 'Certificate recorded! TDS Outstanding dropped to ₹0.');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        toast.error(res?.message || 'Failed to update certificate');
      }
    } catch (err) {
      toast.error(err.message || 'Error updating TDS certificate');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Add Certificate - ${(tdsRecord.tds_number || '').replace(/^TDS[-\s]*/i, '')}`} size="md">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Banner with TDS Info */}
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between text-amber-900">
          <div>
            <div className="font-bold text-sm">TDS Amount: {formatINR(tdsRecord.tds_amount_paise)}</div>
            <div className="text-[11px] text-amber-700 mt-0.5">
              Receipt: <span className="font-semibold">{tdsRecord.receipt_number}</span> • Tenant: <span className="font-semibold">{tdsRecord.customer_name}</span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[10px] uppercase font-bold text-amber-800 tracking-wider">Current Status</span>
            <div className="text-xs font-semibold text-amber-900">
              {tdsRecord.status === 'certificate_received' ? 'Certificate Received' : 'Reflected (Outstanding)'}
            </div>
          </div>
        </div>

        {/* Input Box for Certificate Number */}
        <div>
          <label className="block text-[11px] font-bold text-slate-800 mb-1">
            Certificate Number <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            placeholder="e.g. 16A-2026-ABC123456"
            value={certificateNumber}
            onChange={(e) => setCertificateNumber(e.target.value)}
            required
            autoFocus
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <span className="text-[10px] text-slate-500 mt-1 block">
            Entering and saving this certificate number will drop Outstanding TDS to ₹0 and mark this record as settled.
          </span>
        </div>

        {/* Optional Notes */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Notes / Verification Details</label>
          <textarea
            rows={2}
            placeholder="e.g. Verified on TRACES portal on 15-Nov-2026"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" icon={ShieldCheck} loading={submitting}>
            Save Certificate & Settle TDS (₹0 Due)
          </Button>
        </div>
      </form>
    </Modal>
  );
};
