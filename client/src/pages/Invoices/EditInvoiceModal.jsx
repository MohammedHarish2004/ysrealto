import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { formatINR } from '../../utils/formatters';
import { invoiceService } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { FileText, Building2, User } from 'lucide-react';

export const EditInvoiceModal = ({ isOpen, onClose, invoice, onSuccess }) => {
  const [submitting, setSubmitting] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [billingMonth, setBillingMonth] = useState('');

  const toast = useToast();

  useEffect(() => {
    if (invoice) {
      setInvoiceNumber(invoice.invoice_number || '');
      setInvoiceDate(invoice.invoice_date || '');
      setDueDate(invoice.due_date || '');
      setBillingMonth(invoice.billing_month || '');
    }
  }, [invoice]);

  if (!invoice) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanNumber = invoiceNumber.trim();
    if (!cleanNumber) {
      toast.error('Invoice Number is required');
      return;
    }

    try {
      setSubmitting(true);
      const res = await invoiceService.update(invoice.id, {
        invoice_number: cleanNumber,
        invoice_date: invoiceDate,
        due_date: dueDate,
        billing_month: billingMonth,
      });

      if (res?.success) {
        toast.success(`Invoice #${cleanNumber} updated successfully`);
        if (onSuccess) onSuccess();
        onClose();
      } else {
        toast.error(res?.message || 'Failed to update invoice');
      }
    } catch (err) {
      console.error('Error updating invoice:', err);
      toast.error(err.message || 'Failed to update invoice');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit Invoice Details" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Invoice Summary Banner */}
        <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200/80 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 font-medium">Tenant</span>
            <span className="font-semibold text-slate-800 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              {invoice.customer_name || 'Tenant'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 font-medium">Co-Owner</span>
            <span className="font-semibold text-slate-800 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-400" />
              {invoice.owner_name} [{invoice.owner_suffix}]
            </span>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-slate-200">
            <span className="text-slate-500 font-medium">Total Amount</span>
            <span className="font-bold text-slate-900 text-sm">
              {formatINR(invoice.total_amount_paise)}
            </span>
          </div>
        </div>

        {/* Invoice Number (Zoho Number) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Invoice Number <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              type="text"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="e.g. 301P or your Zoho invoice number"
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            You can enter your custom or previous Zoho invoice number here. Duplicates are strictly prevented.
          </p>
        </div>

        {/* Billing Month */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Billing Month
          </label>
          <input
            type="month"
            value={billingMonth}
            onChange={(e) => setBillingMonth(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {/* Dates Row */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Invoice Date
            </label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Due Date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" icon={FileText} loading={submitting}>
            Save Changes
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default EditInvoiceModal;
