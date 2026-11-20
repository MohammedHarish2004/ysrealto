import React, { useState, useEffect } from 'react';
import {
  X,
  FilePlus,
  Plus,
  Trash2,
  ShieldCheck,
  Building2,
  User,
  Lock,
} from 'lucide-react';
import { invoiceService, lineItemService } from '../../services/api';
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

const formatItemTitleWithMonth = (baseName, monthStr) => {
  if (!baseName) return '';
  if (!monthStr || !monthStr.includes('-')) return baseName;
  const [y, m] = monthStr.split('-');
  const date = new Date(Number(y), Number(m) - 1, 1);
  const monthName = date.toLocaleString('en-US', { month: 'long' });
  const yearNum = date.getFullYear();

  // Strip existing "of <Month> <Year>" suffix if re-formatting
  const cleaned = baseName.replace(/\s+of\s+[A-Za-z]+\s+\d{4}$/i, '');
  return `${cleaned} of ${monthName} ${yearNum}`;
};

export const CreateInvoiceModal = ({
  isOpen,
  onClose,
  onSuccess,
  customers = [],
  owners = [],
  tokenConnected = false,
}) => {
  const toast = useToast();

  const [customerId, setCustomerId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [billingMonth, setBillingMonth] = useState(getCurrentMonthStr());
  const [invoiceDate, setInvoiceDate] = useState(getTodayDateStr());
  const [dueDate, setDueDate] = useState(() => getDefaultDueDateForMonth(getCurrentMonthStr()));
  const [periodFrom, setPeriodFrom] = useState('');
  const [periodTo, setPeriodTo] = useState('');
  const [applySignature, setApplySignature] = useState(true);

  const [masterLineItems, setMasterLineItems] = useState([]);
  const [items, setItems] = useState([
    { line_item_id: '', item_name: '', description: '', amount: '' },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState('');
  const [customInvoiceNumber, setCustomInvoiceNumber] = useState('');
  const [loadingNextNumber, setLoadingNextNumber] = useState(false);

  useEffect(() => {
    if (nextInvoiceNumber) {
      setCustomInvoiceNumber(nextInvoiceNumber);
    }
  }, [nextInvoiceNumber]);

  // Fetch master line items
  useEffect(() => {
    if (isOpen) {
      lineItemService
        .getAll({ is_active: 1 })
        .then((res) => {
          if (res?.success && Array.isArray(res.data)) {
            setMasterLineItems(res.data);
            if (res.data.length > 0 && items[0]?.line_item_id === '') {
              const curMonth = getCurrentMonthStr();
              setItems([
                {
                  line_item_id: String(res.data[0].id),
                  item_name: formatItemTitleWithMonth(res.data[0].name, curMonth),
                  description: res.data[0].description || '',
                  amount: '',
                },
              ]);
            }
          }
        })
        .catch((err) => {
          console.error('Error loading master line items:', err);
        });

      // Reset dates
      const curMonth = getCurrentMonthStr();
      const curPeriod = getPeriodDatesForMonth(curMonth);
      const curToday = getTodayDateStr();
      setBillingMonth(curMonth);
      setInvoiceDate(curToday);
      setDueDate(getDefaultDueDateForMonth(curMonth));
      setPeriodFrom(curPeriod.from);
      setPeriodTo(curPeriod.to);
      setApplySignature(tokenConnected);
    }
  }, [isOpen, tokenConnected]);

  // Fetch next sequential invoice number whenever owner changes
  useEffect(() => {
    if (isOpen && ownerId) {
      setLoadingNextNumber(true);
      invoiceService
        .getNextNumber(ownerId)
        .then((res) => {
          if (res?.success && res.data?.invoice_number) {
            setNextInvoiceNumber(res.data.invoice_number);
          }
        })
        .catch((err) => {
          console.error('Error fetching next invoice number:', err);
          const owner = owners.find((o) => String(o.id) === String(ownerId));
          if (owner) setNextInvoiceNumber(`...${owner.invoice_suffix}`);
        })
        .finally(() => {
          setLoadingNextNumber(false);
        });
    } else {
      setNextInvoiceNumber('');
    }
  }, [isOpen, ownerId, owners]);

  const handleMonthChange = (newMonth) => {
    setBillingMonth(newMonth);
    const period = getPeriodDatesForMonth(newMonth);
    if (period.from && period.to) {
      setPeriodFrom(period.from);
      setPeriodTo(period.to);
    }
    setDueDate(getDefaultDueDateForMonth(newMonth));

    // Automatically update line item names with new month & year
    setItems((prev) =>
      prev.map((itm) => {
        if (!itm.item_name) return itm;
        return {
          ...itm,
          item_name: formatItemTitleWithMonth(itm.item_name, newMonth),
        };
      })
    );
  };

  const handleMasterItemSelect = (index, masterId) => {
    const selectedMaster = masterLineItems.find((mi) => String(mi.id) === String(masterId));
    setItems((prev) => {
      const updated = [...prev];
      if (selectedMaster) {
        updated[index] = {
          ...updated[index],
          line_item_id: selectedMaster.id,
          item_name: formatItemTitleWithMonth(selectedMaster.name, billingMonth),
          description: selectedMaster.description || '',
        };
      } else {
        updated[index] = {
          ...updated[index],
          line_item_id: '',
          item_name: '',
          description: '',
        };
      }
      return updated;
    });
  };

  const handleItemNameChange = (index, name) => {
    setItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], item_name: name };
      return updated;
    });
  };

  const handleItemAmountChange = (index, amount) => {
    setItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], amount };
      return updated;
    });
  };

  const handleAddItem = () => {
    const firstMaster = masterLineItems[0];
    setItems((prev) => [
      ...prev,
      {
        line_item_id: firstMaster ? firstMaster.id : '',
        item_name: firstMaster ? formatItemTitleWithMonth(firstMaster.name, billingMonth) : '',
        description: firstMaster ? firstMaster.description || '' : '',
        amount: '',
      },
    ]);
  };

  const handleRemoveItem = (index) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const totalPaise = items.reduce((sum, itm) => {
    const val = parseFloat(itm.amount) || 0;
    return sum + Math.round(val * 100);
  }, 0);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!customerId) {
      toast.error('Please select a customer / tenant');
      return;
    }
    if (!ownerId) {
      toast.error('Please select an owner');
      return;
    }
    if (!billingMonth) {
      toast.error('Please select a billing month');
      return;
    }

    const validItems = items.filter((itm) => (parseFloat(itm.amount) || 0) > 0);
    if (validItems.length === 0) {
      toast.error('Please enter an amount greater than 0 for at least one line item');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        invoice_number: customInvoiceNumber?.trim() || undefined,
        customer_id: Number(customerId),
        owner_id: Number(ownerId),
        billing_month: billingMonth,
        invoice_date: invoiceDate,
        due_date: dueDate,
        period_from: periodFrom,
        period_to: periodTo,
        apply_signature: applySignature,
        items: validItems.map((itm) => ({
          line_item_id: itm.line_item_id ? Number(itm.line_item_id) : null,
          item_name: itm.item_name,
          amount: parseFloat(itm.amount),
        })),
      };

      const res = await invoiceService.createManual(payload);
      if (res?.success) {
        toast.success(res.message || 'Invoice created successfully');
        onSuccess(res.data);
        onClose();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to create invoice');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const activeCustomers = customers.filter((c) => c.is_active);
  const activeOwners = owners.filter((o) => o.is_active);

  const selectedCustomer = customers.find((c) => String(c.id) === String(customerId));
  const selectedOwner = owners.find((o) => String(o.id) === String(ownerId));

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-100 flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Pinned Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600/30 flex items-center justify-center text-blue-400">
              <FilePlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base leading-tight">Create Manual Invoice</h3>
              <p className="text-xs text-slate-300">
                Single invoice generation with custom line items & automatic owner sequencing
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="text-slate-400 hover:text-white transition p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Container */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Scrollable Body */}
          <div className="overflow-y-auto p-6 space-y-4 text-xs flex-1 min-h-0">
            {/* Customer & Owner Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-600" />
                  Select Customer (Tenant) <span className="text-rose-500">*</span>
                </label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium text-slate-800 bg-white"
                >
                  <option value="">-- Choose Tenant --</option>
                  {activeCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name} {c.trade_name ? `(${c.trade_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-blue-600" />
                  Select Owner <span className="text-rose-500">*</span>
                </label>
                <select
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium text-slate-800 bg-white"
                >
                  <option value="">-- Choose Co-Owner --</option>
                  {activeOwners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.invoice_suffix})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Invoice Number (Editable for Zoho Migration) */}
            <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-3">
              <div className="mb-1.5">
                <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                  Invoice Number <span className="text-slate-400 font-normal lowercase">(auto-sequenced or custom Zoho number)</span>
                </label>
                <p className="text-[10px] text-slate-400">
                  {loadingNextNumber
                    ? 'Calculating next sequence...'
                    : 'Auto-populated with the next sequence. You can freely edit this to match your old Zoho invoice number.'}
                </p>
              </div>
              <input
                type="text"
                value={customInvoiceNumber}
                onChange={(e) => setCustomInvoiceNumber(e.target.value)}
                placeholder={nextInvoiceNumber || 'e.g. 301P or Zoho Invoice No'}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono font-bold text-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600 shadow-2xs"
              />
            </div>

            {/* Billing Month, Invoice Date & Due Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Billing Month <span className="text-rose-500">*</span>
                </label>
                <input
                  type="month"
                  value={billingMonth}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Invoice Date <span className="text-rose-500">*</span>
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
                  Due Date <span className="text-rose-500">*</span>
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

            {/* Period From & To */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Period From</label>
                <input
                  type="date"
                  value={periodFrom}
                  onChange={(e) => setPeriodFrom(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Period To</label>
                <input
                  type="date"
                  value={periodTo}
                  onChange={(e) => setPeriodTo(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
            </div>

            {/* Line Items Section */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800 text-xs">Line Items</span>
                  <span className="text-[10px] text-slate-400 block">
                    Select item from master. Name is editable; HSN/SAC description is locked to master.
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  icon={Plus}
                  onClick={handleAddItem}
                >
                  Add Item
                </Button>
              </div>

              <div className="space-y-3">
                {items.map((item, index) => (
                  <div
                    key={index}
                    className="bg-white p-3 rounded-lg border border-slate-200 space-y-2 shadow-xs"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                      {/* Master select */}
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          Master Item
                        </label>
                        <select
                          value={item.line_item_id}
                          onChange={(e) => handleMasterItemSelect(index, e.target.value)}
                          className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-600 bg-white"
                        >
                          <option value="">-- Custom / Select --</option>
                          {masterLineItems.map((mi) => (
                            <option key={mi.id} value={mi.id}>
                              {mi.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Item Name (Editable) */}
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                          Item Name (Editable) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={item.item_name}
                          onChange={(e) => handleItemNameChange(index, e.target.value)}
                          placeholder="e.g. Rent for the Month"
                          required
                          className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium text-slate-900"
                        />
                      </div>

                      {/* Amount (₹) */}
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                          Amount (₹) <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <span className="absolute left-2.5 top-1.5 text-slate-400 font-sans">₹</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.amount}
                            onChange={(e) => handleItemAmountChange(index, e.target.value)}
                            placeholder="0.00"
                            required
                            className="w-full pl-6 pr-2 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono font-medium text-slate-900"
                          />
                        </div>
                      </div>

                      {/* Delete action */}
                      <div className="sm:col-span-1 flex items-end justify-center pt-5">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(index)}
                          disabled={items.length <= 1}
                          className={`p-1.5 rounded-md transition ${
                            items.length <= 1
                              ? 'text-slate-300 cursor-not-allowed'
                              : 'text-rose-500 hover:bg-rose-50 hover:text-rose-700'
                          }`}
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Description (Locked / Read-only) */}
                    <div className="pt-1 border-t border-slate-100 flex items-center gap-2">
                      <span className="text-[10px] text-slate-400 flex items-center gap-1 shrink-0">
                        <Lock className="w-2.5 h-2.5 text-slate-400" />
                        Description (Locked to Master):
                      </span>
                      <input
                        type="text"
                        value={item.description}
                        disabled
                        readOnly
                        placeholder="HSN/SAC will be populated from master line item"
                        className="w-full px-2 py-1 text-[11px] bg-slate-50 border border-slate-200/80 rounded text-slate-500 cursor-not-allowed select-none font-mono"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Total Summary */}
              <div className="pt-2 flex items-center justify-between text-xs bg-white px-3 py-2 rounded-lg border border-slate-200">
                <span className="font-semibold text-slate-700">Invoice Total:</span>
                <span className="font-bold text-sm text-slate-900 font-mono">
                  {formatINR(totalPaise)}
                </span>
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
                    {tokenConnected
                      ? 'PROXKey USB token is connected and ready to sign.'
                      : 'Token not detected. Invoice will be generated unsigned; you can sign later.'}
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
          </div>

          {/* Pinned Footer */}
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              icon={FilePlus}
              isLoading={submitting}
              disabled={totalPaise <= 0 || !customerId || !ownerId}
            >
              Generate Invoice
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateInvoiceModal;
