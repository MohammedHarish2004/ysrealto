import React, { useState, useEffect } from 'react';
import { X, FileText, AlertCircle, ShieldCheck, Lock, RefreshCw } from 'lucide-react';
import { invoiceService } from '../../services/api';
import { Button } from '../../components/Button';
import { formatINR, getDefaultDueDateForMonth, getPeriodDatesForMonth } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

const getTodayDateStr = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getCurrentMonthStr = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

export const GenerateInvoicesModal = ({ isOpen, onClose, onSuccess, customers = [], owners = [] }) => {
  const initialMonth = getCurrentMonthStr();
  const initialPeriod = getPeriodDatesForMonth(initialMonth);
  const todayStr = getTodayDateStr();

  const [billingMonth, setBillingMonth] = useState(initialMonth);
  const [invoiceDate, setInvoiceDate] = useState(todayStr);
  const [dueDate, setDueDate] = useState(() => getDefaultDueDateForMonth(initialMonth));
  const [periodFrom, setPeriodFrom] = useState(initialPeriod.from);
  const [periodTo, setPeriodTo] = useState(initialPeriod.to);
  const [applySignature, setApplySignature] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [existingMonthCount, setExistingMonthCount] = useState(0);
  const [checkingMonth, setCheckingMonth] = useState(false);
  const [monthlyPreviewList, setMonthlyPreviewList] = useState([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [progress, setProgress] = useState({
    current: 0,
    total: 0,
    percent: 0,
    statusText: '',
    message: '',
    invoiceNumber: '',
  });

  const toast = useToast();

  useEffect(() => {
    if (isOpen) {
      const curMonth = getCurrentMonthStr();
      const curPeriod = getPeriodDatesForMonth(curMonth);
      const curToday = getTodayDateStr();
      setBillingMonth(curMonth);
      setInvoiceDate(curToday);
      setDueDate(getDefaultDueDateForMonth(curMonth));
      setPeriodFrom(curPeriod.from);
      setPeriodTo(curPeriod.to);
    }
  }, [isOpen]);

  // Check if month already has generated monthly invoices
  useEffect(() => {
    if (isOpen && billingMonth) {
      let isMounted = true;
      setCheckingMonth(true);
      invoiceService
        .getAll({ billing_month: billingMonth, generation_type: 'monthly' })
        .then((res) => {
          if (isMounted) {
            setExistingMonthCount(res?.data?.length || 0);
          }
        })
        .catch(() => {
          if (isMounted) setExistingMonthCount(0);
        })
        .finally(() => {
          if (isMounted) setCheckingMonth(false);
        });

      return () => {
        isMounted = false;
      };
    }
  }, [isOpen, billingMonth]);

  // Fetch sequential invoice numbers preview
  useEffect(() => {
    if (isOpen) {
      let isMounted = true;
      setLoadingPreview(true);
      invoiceService
        .getMonthlyPreview(billingMonth)
        .then((res) => {
          if (isMounted && res?.success && Array.isArray(res.data)) {
            setMonthlyPreviewList(res.data);
          }
        })
        .catch((err) => {
          console.error('Failed to load monthly invoice preview:', err);
        })
        .finally(() => {
          if (isMounted) setLoadingPreview(false);
        });

      return () => {
        isMounted = false;
      };
    }
  }, [isOpen, billingMonth]);

  const handleMonthChange = (newMonth) => {
    setBillingMonth(newMonth);
    const period = getPeriodDatesForMonth(newMonth);
    if (period.from && period.to) {
      setPeriodFrom(period.from);
      setPeriodTo(period.to);
    }
    setDueDate(getDefaultDueDateForMonth(newMonth));
  };

  if (!isOpen) return null;

  // Active counts
  const activeCustomers = customers.filter((c) => c.is_active);
  const activeOwners = owners.filter((o) => o.is_active);
  const totalInvoicesToGenerate = activeCustomers.length * activeOwners.length;
  const isMonthFullyGenerated = totalInvoicesToGenerate > 0 && existingMonthCount >= totalInvoicesToGenerate;
  const remainingCount = Math.max(0, totalInvoicesToGenerate - existingMonthCount);
  const estimatedTotalBillingPaise = activeCustomers.reduce(
    (sum, c) => sum + (c.total_monthly_amount_paise || 0),
    0
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const totalTarget = remainingCount > 0 ? remainingCount : totalInvoicesToGenerate;
    try {
      setSubmitting(true);
      setProgress({
        current: 0,
        total: totalTarget,
        percent: 0,
        statusText: `0 of ${totalTarget}`,
        message: `Starting invoice generation: 0 of ${totalTarget}...`,
        invoiceNumber: '',
      });

      const res = await invoiceService.generateMonthlyStream(
        {
          billing_month: billingMonth,
          invoice_date: invoiceDate,
          due_date: dueDate,
          period_from: periodFrom,
          period_to: periodTo,
          apply_signature: applySignature,
        },
        (prog) => {
          setProgress({
            current: prog.current ?? 0,
            total: prog.total || totalTarget,
            percent: prog.percent ?? 0,
            statusText: prog.statusText || `${prog.current ?? 0} of ${prog.total || totalTarget}`,
            message: prog.message || '',
            invoiceNumber: prog.invoiceNumber || '',
          });
        }
      );

      if (res && res.success) {
        toast.success(res.message || 'Monthly invoices generated successfully');
        onSuccess(res.data);
        onClose();
      }
    } catch (err) {
      console.error('Failed to generate monthly invoices:', err);
      toast.error(err.message || 'Failed to generate monthly invoices');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-100 flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Pinned Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600/30 flex items-center justify-center text-blue-400">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base leading-tight">
                Generate Monthly Invoices
              </h3>
              <p className="text-xs text-slate-300">
                Multi-owner distribution & PDF generation engine
              </p>
            </div>
          </div>
          <button onClick={onClose} type="button" className="text-slate-400 hover:text-white transition p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Container */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Scrollable Body */}
          <div className="overflow-y-auto p-6 space-y-4 text-xs flex-1 min-h-0">
            {/* Live Generation Progress & Status Bar */}
            {submitting && (
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-400 rounded-xl p-4 shadow-sm space-y-2.5 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                    <span className="font-bold text-xs text-blue-950">Generating Invoices...</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {progress.invoiceNumber && (
                      <span className="font-mono text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded border border-blue-200">
                        #{progress.invoiceNumber}
                      </span>
                    )}
                    <span className="font-mono font-bold text-xs sm:text-sm text-blue-700 bg-white px-2.5 py-0.5 rounded-md border border-blue-300 shadow-2xs">
                      {progress.statusText || `${progress.current} of ${progress.total}`}
                    </span>
                  </div>
                </div>

                {/* Progress Bar Track & Fill */}
                <div className="w-full bg-blue-200/70 rounded-full h-3 overflow-hidden p-0.5 shadow-inner">
                  <div
                    className="bg-gradient-to-r from-blue-600 to-indigo-600 h-full rounded-full transition-all duration-300 ease-out flex items-center justify-end pr-1 text-[9px] font-bold text-white shadow-sm"
                    style={{ width: `${Math.min(100, Math.max(progress.percent, 4))}%` }}
                  >
                    {progress.percent > 12 ? `${progress.percent}%` : ''}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span className="truncate max-w-[260px] sm:max-w-[320px] font-medium text-slate-700">
                    {progress.message || `Generating: ${progress.statusText || `${progress.current} of ${progress.total}`}`}
                  </span>
                  <span className="font-bold text-blue-800 font-mono">{progress.percent}%</span>
                </div>
              </div>
            )}

            {/* Pre-generation Summary Box */}
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/80 space-y-3">
              <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block">
                Generation Distribution Plan
              </span>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-white p-2.5 rounded-lg border border-slate-200/60">
                  <span className="text-[10px] text-slate-400 block">Active Tenants</span>
                  <span className="text-sm font-bold text-slate-900">{activeCustomers.length}</span>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-slate-200/60">
                  <span className="text-[10px] text-slate-400 block">Co-Owners</span>
                  <span className="text-sm font-bold text-slate-900">{activeOwners.length}</span>
                </div>
                <div className="bg-blue-50 p-2.5 rounded-lg border border-blue-200/60">
                  <span className="text-[10px] text-blue-600 block">Total Invoices</span>
                  <span className="text-sm font-bold text-blue-900">{totalInvoicesToGenerate}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-slate-500">Estimated Total Monthly Billing:</span>
                <span className="font-bold text-slate-900 font-mono">
                  {formatINR(estimatedTotalBillingPaise)}
                </span>
              </div>
            </div>

            {/* Invoice Numbers Preview (Reference Only) */}
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-slate-400" />
                  Invoice Numbers to be Generated ({totalInvoicesToGenerate})
                </span>
                <span className="text-[10px] text-slate-400 font-medium">Locked for reference</span>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1 divide-y divide-slate-200/60">
                {loadingPreview ? (
                  <div className="text-center py-3 text-slate-400 text-xs">
                    Calculating sequential invoice numbers...
                  </div>
                ) : monthlyPreviewList.length > 0 ? (
                  monthlyPreviewList.map((item) => (
                    <div key={item.customer_id} className="pt-1.5 first:pt-0 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-slate-800 truncate max-w-[140px]" title={item.customer_name}>
                        {item.customer_name}
                      </span>
                      <div className="flex items-center gap-1 font-mono font-bold text-[10px] flex-wrap justify-end">
                        {item.invoices.map((inv) => (
                          <span
                            key={inv.owner_id}
                            title={`${inv.owner_name} (${inv.invoice_number})${inv.already_exists ? ' - Already exists' : ''}`}
                            className={`px-1.5 py-0.5 rounded border shadow-2xs ${
                              inv.already_exists
                                ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                                : 'bg-white text-blue-700 border-blue-200'
                            }`}
                          >
                            {inv.invoice_number}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-2 text-slate-400 text-xs">No active customers found</div>
                )}
              </div>
            </div>

            {/* Billing Month */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Select Billing Month
              </label>
              <input
                type="month"
                value={billingMonth}
                onChange={(e) => handleMonthChange(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium text-slate-800"
              />
            </div>

            {/* Invoice Date & Due Date Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Invoice Date
                </label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
            </div>

            {/* Billing Period Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Period From
                </label>
                <input
                  type="date"
                  value={periodFrom}
                  onChange={(e) => setPeriodFrom(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Period To
                </label>
                <input
                  type="date"
                  value={periodTo}
                  onChange={(e) => setPeriodTo(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
            </div>

            {/* Digital Signature Toggle */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="font-semibold text-slate-900 block text-[11px]">
                    Digitally Sign with PROXKey USB
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Applied if USB token is plugged in. Unsigned invoices can be signed later via "Re-generate with Digital Sign".
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={applySignature}
                onChange={(e) => setApplySignature(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer"
              />
            </div>

            {/* Already Generated Warning Banner */}
            {isMonthFullyGenerated && (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200/80 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-amber-900 block text-[11px]">
                    Month Fully Generated
                  </span>
                  <span className="text-[10px] text-amber-700 block leading-relaxed">
                    All {totalInvoicesToGenerate} monthly invoices for <strong>{billingMonth}</strong> have already been generated ({existingMonthCount} invoices exist). To create an additional individual invoice, use the <strong>Create Invoice</strong> button.
                  </span>
                </div>
              </div>
            )}

            {/* Partially Generated Notice */}
            {!isMonthFullyGenerated && existingMonthCount > 0 && (
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-200/80 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-blue-900 block text-[11px]">
                    Partially Generated ({existingMonthCount} of {totalInvoicesToGenerate} exist)
                  </span>
                  <span className="text-[10px] text-blue-700 block leading-relaxed">
                    Continuing will generate the remaining {remainingCount} missing monthly invoices for <strong>{billingMonth}</strong> across all active tenant and co-owner allocations.
                  </span>
                </div>
              </div>
            )}

            {/* Duplicate Protection Notice */}
            {existingMonthCount === 0 && (
              <p className="text-[10px] text-slate-400 flex items-center gap-1.5 italic">
                <AlertCircle className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                Monthly generation validation enabled: all {totalInvoicesToGenerate} invoices will be created across {activeCustomers.length} active tenants and {activeOwners.length} co-owners.
              </p>
            )}
          </div>

          {/* Pinned Footer */}
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
            <Button variant="secondary" size="sm" type="button" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              icon={FileText}
              isLoading={submitting}
              disabled={totalInvoicesToGenerate === 0 || isMonthFullyGenerated || checkingMonth}
            >
              {submitting
                ? `Generating ${progress.statusText || `${progress.current} of ${progress.total}`}...`
                : isMonthFullyGenerated
                ? 'Already Generated'
                : existingMonthCount > 0
                ? `Generate Remaining ${remainingCount} Invoices`
                : `Generate All ${totalInvoicesToGenerate} Monthly Invoices`}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default GenerateInvoicesModal;
