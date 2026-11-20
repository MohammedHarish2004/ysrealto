import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { formatINR, paiseToRupees, rupeesToPaise } from '../../utils/formatters';
import { tdsService } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export const EditTdsModal = ({ isOpen, onClose, tdsRecord, onSuccess }) => {
  const [submitting, setSubmitting] = useState(false);
  const [tdsNumber, setTdsNumber] = useState('');
  const [tdsDate, setTdsDate] = useState('');
  const [tdsAmount, setTdsAmount] = useState('');
  const [certificateNumber, setCertificateNumber] = useState('');
  const [certificateDate, setCertificateDate] = useState('');
  const [status, setStatus] = useState('pending');
  const [notes, setNotes] = useState('');

  const toast = useToast();

  useEffect(() => {
    if (tdsRecord) {
      setTdsNumber(tdsRecord.tds_number || '');
      setTdsDate(tdsRecord.tds_date || (tdsRecord.payment_date || (tdsRecord.created_at ? tdsRecord.created_at.split(' ')[0] : '')));
      setTdsAmount(String(paiseToRupees(tdsRecord.tds_amount_paise || 0)));
      setCertificateNumber(tdsRecord.certificate_number || '');
      setCertificateDate(tdsRecord.certificate_received_at ? tdsRecord.certificate_received_at.split(' ')[0] : '');
      setStatus(tdsRecord.status || 'pending');
      setNotes(tdsRecord.notes || '');
    }
  }, [tdsRecord]);

  if (!tdsRecord) return null;

  const handleCertChange = (val) => {
    setCertificateNumber(val);
    if (val.trim()) {
      setStatus('certificate_received');
      if (!certificateDate) {
        setCertificateDate(new Date().toISOString().split('T')[0]);
      }
    } else {
      // Removing certificate number removes refund date and reverts to 2nd stage: reflected
      setCertificateDate('');
      if (status === 'certificate_received') {
        setStatus('reflected');
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!tdsDate) {
      toast.error('TDS Recorded Date is required');
      return;
    }

    const parsedAmount = parseFloat(tdsAmount);
    if (isNaN(parsedAmount) || parsedAmount < 0) {
      toast.error('Please enter a valid TDS amount');
      return;
    }

    const cashPaise = rupeesToPaise(parsedAmount);

    try {
      setSubmitting(true);
      const payload = {
        tds_number: tdsNumber.trim() || undefined,
        tds_date: tdsDate,
        tds_amount_paise: cashPaise,
        certificate_number: certificateNumber.trim() || null,
        certificate_received_at: certificateNumber.trim() ? (certificateDate || new Date().toISOString().split('T')[0]) : null,
        status: certificateNumber.trim() ? 'certificate_received' : status,
        notes: notes.trim() || null,
      };

      const res = await tdsService.update(tdsRecord.id, payload);
      if (res && res.success) {
        toast.success(res.message || 'TDS Record updated successfully');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        toast.error(res?.message || 'Failed to update TDS record');
      }
    } catch (err) {
      console.error('Error updating TDS record:', err);
      toast.error(err.message || 'Error updating TDS record');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Edit TDS Record - ${tdsRecord.tds_number || `TDS-${tdsRecord.id}`}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Info Banner */}
        <div className="bg-purple-50/70 border border-purple-200 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-purple-950 text-sm font-mono">
              {tdsRecord.tds_number || `TDS-${tdsRecord.id}`}
            </span>
            <span className="text-[11px] font-semibold text-purple-800 bg-purple-100 border border-purple-200 px-2 py-0.5 rounded">
              {tdsRecord.payment_mode || 'TDS Deduction'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700 pt-1 border-t border-purple-200/60">
            <div>
              <span className="text-slate-500 block">Tenant:</span>
              <span className="font-semibold text-slate-900 truncate block">{tdsRecord.customer_name}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Co-Owner:</span>
              <span className="font-semibold text-slate-900 block">
                {tdsRecord.owner_name} [{tdsRecord.owner_suffix}]
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Linked Invoice:</span>
              <span className="font-mono font-semibold text-purple-700 block">
                {tdsRecord.invoice_number || 'Direct / None'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Current Outstanding:</span>
              <span className="font-bold text-amber-900 block">
                {formatINR(tdsRecord.outstanding_amount_paise || 0)}
              </span>
            </div>
          </div>
        </div>

        {/* TDS Number (Editable for Zoho Migration) */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            TDS Number <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={tdsNumber}
            onChange={(e) => setTdsNumber(e.target.value)}
            placeholder="e.g. 001 or TDS-001"
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold text-purple-700 focus:outline-none focus:ring-1 focus:ring-purple-600 bg-white"
          />
          <p className="text-[10px] text-slate-400 mt-0.5">
            Editable to match your Zoho TDS reference. Duplicates are strictly blocked.
          </p>
        </div>

        {/* Date 1: TDS Recorded Date & Amount */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              TDS Recorded Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={tdsDate}
              onChange={(e) => setTdsDate(e.target.value)}
              required
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600"
            />
            <span className="text-[10px] text-slate-400 mt-0.5 block">Date TDS deduction was recorded</span>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              TDS Amount (₹) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2 font-bold text-slate-500">₹</span>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={tdsAmount}
                onChange={(e) => setTdsAmount(e.target.value)}
                required
                className="w-full pl-7 pr-3 py-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-purple-600"
              />
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5 block">Tax withheld amount</span>
          </div>
        </div>

        {/* Date 2: Certificate Number & Certificate Refund Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50/70 border border-slate-200 rounded-lg">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Form 16A Certificate Number
            </label>
            <input
              type="text"
              placeholder="Leave empty if not received"
              value={certificateNumber}
              onChange={(e) => handleCertChange(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono font-semibold focus:outline-none focus:ring-1 focus:ring-purple-600"
            />
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              Clear this to remove refund date and revert to Stage 2
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Certificate / Refund Date
            </label>
            <input
              type="date"
              value={certificateDate}
              onChange={(e) => setCertificateDate(e.target.value)}
              disabled={!certificateNumber.trim()}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
            />
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              {certificateNumber.trim() ? 'Date certificate was received / entered' : 'Requires certificate number'}
            </span>
          </div>
        </div>

        {/* Lifecycle Status */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            TDS Lifecycle Stage
          </label>
          <select
            value={status}
            onChange={(e) => {
              const newSt = e.target.value;
              setStatus(newSt);
              if (newSt === 'certificate_received') {
                if (!certificateDate) setCertificateDate(new Date().toISOString().split('T')[0]);
              } else {
                setCertificateNumber('');
                setCertificateDate('');
              }
            }}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-purple-600"
          >
            <option value="pending">Stage 1: Pending (Deducted, awaiting 26AS reflection)</option>
            <option value="reflected">Stage 2: Reflected in IT Portal</option>
            <option value="certificate_received">Stage 3: Certificate Received (Settled & Refunded)</option>
          </select>
        </div>

        {/* Notes / Remarks */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Notes / Remarks
          </label>
          <textarea
            rows="2"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add any internal remarks or audit notes..."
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

export default EditTdsModal;
