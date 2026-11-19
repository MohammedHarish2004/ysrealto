import React from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { formatINR, formatDate } from '../../utils/formatters';
import { receiptService } from '../../services/api';
import { Download, Building2, User } from 'lucide-react';

export const ReceiptDetailModal = ({ isOpen, onClose, receipt }) => {
  if (!receipt) return null;

  const pdfUrl = receiptService.getPDFUrl(receipt.id);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Receipt Details - ${receipt.receipt_number}`} size="lg">
      <div className="space-y-4 text-xs">
        {/* Top Header Card */}
        <div className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-emerald-100 font-semibold">Amount Received</div>
            <div className="text-2xl font-bold mt-0.5">{formatINR(receipt.amount_received_paise)}</div>
            <div className="text-[11px] text-emerald-100 mt-1">
              Mode: {receipt.payment_mode || 'Bank Transfer'} {receipt.reference_number ? `• Ref: ${receipt.reference_number}` : ''}
            </div>
          </div>
          <div className="text-right">
            <span className="inline-block px-2.5 py-1 bg-white/20 backdrop-blur-xs rounded-lg text-xs font-semibold">
              {receipt.receipt_number}
            </span>
            <div className="text-[11px] text-emerald-100 mt-1">Paid on {formatDate(receipt.payment_date)}</div>
          </div>
        </div>

        {/* Tenant and Owner Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="font-semibold text-slate-800 flex items-center gap-1.5 mb-2">
              <Building2 className="w-4 h-4 text-slate-500" />
              Received From (Tenant)
            </div>
            <div className="font-bold text-slate-900">{receipt.customer_name}</div>
            {receipt.customer_email && <div className="text-slate-500">{receipt.customer_email}</div>}
            {receipt.customer_pan && <div className="text-slate-500">PAN: {receipt.customer_pan}</div>}
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="font-semibold text-slate-800 flex items-center gap-1.5 mb-2">
              <User className="w-4 h-4 text-slate-500" />
              Co-Owner (Beneficiary)
            </div>
            <div className="font-bold text-slate-900">{receipt.owner_name} [{receipt.owner_suffix}]</div>
            {receipt.owner_pan && <div className="text-slate-500">PAN: {receipt.owner_pan}</div>}
            {receipt.owner_bank_details && (
              <div className="text-slate-500 whitespace-pre-line text-[11px] mt-1">{receipt.owner_bank_details}</div>
            )}
          </div>
        </div>

        {/* Payment & Settlement Summary */}
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
          <div className="font-semibold text-slate-800">Settlement Breakdown</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <div>
              <span className="text-[10px] text-slate-500 block">Payment Mode</span>
              <span className="font-medium text-slate-800">{receipt.payment_mode || 'Bank Transfer'}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Reference / UTR</span>
              <span className="font-medium text-slate-800">{receipt.reference_number || '—'}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Linked Invoice</span>
              <span className="font-medium text-slate-800">{receipt.invoice_number || 'Direct Payment'}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">Email Status</span>
              <Badge variant={receipt.email_status === 'sent' ? 'sent' : 'slate'} size="sm" dot>
                {receipt.email_status === 'sent' ? 'Sent' : 'Draft / Unsent'}
              </Badge>
            </div>
          </div>
        </div>

        {/* Linked Invoice Info if present */}
        {receipt.invoice_number && (
          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg flex items-center justify-between">
            <div>
              <div className="font-semibold text-blue-900">
                Payment for Invoice: {receipt.invoice_number}
              </div>
              <div className="text-[11px] text-blue-700 mt-0.5">
                Note: 31.2% TDS withheld by tenant is tracked directly under this invoice in the TDS Tracking page.
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-blue-900 bg-blue-100 border border-blue-300 px-2.5 py-1 rounded">
              {receipt.invoice_number}
            </span>
          </div>
        )}

        {/* Excess / Credit Notice */}
        {receipt.excess_amount_paise > 0 && (
          <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg flex items-center justify-between">
            <div>
              <div className="font-semibold text-emerald-950">
                Credit / Excess Recorded: {formatINR(receipt.excess_amount_paise)}
              </div>
              <div className="text-[11px] text-emerald-800 mt-0.5">
                Excess amount credited to customer balance (0% TDS) for future dues.
              </div>
            </div>
            <Badge variant="emerald" size="sm">
              Credit
            </Badge>
          </div>
        )}

        {/* Credit Applied Notice */}
        {receipt.credit_applied_paise > 0 && (
          <div className="p-3 bg-purple-50 border border-purple-300 rounded-lg flex items-center justify-between">
            <div>
              <div className="font-semibold text-purple-950">
                Settled using Credit: {formatINR(receipt.credit_applied_paise)}
              </div>
              <div className="text-[11px] text-purple-800 mt-0.5">
                Amount deducted from existing customer credit balance ({receipt.amount_received_paise === 0 ? '₹0 new bank money received' : `+${formatINR(receipt.amount_received_paise)} cash`}).
              </div>
            </div>
            <Badge variant="purple" size="sm">
              Credit Applied
            </Badge>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-200">
          {!(receipt.payment_mode === 'Credit' || (receipt.amount_received_paise === 0 && receipt.credit_applied_paise > 0)) ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={Download}
              onClick={() => window.open(pdfUrl, '_blank')}
            >
              Download PDF
            </Button>
          ) : (
            <span className="text-slate-400 text-xs italic">
              PDF generation is disabled for Credit settlements
            </span>
          )}
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};
