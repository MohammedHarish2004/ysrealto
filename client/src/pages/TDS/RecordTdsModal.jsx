import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { formatINR, paiseToRupees, rupeesToPaise } from '../../utils/formatters';
import { tdsService, customerService, ownerService, invoiceService, settingsService } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Calculator, Wallet, CheckCircle2 } from 'lucide-react';

export const RecordTdsModal = ({ isOpen, onClose, onSuccess, initialInvoice = null }) => {
  const [customers, setCustomers] = useState([]);
  const [owners, setOwners] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [tdsRatePct, setTdsRatePct] = useState(31.2);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [customerId, setCustomerId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [tdsDate, setTdsDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [customTdsNumber, setCustomTdsNumber] = useState('');
  const [tdsAmount, setTdsAmount] = useState('');
  const [notes, setNotes] = useState('');

  // Credit State
  const [availableCredit, setAvailableCredit] = useState(0);
  const [useCredit, setUseCredit] = useState(false);

  const toast = useToast();

  // Selected invoice
  const selectedInv = invoiceId
    ? invoices.find((i) => String(i.id) === String(invoiceId)) ||
      (initialInvoice && String(initialInvoice.id) === String(invoiceId) ? initialInvoice : null)
    : initialInvoice;

  const invTotal = selectedInv?.total_amount_paise || 0;
  const invTdsRequired = selectedInv
    ? (selectedInv.tds_amount_paise || Math.round(invTotal * (tdsRatePct / 100)))
    : 0;
  const invTdsOutstanding = selectedInv
    ? (selectedInv.tds_outstanding_paise !== undefined ? selectedInv.tds_outstanding_paise : invTdsRequired)
    : 0;

  // Credit amount to apply
  const creditToApply = useCredit
    ? (invTdsOutstanding > 0 ? Math.min(availableCredit, invTdsOutstanding) : availableCredit)
    : 0;
  const cashNeeded = invTdsOutstanding > 0 ? Math.max(0, invTdsOutstanding - creditToApply) : 0;

  // Fetch available credits when customer or owner changes
  useEffect(() => {
    if (!customerId || !ownerId) {
      setAvailableCredit(0);
      setUseCredit(false);
      return;
    }
    const loadCredits = async () => {
      try {
        const res = await tdsService.getCustomerCredits(customerId, ownerId);
        if (res?.success) {
          const cred = res.totalCreditPaise || 0;
          setAvailableCredit(cred);
          if (cred > 0) {
            setUseCredit(true);
            if (invTdsOutstanding > 0) {
              const applied = Math.min(cred, invTdsOutstanding);
              const cashRem = Math.max(0, invTdsOutstanding - applied);
              setTdsAmount(String(paiseToRupees(cashRem)));
            }
          } else {
            setUseCredit(false);
          }
        } else {
          setAvailableCredit(0);
          setUseCredit(false);
        }
      } catch {
        setAvailableCredit(0);
        setUseCredit(false);
      }
    };
    loadCredits();
  }, [customerId, ownerId]);

  // Reset or initialize when modal opens
  useEffect(() => {
    if (!isOpen) return;

    const loadData = async () => {
      try {
        setLoading(true);
        let dynamicTdsRate = 31.2;
        try {
          const sRes = await settingsService.get();
          if (sRes?.success && sRes.data?.default_tds_rate) {
            dynamicTdsRate = parseFloat(sRes.data.default_tds_rate) || 31.2;
            setTdsRatePct(dynamicTdsRate);
          }
        } catch {
          // ignore
        }

        const [cRes, oRes, iRes] = await Promise.all([
          customerService.getAll(),
          ownerService.getAll(),
          invoiceService.getAll({ limit: 100 }),
        ]);

        if (cRes?.success) setCustomers(cRes.data || []);
        if (oRes?.success) setOwners(oRes.data || []);
        if (iRes?.success) setInvoices(iRes.data || []);

        if (initialInvoice) {
          setCustomerId(String(initialInvoice.customer_id || ''));
          setOwnerId(String(initialInvoice.owner_id || ''));
          setInvoiceId(String(initialInvoice.id || ''));

          const initialTotal = initialInvoice.total_amount_paise || 0;
          const initialTds = initialInvoice.tds_amount_paise || Math.round(initialTotal * (dynamicTdsRate / 100));
          const initialDue = initialInvoice.tds_outstanding_paise !== undefined ? initialInvoice.tds_outstanding_paise : initialTds;

          setTdsAmount(String(paiseToRupees(initialDue)));
          setNotes(`TDS 31.2% Withholding for Invoice #${initialInvoice.invoice_number}`);
        } else {
          setCustomerId('');
          setOwnerId('');
          setInvoiceId('');
          setTdsAmount('');
          setNotes('');
        }
      } catch (err) {
        console.error('Error initializing TDS modal:', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isOpen, initialInvoice]);

  const handleInvoiceSelect = (e) => {
    const val = e.target.value;
    setInvoiceId(val);
    if (!val) {
      setTdsAmount('');
      setNotes('');
      return;
    }
    const inv = invoices.find((i) => String(i.id) === String(val));
    if (inv) {
      setCustomerId(String(inv.customer_id));
      setOwnerId(String(inv.owner_id));

      const total = inv.total_amount_paise || 0;
      const tds = inv.tds_amount_paise || Math.round(total * (tdsRatePct / 100));
      const due = inv.tds_outstanding_paise !== undefined ? inv.tds_outstanding_paise : tds;

      const cashRem = useCredit ? Math.max(0, due - Math.min(availableCredit, due)) : due;
      setTdsAmount(String(paiseToRupees(cashRem)));
      setNotes(`TDS 31.2% Withholding for Invoice #${inv.invoice_number}`);
    }
  };

  const handleUseCreditToggle = (checked) => {
    setUseCredit(checked);
    if (!checked) {
      setTdsAmount(String(paiseToRupees(invTdsOutstanding)));
    } else {
      const applied = Math.min(availableCredit, invTdsOutstanding);
      const rem = Math.max(0, invTdsOutstanding - applied);
      setTdsAmount(String(paiseToRupees(rem)));
    }
  };

  // Live Excess Calculation
  const enteredCashPaise = rupeesToPaise(parseFloat(tdsAmount) || 0);
  const totalSettlingPaise = enteredCashPaise + creditToApply;
  const liveExcessPaise = invTdsOutstanding > 0 ? Math.max(0, totalSettlingPaise - invTdsOutstanding) : 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!customerId) {
      toast.error('Please select a Tenant');
      return;
    }
    if (!ownerId) {
      toast.error('Please select an Owner');
      return;
    }

    const cashPaise = rupeesToPaise(parseFloat(tdsAmount) || 0);
    const appliedCreditPaise = useCredit ? creditToApply : 0;
    const totalPaise = cashPaise + appliedCreditPaise;

    if (totalPaise <= 0) {
      toast.error('Please enter a TDS Amount or apply available TDS Credit');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        tds_number: customTdsNumber.trim() || undefined,
        customer_id: parseInt(customerId, 10),
        owner_id: parseInt(ownerId, 10),
        invoice_id: invoiceId ? parseInt(invoiceId, 10) : null,
        tds_date: tdsDate,
        tds_amount_paise: cashPaise,
        use_credit: useCredit && appliedCreditPaise > 0,
        notes: notes.trim() || null,
      };

      const res = await tdsService.record(payload);
      if (res && res.success) {
        toast.success(res.message || 'TDS Record created successfully in Stage 1: Pending');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        toast.error(res?.message || 'Failed to record TDS');
      }
    } catch (err) {
      console.error('Error recording TDS:', err);
      toast.error(err.message || 'Error recording TDS');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Record TDS Deduction" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Link to Invoice (Optional) */}
        <div className="bg-amber-50/50 border border-amber-200/80 rounded-lg p-3">
          <label className="block text-[11px] font-semibold text-amber-900 mb-1">
            Linked Invoice
          </label>
          <select
            value={invoiceId}
            onChange={handleInvoiceSelect}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-amber-600"
          >
            <option value="">-- No linked invoice (Direct / Advance TDS) --</option>
            {invoices.map((inv) => {
              const total = inv.total_amount_paise || 0;
              const tds = inv.tds_amount_paise || Math.round(total * (tdsRatePct / 100));
              const due = inv.tds_outstanding_paise !== undefined ? inv.tds_outstanding_paise : tds;
              return (
                <option key={inv.id} value={inv.id}>
                  {inv.invoice_number} • TDS Due (31.2%): {formatINR(due)} (Total: {formatINR(total)})
                </option>
              );
            })}
          </select>
        </div>

        {/* Tenant & Owner Selection */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Tenant / Customer <span className="text-red-500">*</span>
            </label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              required
              disabled={!!invoiceId}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
            >
              <option value="">-- Select Tenant --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Beneficiary Co-Owner <span className="text-red-500">*</span>
            </label>
            <select
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              required
              disabled={!!invoiceId}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100"
            >
              <option value="">-- Select Owner --</option>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} [{o.invoice_suffix}]
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* TDS Date */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            TDS Deduction / Deposit Date <span className="text-red-500">*</span>
          </label>
          <input
            type="date"
            value={tdsDate}
            onChange={(e) => setTdsDate(e.target.value)}
            required
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-amber-600"
          />
        </div>

        {/* TDS Number (Optional / Custom Zoho Number) */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
          <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
            TDS Number <span className="text-slate-400 font-normal lowercase">(optional - leave blank to auto-sequence or enter Zoho TDS #)</span>
          </label>
          <input
            type="text"
            value={customTdsNumber}
            onChange={(e) => setCustomTdsNumber(e.target.value)}
            placeholder="e.g. 001 or custom Zoho TDS number"
            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono font-bold text-purple-700 focus:outline-none focus:ring-1 focus:ring-purple-600 bg-white"
          />
        </div>

        {/* Available TDS Credit Section */}
        {availableCredit > 0 && (
          <div className="bg-purple-50/70 border border-purple-200 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-purple-700" />
                <span className="font-bold text-xs text-purple-950">
                  Available TDS Credit: {formatINR(availableCredit)}
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useCredit}
                  onChange={(e) => handleUseCreditToggle(e.target.checked)}
                  className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500"
                />
                <span className="text-xs font-semibold text-purple-900">Apply TDS Credit</span>
              </label>
            </div>

            {useCredit && (
              <div className="mt-2 text-[11px] text-purple-800 border-t border-purple-200/80 pt-2 space-y-1">
                <div>
                  Applying <span className="font-bold">{formatINR(creditToApply)}</span> from existing customer TDS Credit.
                </div>
                <div className="flex justify-between font-medium">
                  <span>New Customer TDS Credit Balance:</span>
                  <span className="font-bold font-mono text-purple-950">
                    {formatINR(availableCredit - creditToApply)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TDS Amount Box */}
        <div
          className={`p-3 rounded-lg border transition ${
            useCredit && cashNeeded === 0
              ? 'bg-slate-100 border-slate-300'
              : 'bg-amber-50/40 border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-[11px] font-bold text-slate-800">
              TDS Amount Deposited (₹) <span className="text-red-500">*</span>
            </label>
            {useCredit && cashNeeded === 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                <CheckCircle2 className="w-3 h-3 text-purple-700" />
                Locked: 100% Settled via TDS Credit
              </span>
            )}
          </div>

          <div className="relative">
            <span
              className={`absolute left-3 top-2.5 font-bold text-sm ${
                useCredit && cashNeeded === 0 ? 'text-slate-400' : 'text-amber-700'
              }`}
            >
              ₹
            </span>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={tdsAmount}
              onChange={(e) => setTdsAmount(e.target.value)}
              disabled={useCredit && cashNeeded === 0}
              className={`w-full pl-7 pr-3 py-2 border rounded-lg text-sm font-mono font-bold focus:outline-none focus:ring-2 ${
                useCredit && cashNeeded === 0
                  ? 'border-slate-300 bg-slate-200/60 text-slate-500 cursor-not-allowed select-none'
                  : 'border-slate-300 bg-white text-slate-900 focus:ring-amber-500'
              }`}
            />
          </div>

          <div className="mt-1.5 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-1">
            <span>
              {useCredit && cashNeeded === 0 ? (
                <span className="text-purple-800 font-medium">
                  Covered completely by {formatINR(creditToApply)} TDS credit. Fresh deposit is ₹0 (box locked).
                </span>
              ) : selectedInv ? (
                <>
                  TDS due for #{selectedInv.invoice_number} is{' '}
                  <span className="font-semibold text-slate-700">{formatINR(invTdsOutstanding)}</span>. Customer can pay less or excess.
                </>
              ) : (
                'Enter TDS deduction amount.'
              )}
            </span>
          </div>

          {/* Live Excess TDS Notice */}
          {liveExcessPaise > 0 && (
            <div className="mt-2.5 p-2 rounded bg-purple-50 border border-purple-200 text-purple-900 text-[11px]">
              <div className="flex items-center justify-between font-bold">
                <span>Surplus / Excess TDS:</span>
                <span className="font-mono text-purple-700">{formatINR(liveExcessPaise)}</span>
              </div>
              <p className="text-[10px] text-purple-700 mt-0.5">
                Will be saved automatically as customer TDS Credit for future dues with this owner.
              </p>
            </div>
          )}
        </div>

        {/* Lifecycle Explanation Note */}
        <div className="p-2.5 rounded bg-blue-50 border border-blue-200 text-blue-900 text-[11px] space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <Calculator className="w-3.5 h-3.5 text-blue-700" />
            3-Stage TDS Lifecycle
          </div>
          <p className="text-[10px] text-blue-700">
            Recording this TDS enters <strong>Stage 1 (Pending)</strong>. You can later mark it as <strong>Stage 2 (Reflected)</strong>. The invoice will only mark as Paid once the official <strong>Form 16A Certificate Number</strong> is recorded in Stage 3!
          </p>
        </div>

        {/* Description / Remarks */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Description / Remarks</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. TDS 31.2% deducted for Nov 2026 rent"
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <Button variant="outline" size="sm" type="button" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" loading={submitting}>
            Record TDS
          </Button>
        </div>
      </form>
    </Modal>
  );
};
