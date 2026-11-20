import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { formatINR } from '../../utils/formatters';
import { tdsService } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ShieldCheck, Undo2 } from 'lucide-react';

export const AddCertificateModal = ({ isOpen, onClose, tdsRecord, onSuccess }) => {
  const [certificateNumber, setCertificateNumber] = useState('');
  const [certificateDate, setCertificateDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (tdsRecord) {
      setCertificateNumber(tdsRecord.certificate_number || '');
      setCertificateDate(
        tdsRecord.certificate_received_at
          ? tdsRecord.certificate_received_at.split(' ')[0]
          : new Date().toISOString().split('T')[0]
      );
      setNotes(tdsRecord.notes || '');
    }
  }, [tdsRecord]);

  if (!tdsRecord) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!certificateNumber.trim()) {
      toast.error('Certificate Number is required');
      return;
    }

    try {
      setSubmitting(true);
      const res = await tdsService.updateCertificate(tdsRecord.id, {
        certificate_number: certificateNumber.trim(),
        certificate_received_at: certificateDate,
        notes: notes.trim() || null,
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

  const handleRemoveCertificate = async () => {
    try {
      setSubmitting(true);
      const res = await tdsService.updateCertificate(tdsRecord.id, {
        remove: true,
      });

      if (res && res.success) {
        toast.success(res.message || 'Certificate removed. Reverted to Stage 2: Reflected.');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        toast.error(res?.message || 'Failed to remove certificate');
      }
    } catch (err) {
      toast.error(err.message || 'Error removing certificate');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        tdsRecord.certificate_number
          ? `Edit Certificate - ${tdsRecord.tds_number || `TDS-${tdsRecord.id}`}`
          : `Add Certificate - ${tdsRecord.tds_number || `TDS-${tdsRecord.id}`}`
      }
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Banner with TDS Info */}
        <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-lg flex items-center justify-between text-purple-950">
          <div>
            <div className="font-bold text-sm">TDS Amount: {formatINR(tdsRecord.tds_amount_paise)}</div>
            <div className="text-[11px] text-purple-700 mt-0.5">
              Invoice: <span className="font-semibold">{tdsRecord.invoice_number || 'Direct'}</span> • Tenant: <span className="font-semibold">{tdsRecord.customer_name}</span>
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Recorded Date: <span className="font-medium text-slate-700">{tdsRecord.tds_date || tdsRecord.payment_date || '-'}</span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[10px] uppercase font-bold text-purple-800 tracking-wider">Current Status</span>
            <div className="text-xs font-semibold text-purple-900">
              {tdsRecord.status === 'certificate_received' ? 'Certificate Received (Settled)' : 'Reflected in IT Portal'}
            </div>
          </div>
        </div>

        {/* Input Boxes: Certificate Number & Refund Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-800 mb-1">
              Certificate / Refund Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={certificateDate}
              onChange={(e) => setCertificateDate(e.target.value)}
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
        </div>

        <p className="text-[10px] text-slate-500">
          Entering and saving this certificate number will drop Outstanding TDS to ₹0 and mark this record as settled on the specified refund date.
        </p>

        {/* Optional Notes */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Notes / Verification Details</label>
          <textarea
            rows={2}
            placeholder="e.g. Form 16A verified on TRACES portal"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600"
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
          <div>
            {tdsRecord.certificate_number && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={Undo2}
                className="text-rose-600 border-rose-200 hover:bg-rose-50"
                onClick={handleRemoveCertificate}
                disabled={submitting}
                title="Remove certificate number and return to Stage 2: Reflected"
              >
                Remove Certificate (Revert to Stage 2)
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" icon={ShieldCheck} loading={submitting}>
              Save Certificate & Settle TDS
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default AddCertificateModal;
