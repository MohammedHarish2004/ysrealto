import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { formatINR, paiseToRupees, rupeesToPaise, formatReceiptDescription } from '../../utils/formatters';
import { receiptService, customerService, ownerService, invoiceService, settingsService } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Wallet } from 'lucide-react';

export const RecordPaymentModal = ({ isOpen, onClose, onSuccess, initialInvoice = null }) => {
  const [customers, setCustomers] = useState([]);
  const [owners, setOwners] = useState([]);
  const [unpaidInvoices, setUnpaidInvoices] = useState([]);
  const [tdsRatePct, setTdsRatePct] = useState(31.2);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [customerId, setCustomerId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState('Bank Transfer');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [description, setDescription] = useState('');
  const [amountReceived, setAmountReceived] = useState('');
  const [customReceiptNumber, setCustomReceiptNumber] = useState('');

  // Credit State
  const [availableCredit, setAvailableCredit] = useState(0);
  const [useCredit, setUseCredit] = useState(false);

  const toast = useToast();

  // Selected invoice computed figures
  const selectedInv = invoiceId
    ? unpaidInvoices.find((i) => String(i.id) === String(invoiceId)) ||
    (initialInvoice && String(initialInvoice.id) === String(invoiceId) ? initialInvoice : null)
    : null;
  const invTotal = selectedInv?.total_amount_paise || 0;
  const invTds = selectedInv ? (selectedInv.tds_amount_paise || Math.round(invTotal * (tdsRatePct / 100))) : 0;
  const alreadyPaid = selectedInv?.paid_amount_paise || 0;
  const selectedNetCashDue = selectedInv ? Math.max(0, invTotal - invTds - alreadyPaid) : 0;

  // Credit amount that can be applied
  const creditToApply = useCredit
    ? (selectedNetCashDue > 0 ? Math.min(availableCredit, selectedNetCashDue) : availableCredit)
    : 0;
  const cashNeeded = selectedNetCashDue > 0 ? Math.max(0, selectedNetCashDue - creditToApply) : 0;

  // Fetch available credits when customer or owner changes
  useEffect(() => {
    if (!customerId || !ownerId) {
      setAvailableCredit(0);
      setUseCredit(false);
      return;
    }
    const loadCredits = async () => {
      try {
        const res = await receiptService.getCustomerCredits(customerId, ownerId);
        if (res?.success) {
          const cred = res.totalCreditPaise || 0;
          setAvailableCredit(cred);
          if (cred > 0) {
            setUseCredit(true);
            if (selectedNetCashDue > 0) {
              const applied = Math.min(cred, selectedNetCashDue);
              const cashRemaining = Math.max(0, selectedNetCashDue - applied);
              setAmountReceived(String(paiseToRupees(cashRemaining)));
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
        } catch (e) {
          console.warn('Could not fetch default TDS rate from settings:', e);
        }

        const [cRes, oRes, iRes] = await Promise.all([
          customerService.getAll(),
          ownerService.getAll(),
          invoiceService.getAll(),
        ]);
        if (cRes?.success) setCustomers(cRes.data || []);
        if (oRes?.success) setOwners(oRes.data || []);

        // Filter all invoices that have remaining net cash due (unpaid or partially paid)
        const unpaid = (iRes?.data || []).filter((inv) => {
          const total = inv.total_amount_paise || 0;
          const tds = inv.tds_amount_paise || Math.round(total * tdsFraction);
          const netDue = Math.max(0, total - tds - (inv.paid_amount_paise || 0));
          return inv.status !== 'paid' && netDue > 0;
        });
        setUnpaidInvoices(unpaid);

        const tdsFraction = dynamicTdsRate / 100;

        if (initialInvoice) {
          if (initialInvoice.status === 'paid' || initialInvoice.outstanding_amount_paise === 0) {
            toast.error(`Invoice ${initialInvoice.invoice_number} is already fully paid!`);
            onClose();
            return;
          }

          setCustomerId(String(initialInvoice.customer_id || ''));
          setOwnerId(String(initialInvoice.owner_id || ''));
          setInvoiceId(String(initialInvoice.id || ''));

          // Net bank receivable calculation: total - TDS - already paid
          const initTotal = initialInvoice.total_amount_paise || 0;
          const initTds = initialInvoice.tds_amount_paise || Math.round(initTotal * tdsFraction);
          const initPaid = initialInvoice.paid_amount_paise || 0;
          const initNetCashDue = Math.max(0, initTotal - initTds - initPaid);

          // Check available customer credit immediately
          let initCred = 0;
          try {
            const cRes = await receiptService.getCustomerCredits(initialInvoice.customer_id, initialInvoice.owner_id);
            if (cRes?.success && cRes.totalCreditPaise > 0) {
              initCred = cRes.totalCreditPaise;
              setAvailableCredit(initCred);
              setUseCredit(true);
            }
          } catch (e) {
            console.warn('Could not check credits in init:', e);
          }

          const appliedInit = initCred > 0 ? Math.min(initCred, initNetCashDue) : 0;
          const cashInit = Math.max(0, initNetCashDue - appliedInit);

          setAmountReceived(String(paiseToRupees(cashInit)));
          setDescription(formatReceiptDescription(initialInvoice.item_names_concat, initialInvoice.billing_month));
        } else {
          setCustomerId('');
          setOwnerId('');
          setInvoiceId('');
          setAmountReceived('');
          setReferenceNumber('');
          setDescription('');
        }
      } catch (err) {
        console.error('Error initializing payment modal:', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isOpen, initialInvoice]);

  // Handle invoice selection
  const handleInvoiceSelect = (e) => {
    const invId = e.target.value;
    setInvoiceId(invId);
    if (invId) {
      const inv = unpaidInvoices.find((i) => String(i.id) === String(invId));
      if (inv) {
        setCustomerId(String(inv.customer_id));
        setOwnerId(String(inv.owner_id));

        const itemTotal = inv.total_amount_paise || 0;
        const itemTds = inv.tds_amount_paise || Math.round(itemTotal * (tdsRatePct / 100));
        const itemPaid = inv.paid_amount_paise || 0;
        const itemNetDue = Math.max(0, itemTotal - itemTds - itemPaid);

        const appliedCred = useCredit ? Math.min(availableCredit, itemNetDue) : 0;
        const cashToPay = Math.max(0, itemNetDue - appliedCred);

        setAmountReceived(String(paiseToRupees(cashToPay)));
        setDescription(formatReceiptDescription(inv.item_names_concat, inv.billing_month));
      }
    }
  };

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

    const cashPaise = rupeesToPaise(parseFloat(amountReceived) || 0);
    const appliedCreditPaise = useCredit ? creditToApply : 0;
    const totalPaise = cashPaise + appliedCreditPaise;

    if (totalPaise <= 0) {
      toast.error('Please enter an Amount Received or apply available Credit');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        receipt_number: customReceiptNumber.trim() || undefined,
        customer_id: parseInt(customerId, 10),
        owner_id: parseInt(ownerId, 10),
        invoice_id: invoiceId ? parseInt(invoiceId, 10) : null,
        payment_date: paymentDate,
        payment_mode: appliedCreditPaise > 0 && cashPaise === 0 ? 'Credit' : (appliedCreditPaise > 0 ? `${paymentMode} + Credit` : paymentMode),
        reference_number: referenceNumber.trim() || null,
        description: description.trim() || null,
        total_settlement_paise: totalPaise,
        amount_received_paise: cashPaise,
        credit_applied_paise: appliedCreditPaise,
        tds_rate_pct: 0,
        tds_amount_paise: 0,
      };

      const res = await receiptService.create(payload);
      if (res && res.success) {
        toast.success(res.message || 'Payment Receipt recorded successfully!');
        if (onSuccess) onSuccess(res.data);
        onClose();
      } else {
        toast.error(res?.message || 'Failed to record receipt');
      }
    } catch (err) {
      console.error('Error creating receipt:', err);
      toast.error(err.message || 'Error recording payment receipt');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Record Payment Receipt" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Link to Invoice (Optional) */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Link to Outstanding Invoice (Optional — Leave empty for Advance Payment)
          </label>
          <select
            value={invoiceId}
            onChange={handleInvoiceSelect}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
          >
            <option value="">-- No linked invoice (Direct / Advance Receipt) --</option>
            {unpaidInvoices.map((inv) => {
              const total = inv.total_amount_paise || 0;
              const tds = inv.tds_amount_paise || Math.round(total * (tdsRatePct / 100));
              const netCash = Math.max(0, total - tds - (inv.paid_amount_paise || 0));
              return (
                <option key={inv.id} value={inv.id}>
                  {inv.invoice_number} • Net Receivable: {formatINR(netCash)} (Total: {formatINR(total)})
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

        {/* Payment Details */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Payment Date</label>
            <input
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              required
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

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

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Transaction Ref / UTR</label>
            <input
              type="text"
              placeholder="e.g. UTR123456789"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>
        </div>

        {/* Receipt Number (Optional / Custom Zoho Number) */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
          <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
            Receipt Number <span className="text-slate-400 font-normal lowercase">(optional - leave blank to auto-sequence or enter Zoho receipt #)</span>
          </label>
          <input
            type="text"
            value={customReceiptNumber}
            onChange={(e) => setCustomReceiptNumber(e.target.value)}
            placeholder="e.g. 301H or custom Zoho receipt number"
            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono font-bold text-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-600 bg-white"
          />
        </div>

        {/* Invoice Breakdown or Advance Notice */}
        {invoiceId && (() => {
          const selectedInv = unpaidInvoices.find((i) => String(i.id) === String(invoiceId));
          if (!selectedInv) return null;
          const total = selectedInv.total_amount_paise || 0;
          const tds = selectedInv.tds_amount_paise || Math.round(total * (tdsRatePct / 100));
          const alreadyPaid = selectedInv.paid_amount_paise || 0;
          const netCash = Math.max(0, total - tds - alreadyPaid);

          return (
            <div className="bg-blue-50/80 border border-blue-200 rounded-lg p-3 space-y-1.5 text-xs">
              <div className="font-semibold text-blue-950 flex items-center justify-between">
                <span>Invoice #{selectedInv.invoice_number} Dues Breakdown</span>
                <span className="text-[10px] text-blue-700 bg-blue-100 border border-blue-300 px-2 py-0.5 rounded font-medium">
                  TDS on Invoice, not on Receipt
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-blue-200/60 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Total Invoiced:</span>
                  <span className="font-semibold text-slate-800">{formatINR(total)}</span>
                </div>
                <div>
                  <span className="text-amber-800 block">Less: TDS ({tdsRatePct}%):</span>
                  <span className="font-semibold text-amber-900">- {formatINR(tds)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Current Outstanding:</span>
                  <span className="font-bold text-amber-900">{formatINR(netCash)}</span>
                </div>
                <div>
                  <span className="text-emerald-700 block">Net Bank Receivable:</span>
                  <span className="font-bold text-emerald-800">{formatINR(netCash)}</span>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 italic pt-0.5">
                TDS ({formatINR(tds)}) is registered under Invoice #{selectedInv.invoice_number} in the TDS Tracking page.
              </p>
            </div>
          );
        })()}

        {!invoiceId && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-950 space-y-1">
            <span className="font-bold block">Direct / Advance Payment Receipt</span>
            <p className="text-[11px] text-amber-800">
              No invoice linked. This receipt records pure incoming advance money directly into your bank account. Under tax laws, advances have zero TDS. You can link this receipt to future invoices later.
            </p>
          </div>
        )}

        {/* Available Credit Section */}
        {availableCredit > 0 && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-950 flex items-center gap-1.5 text-xs">
                <Wallet className="w-4 h-4 text-emerald-600" />
                Available Credit: {formatINR(availableCredit)}
              </span>
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-emerald-900 bg-white border border-emerald-300 px-2.5 py-1 rounded-md shadow-2xs">
                <input
                  type="checkbox"
                  checked={useCredit}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setUseCredit(checked);
                    if (checked) {
                      const cred = selectedNetCashDue > 0 ? Math.min(availableCredit, selectedNetCashDue) : availableCredit;
                      const freshNeeded = selectedNetCashDue > 0 ? Math.max(0, selectedNetCashDue - cred) : 0;
                      setAmountReceived(String(paiseToRupees(freshNeeded)));
                    } else {
                      setAmountReceived(String(paiseToRupees(selectedNetCashDue)));
                    }
                  }}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                />
                <span>Apply Credit</span>
              </label>
            </div>
            {useCredit && (
              <div className="pt-2 border-t border-emerald-200 text-[11px] text-emerald-800 space-y-1">
                <p>
                  Applying <strong>{formatINR(creditToApply)}</strong> from existing customer Credit.
                  This money was already received in the bank previously, so bank inflow will <strong>not</strong> be double counted.
                </p>
                <div className="flex items-center justify-between font-bold text-emerald-950 pt-1">
                  <span>New Customer Credit Balance:</span>
                  <span className="text-emerald-700">{formatINR(Math.max(0, availableCredit - creditToApply))}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Amount Received */}
        <div className={`border rounded-lg p-3.5 space-y-2 transition ${
          useCredit && cashNeeded === 0
            ? 'bg-slate-100/80 border-slate-300'
            : 'bg-emerald-50/50 border border-emerald-200'
        }`}>
          <div className="flex items-center justify-between">
            <label className={`block text-[11px] font-bold ${
              useCredit && cashNeeded === 0 ? 'text-slate-600' : 'text-emerald-950'
            }`}>
              Amount Received into Bank (₹) {(!useCredit || creditToApply === 0) && <span className="text-red-500">*</span>}
            </label>
            {useCredit && cashNeeded === 0 && (
              <span className="text-[10px] font-bold text-purple-700 bg-purple-100/90 border border-purple-200 px-2 py-0.5 rounded-full">
                Locked: 100% Settled via Credit
              </span>
            )}
          </div>
          <div className="relative">
            <span className={`absolute left-3 top-2.5 font-bold text-sm ${
              useCredit && cashNeeded === 0 ? 'text-slate-400' : 'text-emerald-600'
            }`}>₹</span>
            <input
              type="number"
              step="0.01"
              placeholder="e.g. 6880.00"
              value={amountReceived}
              onChange={(e) => setAmountReceived(e.target.value)}
              disabled={useCredit && cashNeeded === 0}
              required={!useCredit || creditToApply === 0}
              className={`w-full pl-7 pr-3 py-2 border rounded-lg text-sm font-bold focus:outline-none ${
                useCredit && cashNeeded === 0
                  ? 'border-slate-300 bg-slate-200/60 text-slate-500 cursor-not-allowed select-none'
                  : 'border-emerald-300 rounded-lg text-emerald-900 bg-white focus:ring-2 focus:ring-emerald-500'
              }`}
            />
          </div>
          <span className="text-[10px] text-slate-500 block">
            {invoiceId
              ? (useCredit && creditToApply > 0
                  ? (cashNeeded === 0
                      ? `Covered completely by ${formatINR(creditToApply)} credit. Fresh bank deposit is ₹0 (box locked).`
                      : `Net cash to receive after applying ${formatINR(creditToApply)} credit.`)
                  : `Defaults to the net amount due after deducting ${tdsRatePct}% TDS.`)
              : (useCredit && creditToApply > 0 ? `Using ${formatINR(creditToApply)} from credit. Enter additional fresh bank money if received.` : 'Enter the full advance amount received.')}
          </span>
        </div>

        {/* Excess Amount Notice if user enters more than net receivable */}
        {invoiceId && (() => {
          const selectedInv = unpaidInvoices.find((i) => String(i.id) === String(invoiceId));
          if (!selectedInv) return null;
          const total = selectedInv.total_amount_paise || 0;
          const tds = selectedInv.tds_amount_paise || Math.round(total * (tdsRatePct / 100));
          const alreadyPaid = selectedInv.paid_amount_paise || 0;
          const netCashPaise = Math.max(0, total - tds - alreadyPaid);
          const enteredPaise = rupeesToPaise(parseFloat(amountReceived) || 0);

          if (enteredPaise > netCashPaise) {
            const excessPaise = enteredPaise - netCashPaise;
            return (
              <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 space-y-1 text-xs">
                <span className="font-bold text-amber-900 block">
                  Excess Payment Detected: {formatINR(excessPaise)}
                </span>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  The invoice will be fully settled with <strong>{formatINR(netCashPaise)}</strong> (68.8% net cash + {formatINR(tds)} TDS).
                  The remaining <strong>{formatINR(excessPaise)}</strong> will be credited directly to the customer's <strong>Credit</strong> account with <strong>0% TDS</strong> for future dues.
                </p>
              </div>
            );
          }
          return null;
        })()}

        {/* Description / Remarks */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Description / Remarks</label>
          <input
            type="text"
            placeholder="e.g. Rent for November 2026 or Advance Deposit"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <Button variant="outline" size="sm" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" isLoading={submitting}>
            Record Payment Receipt
          </Button>
        </div>
      </form>
    </Modal>
  );
};
