import React from 'react';
import { X, Building2, User, Phone, Mail, FileText, CreditCard, ShieldCheck } from 'lucide-react';
import { Badge } from '../../components/Badge';
import Button from '../../components/Button';
import { formatDate } from '../../utils/formatters';

export const OwnerDetailModal = ({ isOpen, onClose, owner }) => {
  if (!isOpen || !owner) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl max-w-xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600/30 border border-blue-400/40 flex items-center justify-center font-bold text-lg text-white">
              {owner.invoice_suffix}
            </div>
            <div>
              <h3 className="font-bold text-white text-base leading-tight">{owner.name}</h3>
              <p className="text-xs text-slate-300">Invoice Suffix: <span className="font-mono font-bold text-blue-300">{owner.invoice_suffix}</span></p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Details Content */}
        <div className="p-6 space-y-4 text-xs overflow-y-auto flex-1 min-h-0">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <span className="text-slate-500 font-medium">Status</span>
            <Badge variant={owner.is_active ? 'success' : 'default'} size="sm" dot>
              {owner.is_active ? 'Active (Participates in Billing)' : 'Inactive'}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="text-slate-400 block mb-0.5">PAN Number</span>
              <span className="font-mono font-semibold text-slate-800 text-sm">
                {owner.pan || '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">Mobile Number</span>
              <span className="font-medium text-slate-800">
                {owner.mobile || '—'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="text-slate-400 block mb-0.5">Email</span>
              <span className="text-slate-800 font-medium">{owner.email || '—'}</span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">Total Generated Invoices</span>
              <span className="text-slate-800 font-bold">{owner.invoice_count || 0} invoice(s)</span>
            </div>
          </div>

          <div>
            <span className="text-slate-400 block mb-0.5">Owner Address</span>
            <p className="text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              {owner.address || '—'}
            </p>
          </div>

          {/* Bank Details Text Area */}
          <div>
            <span className="text-slate-500 font-semibold block mb-1 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-blue-600" />
              Bank & Settlement Details (Single Text Area)
            </span>
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 font-mono text-[11px] whitespace-pre-wrap leading-relaxed text-slate-800">
              {owner.bank_details || 'No bank details provided'}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-400">
            Registered: {formatDate(owner.created_at)}
          </span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};
