import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileText,
  Plus,
  Search,
  Download,
  Eye,
  Trash2,
  CheckCircle2,
  Building2,
  Mail,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Link2,
  Wallet,
  Edit2,
} from 'lucide-react';
import { receiptService, customerService, ownerService } from '../../services/api';
import { Card, CardBody } from '../../components/Card';
import { TaxYearFilter } from '../../components/TaxYearFilter';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { StatCard } from '../../components/StatCard';
import { EmptyState } from '../../components/EmptyState';
import { TableSkeleton } from '../../components/Loader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Pagination } from '../../components/Pagination';
import { formatINR, formatDate } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { RecordPaymentModal } from './RecordPaymentModal';
import { EditReceiptModal } from './EditReceiptModal';
import { ReceiptDetailModal } from './ReceiptDetailModal';
import { BulkReceiptEmailModal } from './BulkReceiptEmailModal';
import { SendReceiptEmailModal } from './SendReceiptEmailModal';
import { LinkReceiptInvoiceModal } from './LinkReceiptInvoiceModal';

export const ReceiptsList = () => {
  const [receipts, setReceipts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [owners, setOwners] = useState([]);
  const [emailReceipt, setEmailReceipt] = useState(null);
  const [stats, setStats] = useState({
    totalReceipts: 0,
    totalSettlementPaise: 0,
    totalReceivedPaise: 0,
    totalCreditsAppliedPaise: 0,
    activeCreditsPaise: 0,
    totalTdsPaise: 0,
  });
  const [loading, setLoading] = useState(true);

  // Tab State: 'bank' (Bank Receipts) vs 'credit' (Credit Settlements)
  const [activeTab, setActiveTab] = useState('bank');

  // Bank Receipts Filters & Search
  const [bankSearch, setBankSearch] = useState('');
  const [bankCustomerFilter, setBankCustomerFilter] = useState('');
  const [bankOwnerFilter, setBankOwnerFilter] = useState('');
  const [bankDateFrom, setBankDateFrom] = useState('');
  const [bankDateTo, setBankDateTo] = useState('');
  const [bankTaxYearFilter, setBankTaxYearFilter] = useState({ year: 2026, quarter: '' });

  // Credit Settlements Filters & Search
  const [creditSearch, setCreditSearch] = useState('');
  const [creditCustomerFilter, setCreditCustomerFilter] = useState('');
  const [creditOwnerFilter, setCreditOwnerFilter] = useState('');
  const [creditDateFrom, setCreditDateFrom] = useState('');
  const [creditDateTo, setCreditDateTo] = useState('');
  const [creditTaxYearFilter, setCreditTaxYearFilter] = useState({ year: 2026, quarter: '' });

  // Selection (For Bank Receipts bulk email)
  const [selectedIds, setSelectedIds] = useState(new Set());

  // Sorting
  const [sortConfig, setSortConfig] = useState({
    key: 'id',
    direction: 'desc', // Latest created receipt first
  });

  // Pagination
  const [bankPage, setBankPage] = useState(1);
  const [bankLimit, setBankLimit] = useState(25);
  const [creditPage, setCreditPage] = useState(1);
  const [creditLimit, setCreditLimit] = useState(25);

  useEffect(() => {
    setBankPage(1);
  }, [bankSearch, bankCustomerFilter, bankOwnerFilter, bankDateFrom, bankDateTo]);

  useEffect(() => {
    setCreditPage(1);
  }, [creditSearch, creditCustomerFilter, creditOwnerFilter, creditDateFrom, creditDateTo]);

  // Modals
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [editingReceipt, setEditingReceipt] = useState(null);
  const [linkingReceipt, setLinkingReceipt] = useState(null);
  const [isBulkEmailOpen, setIsBulkEmailOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    title: '',
    message: '',
    receiptId: null,
  });

  const toast = useToast();

  // Load masters once on mount
  useEffect(() => {
    const loadMasters = async () => {
      try {
        const [cRes, oRes] = await Promise.all([
          customerService.getAll(),
          ownerService.getAll(),
        ]);
        if (cRes?.success) setCustomers(cRes.data || []);
        if (oRes?.success) setOwners(oRes.data || []);
      } catch (err) {
        console.error('Error loading masters for receipts:', err);
      }
    };
    loadMasters();
  }, []);

  const fetchReceipts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await receiptService.getAll({});
      if (res && res.success) {
        setReceipts(res.data || []);
        if (res.stats) setStats(res.stats);
      }
    } catch (err) {
      console.error('Error fetching receipts:', err);
      toast.error(err.message || 'Failed to fetch receipts');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchReceipts();
  }, [fetchReceipts]);

  // Sorting Handler
  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  const isCreditRecord = (r) =>
    r.payment_mode === 'Credit' ||
    String(r.receipt_number || '').startsWith('CR-') ||
    (r.amount_received_paise === 0 && r.credit_applied_paise > 0);

  // Split all receipts into bank receipts and credit settlements
  const allBankReceipts = useMemo(() => receipts.filter((r) => !isCreditRecord(r)), [receipts]);
  const allCreditReceipts = useMemo(() => receipts.filter(isCreditRecord), [receipts]);

  // Filter Bank Receipts
  const filteredBankReceipts = useMemo(() => {
    return allBankReceipts.filter((r) => {
      if (bankCustomerFilter && String(r.customer_id) !== String(bankCustomerFilter)) return false;
      if (bankOwnerFilter && String(r.owner_id) !== String(bankOwnerFilter)) return false;
      if (bankDateFrom && r.payment_date < bankDateFrom) return false;
      if (bankDateTo && r.payment_date > bankDateTo) return false;
      if (bankSearch && bankSearch.trim()) {
        const q = bankSearch.trim().toLowerCase();
        const num = (r.receipt_number || '').toLowerCase();
        const cust = (r.customer_name || '').toLowerCase();
        const owner = (r.owner_name || '').toLowerCase();
        const inv = (r.invoice_number || '').toLowerCase();
        const ref = (r.reference_number || '').toLowerCase();
        if (!num.includes(q) && !cust.includes(q) && !owner.includes(q) && !inv.includes(q) && !ref.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allBankReceipts, bankCustomerFilter, bankOwnerFilter, bankDateFrom, bankDateTo, bankSearch]);

  // Filter Credit Settlements
  const filteredCreditReceipts = useMemo(() => {
    return allCreditReceipts.filter((r) => {
      if (creditCustomerFilter && String(r.customer_id) !== String(creditCustomerFilter)) return false;
      if (creditOwnerFilter && String(r.owner_id) !== String(creditOwnerFilter)) return false;
      if (creditDateFrom && r.payment_date < creditDateFrom) return false;
      if (creditDateTo && r.payment_date > creditDateTo) return false;
      if (creditSearch && creditSearch.trim()) {
        const q = creditSearch.trim().toLowerCase();
        const num = (r.receipt_number || '').toLowerCase();
        const cust = (r.customer_name || '').toLowerCase();
        const owner = (r.owner_name || '').toLowerCase();
        const inv = (r.invoice_number || '').toLowerCase();
        if (!num.includes(q) && !cust.includes(q) && !owner.includes(q) && !inv.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allCreditReceipts, creditCustomerFilter, creditOwnerFilter, creditDateFrom, creditDateTo, creditSearch]);

  const parseNumberAndSuffix = (str) => {
    const match = String(str || '').match(/^(\d+)(.*)$/);
    if (match) {
      return { num: parseInt(match[1], 10), suffix: match[2] || '' };
    }
    return { num: 0, suffix: String(str || '') };
  };

  const sortItems = (items) => {
    const list = [...items];
    if (!sortConfig.key) return list;

    return list.sort((a, b) => {
      if (sortConfig.key === 'id') {
        const idA = Number(a.id || 0);
        const idB = Number(b.id || 0);
        return sortConfig.direction === 'asc' ? idA - idB : idB - idA;
      }

      if (sortConfig.key === 'receipt_number') {
        const rA = parseNumberAndSuffix(a.receipt_number);
        const rB = parseNumberAndSuffix(b.receipt_number);
        if (rA.num !== rB.num) {
          return sortConfig.direction === 'asc' ? rA.num - rB.num : rB.num - rA.num;
        }
        if (rA.suffix !== rB.suffix) {
          return sortConfig.direction === 'asc'
            ? rA.suffix.localeCompare(rB.suffix)
            : rB.suffix.localeCompare(rA.suffix);
        }
        return Number(b.id || 0) - Number(a.id || 0);
      }

      if (sortConfig.key === 'payment_date') {
        const dateA = new Date(a.payment_date || 0).getTime();
        const dateB = new Date(b.payment_date || 0).getTime();
        if (dateA !== dateB) {
          return sortConfig.direction === 'asc' ? dateA - dateB : dateB - dateA;
        }
        return Number(b.id || 0) - Number(a.id || 0);
      }

      let aVal = a[sortConfig.key];
      let bVal = b[sortConfig.key];
      if (aVal === undefined || aVal === null) aVal = '';
      if (bVal === undefined || bVal === null) bVal = '';

      if (typeof aVal === 'string') {
        if (aVal !== bVal) {
          return sortConfig.direction === 'asc'
            ? aVal.localeCompare(bVal, undefined, { numeric: true })
            : bVal.localeCompare(aVal, undefined, { numeric: true });
        }
        return Number(b.id || 0) - Number(a.id || 0);
      }

      if (aVal !== bVal) {
        return sortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal;
      }
      return Number(b.id || 0) - Number(a.id || 0);
    });
  };

  const sortedBankReceipts = useMemo(() => sortItems(filteredBankReceipts), [filteredBankReceipts, sortConfig]);
  const sortedCreditReceipts = useMemo(() => sortItems(filteredCreditReceipts), [filteredCreditReceipts, sortConfig]);

  const bankTotals = useMemo(() => {
    let totalReceivedPaise = 0;
    const tenantSet = new Set();
    const ownerSet = new Set();

    sortedBankReceipts.forEach((r) => {
      totalReceivedPaise += r.amount_received_paise || 0;
      if (r.customer_id) tenantSet.add(r.customer_id);
      else if (r.customer_name) tenantSet.add(r.customer_name);

      if (r.owner_id) ownerSet.add(r.owner_id);
      else if (r.owner_name) ownerSet.add(r.owner_name);
    });

    return {
      totalReceivedPaise,
      tenantCount: tenantSet.size,
      ownerCount: ownerSet.size,
      receiptCount: sortedBankReceipts.length,
    };
  }, [sortedBankReceipts]);

  const creditTotals = useMemo(() => {
    let totalAppliedPaise = 0;
    const tenantSet = new Set();
    const ownerSet = new Set();

    sortedCreditReceipts.forEach((r) => {
      totalAppliedPaise += r.credit_applied_paise || r.total_settlement_paise || 0;
      if (r.customer_id) tenantSet.add(r.customer_id);
      else if (r.customer_name) tenantSet.add(r.customer_name);

      if (r.owner_id) ownerSet.add(r.owner_id);
      else if (r.owner_name) ownerSet.add(r.owner_name);
    });

    return {
      totalAppliedPaise,
      tenantCount: tenantSet.size,
      ownerCount: ownerSet.size,
      settlementCount: sortedCreditReceipts.length,
    };
  }, [sortedCreditReceipts]);

  // Bulk selection tracking for Bank Receipts
  const selectedList = useMemo(() => {
    return filteredBankReceipts.filter((r) => selectedIds.has(r.id));
  }, [filteredBankReceipts, selectedIds]);

  const uniqueCustomerIds = useMemo(() => {
    return new Set(selectedList.map((r) => r.customer_id));
  }, [selectedList]);

  const isSingleTenant = uniqueCustomerIds.size === 1 && selectedList.length > 0;
  const focusedCustomerId = isSingleTenant ? selectedList[0].customer_id : null;
  const focusedCustomerName = isSingleTenant && selectedList.length > 0 ? selectedList[0].customer_name : '';

  // Filter displayed receipts when a single tenant is selected (matching Invoices behavior)
  const displayedBankReceipts = useMemo(() => {
    if (focusedCustomerId) {
      return sortedBankReceipts.filter((r) => r.customer_id === focusedCustomerId);
    }
    return sortedBankReceipts;
  }, [sortedBankReceipts, focusedCustomerId]);

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(new Set(displayedBankReceipts.map((r) => r.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectOne = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDeleteReceipt = (receipt) => {
    const isCredit = isCreditRecord(receipt);
    setDeleteConfirm({
      isOpen: true,
      title: isCredit ? 'Delete Credit Settlement' : 'Delete Payment Receipt',
      message: isCredit
        ? `Are you sure you want to delete Credit Settlement ${receipt.receipt_number}? The applied credit (${formatINR(receipt.credit_applied_paise)}) will be restored to the tenant, and linked invoice dues will be reset.`
        : `Are you sure you want to delete receipt ${receipt.receipt_number}? Linked invoice balances and TDS records will be rolled back.`,
      receiptId: receipt.id,
    });
  };

  const confirmDelete = async () => {
    try {
      const res = await receiptService.delete(deleteConfirm.receiptId);
      if (res && res.success) {
        toast.success(res.message || 'Record deleted successfully');
        fetchReceipts();
      } else {
        toast.error(res?.message || 'Failed to delete record');
      }
    } catch (err) {
      toast.error(err.message || 'Error deleting record');
    } finally {
      setDeleteConfirm({ isOpen: false, title: '', message: '', receiptId: null });
    }
  };

  const getSortIcon = (key) => {
    if (sortConfig.key !== key) return <ArrowUpDown className="w-3 h-3 text-slate-400" />;
    return sortConfig.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-blue-600" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-600" />
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Payments & Receipts</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage incoming bank payments and track customer credit adjustments
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'bank' && selectedIds.size > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md">
                {selectedIds.size} selected
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedIds(new Set())}
              >
                Clear
              </Button>
              {isSingleTenant ? (
                <Button
                  variant="primary"
                  size="sm"
                  icon={Mail}
                  onClick={() => setIsBulkEmailOpen(true)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  Send Email ({selectedIds.size})
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  icon={Mail}
                  disabled={true}
                  className="opacity-50 cursor-not-allowed text-slate-400 border-slate-300"
                  title="Bulk email is blocked when multiple companies are selected. Please select one customer to send email."
                >
                  Send Email (Blocked)
                </Button>
              )}
            </div>
          )}

          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => setIsRecordModalOpen(true)}
          >
            Record Payment Receipt
          </Button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Receipts"
          value={allBankReceipts.length}
          icon={FileText}
          variant="blue"
          subtitle={`${allCreditReceipts.length} Credit Settlements recorded`}
        />
        <StatCard
          title="Total Bank Inflow"
          value={formatINR(stats.totalReceivedPaise)}
          icon={CheckCircle2}
          variant="green"
          subtitle="Actual bank amount"
        />
        <StatCard
          title="Customer Bank Credits"
          value={formatINR(stats.activeCreditsPaise || 0)}
          icon={Wallet}
          variant="amber"
          subtitle="Available for future dues (0% TDS)"
        />
      </div>

      {/* Separate Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => {
            setActiveTab('bank');
            setSelectedIds(new Set());
          }}
          className={`flex items-center gap-2 px-4 py-2.5 font-semibold text-xs border-b-2 transition cursor-pointer ${
            activeTab === 'bank'
              ? 'border-blue-600 text-blue-600 bg-blue-50/50 rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
          }`}
        >
          <Building2 className="w-4 h-4 text-blue-600" />
          <span>Bank Receipts</span>
          <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] bg-blue-100 text-blue-700 font-bold">
            {allBankReceipts.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('credit');
            setSelectedIds(new Set());
          }}
          className={`flex items-center gap-2 px-4 py-2.5 font-semibold text-xs border-b-2 transition cursor-pointer ${
            activeTab === 'credit'
              ? 'border-purple-600 text-purple-700 bg-purple-50/50 rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
          }`}
        >
          <Wallet className="w-4 h-4 text-purple-600" />
          <span>Credit Settlements</span>
          <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] bg-purple-100 text-purple-700 font-bold">
            {allCreditReceipts.length}
          </span>
        </button>
      </div>

      {/* Dedicated Filter & Search for Bank Receipts */}
      {activeTab === 'bank' && (
        <Card>
          <CardBody className="p-4">
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search Bank Receipts</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Receipt #, Tenant, Ref..."
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="w-44">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tenant</label>
                <select
                  value={bankCustomerFilter}
                  onChange={(e) => setBankCustomerFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 truncate"
                >
                  <option value="">All Tenants</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-40">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Co-Owner</label>
                <select
                  value={bankOwnerFilter}
                  onChange={(e) => setBankOwnerFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 truncate"
                >
                  <option value="">All Co-Owners</option>
                  {owners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} [{o.invoice_suffix}]
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-48">
                <TaxYearFilter
                  value={bankTaxYearFilter}
                  onChange={(val) => {
                    setBankTaxYearFilter(val);
                    setBankDateFrom(val.dateFrom);
                    setBankDateTo(val.dateTo);
                  }}
                />
              </div>

              <div className="w-60">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Date Range</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={bankDateFrom}
                    onChange={(e) => {
                      setBankDateFrom(e.target.value);
                      setBankTaxYearFilter((prev) => ({ ...prev, quarter: '' }));
                    }}
                    className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                  <span className="text-slate-400 text-xs shrink-0">-</span>
                  <input
                    type="date"
                    value={bankDateTo}
                    onChange={(e) => {
                      setBankDateTo(e.target.value);
                      setBankTaxYearFilter((prev) => ({ ...prev, quarter: '' }));
                    }}
                    className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setBankSearch('');
                    setBankCustomerFilter('');
                    setBankOwnerFilter('');
                    setBankDateFrom('');
                    setBankDateTo('');
                    setBankTaxYearFilter({ year: 2026, quarter: '' });
                  }}
                  className="text-slate-500 hover:text-slate-700 h-[32px] px-3"
                >
                  Reset Filters
                </Button>
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Dedicated Filter & Search for Credit Settlements */}
      {activeTab === 'credit' && (
        <Card>
          <CardBody className="p-4 bg-purple-50/20">
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[11px] font-semibold text-purple-900 mb-1">Search Credit Notes</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-purple-400" />
                  <input
                    type="text"
                    placeholder="CR-..., Tenant, Inv #..."
                    value={creditSearch}
                    onChange={(e) => setCreditSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 border border-purple-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-purple-600"
                  />
                </div>
              </div>

              <div className="w-44">
                <label className="block text-[11px] font-semibold text-purple-900 mb-1">Tenant</label>
                <select
                  value={creditCustomerFilter}
                  onChange={(e) => setCreditCustomerFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-purple-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-purple-600 truncate"
                >
                  <option value="">All Tenants</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-40">
                <label className="block text-[11px] font-semibold text-purple-900 mb-1">Co-Owner</label>
                <select
                  value={creditOwnerFilter}
                  onChange={(e) => setCreditOwnerFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-purple-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-purple-600 truncate"
                >
                  <option value="">All Co-Owners</option>
                  {owners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} [{o.invoice_suffix}]
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-48">
                <TaxYearFilter
                  value={creditTaxYearFilter}
                  onChange={(val) => {
                    setCreditTaxYearFilter(val);
                    setCreditDateFrom(val.dateFrom);
                    setCreditDateTo(val.dateTo);
                  }}
                />
              </div>

              <div className="w-60">
                <label className="block text-[11px] font-semibold text-purple-900 mb-1">Date Range</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={creditDateFrom}
                    onChange={(e) => {
                      setCreditDateFrom(e.target.value);
                      setCreditTaxYearFilter((prev) => ({ ...prev, quarter: '' }));
                    }}
                    className="w-full px-2 py-1.5 border border-purple-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-purple-600"
                  />
                  <span className="text-purple-400 text-xs shrink-0">-</span>
                  <input
                    type="date"
                    value={creditDateTo}
                    onChange={(e) => {
                      setCreditDateTo(e.target.value);
                      setCreditTaxYearFilter((prev) => ({ ...prev, quarter: '' }));
                    }}
                    className="w-full px-2 py-1.5 border border-purple-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-purple-600"
                  />
                </div>
              </div>

              <div className="shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCreditSearch('');
                    setCreditCustomerFilter('');
                    setCreditOwnerFilter('');
                    setCreditDateFrom('');
                    setCreditDateTo('');
                    setCreditTaxYearFilter({ year: 2026, quarter: '' });
                  }}
                  className="text-purple-700 hover:text-purple-950 hover:bg-purple-100/50 h-[32px] px-3"
                >
                  Reset Filters
                </Button>
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Bank Receipts Selection Banner */}
      {activeTab === 'bank' && selectedIds.size > 0 && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-bold text-amber-950 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              {isSingleTenant
                ? `${selectedIds.size} of ${displayedBankReceipts.length} selected for:`
                : `${selectedIds.size} of ${sortedBankReceipts.length} receipt(s) selected`}
            </span>
            {isSingleTenant && focusedCustomerName && (
              <span className="font-bold text-blue-900 bg-blue-100/90 border border-blue-300 px-2.5 py-0.5 rounded-full">
                {focusedCustomerName}
              </span>
            )}
            {isSingleTenant && sortedBankReceipts.length > displayedBankReceipts.length && (
              <span className="text-amber-800/90 text-[11px] font-medium bg-amber-100/80 px-2 py-0.5 rounded border border-amber-200">
                {sortedBankReceipts.length - displayedBankReceipts.length} other company receipt(s) hidden to prevent overlap
              </span>
            )}
            {!isSingleTenant && (
              <span className="text-[11px] text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded border border-amber-200 font-medium">
                Multiple tenants selected ({uniqueCustomerIds.size} companies)
              </span>
            )}
            {selectedIds.size < displayedBankReceipts.length && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(displayedBankReceipts.map((r) => r.id)))}
                className="text-amber-900 underline hover:text-black font-semibold cursor-pointer"
              >
                Select all {displayedBankReceipts.length}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-slate-600 underline hover:text-slate-900 cursor-pointer font-medium ml-1"
            >
              Clear (show all {sortedBankReceipts.length} receipts)
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isSingleTenant ? (
              <Button
                variant="primary"
                size="xs"
                icon={Mail}
                onClick={() => setIsBulkEmailOpen(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Send Consolidated Email ({selectedIds.size})
              </Button>
            ) : (
              <span
                className="text-slate-400 text-xs italic bg-slate-100 px-2.5 py-1 rounded border border-slate-200"
                title="Select receipts belonging to a single tenant to send bulk consolidated email"
              >
                Bulk email: Select single tenant
              </span>
            )}
          </div>
        </div>
      )}

      {/* TABLE 1: Bank Receipts */}
      {activeTab === 'bank' && (
        <Card>
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-4">
                <TableSkeleton rows={5} cols={9} />
              </div>
            ) : displayedBankReceipts.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  icon={FileText}
                  title="No Bank Receipts Found"
                  description="Record customer payments deposited directly into the bank to generate official payment receipts."
                  actionLabel="Record Payment"
                  onAction={() => setIsRecordModalOpen(true)}
                />
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-3 w-8">
                      <input
                        type="checkbox"
                        checked={displayedBankReceipts.length > 0 && selectedIds.size === displayedBankReceipts.length}
                        onChange={handleSelectAll}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                    </th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none"
                      onClick={() => handleSort('receipt_number')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Receipt #</span>
                        {getSortIcon('receipt_number')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none"
                      onClick={() => handleSort('payment_date')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Date</span>
                        {getSortIcon('payment_date')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none"
                      onClick={() => handleSort('customer_name')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Tenant</span>
                        {getSortIcon('customer_name')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none"
                      onClick={() => handleSort('owner_name')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Co-Owner</span>
                        {getSortIcon('owner_name')}
                      </div>
                    </th>
                    <th className="py-3 px-3 text-left">
                      <span>Payment Mode</span>
                    </th>
                    <th
                      className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none"
                      onClick={() => handleSort('amount_received_paise')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Amount Received</span>
                        {getSortIcon('amount_received_paise')}
                      </div>
                    </th>
                    <th className="py-3 px-3 text-center">Invoice</th>
                    <th className="py-3 px-3 text-center">Email</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {displayedBankReceipts
                    .slice((bankPage - 1) * bankLimit, bankPage * bankLimit)
                    .map((r) => (
                    <tr
                      key={r.id}
                      className={`hover:bg-slate-50/50 transition ${selectedIds.has(r.id) ? 'bg-blue-50/50' : ''}`}
                    >
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(r.id)}
                          onChange={() => handleSelectOne(r.id)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900">
                        <button
                          type="button"
                          onClick={() => setSelectedReceipt(r)}
                          className="text-blue-600 hover:underline cursor-pointer"
                        >
                          {r.receipt_number}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                        {formatDate(r.payment_date)}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900 max-w-[150px] truncate">
                        {r.customer_name?.length > 15 ? `${r.customer_name.slice(0, 15)}...` : r.customer_name}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-medium text-slate-800">
                          {r.owner_name?.length > 15 ? `${r.owner_name.slice(0, 15)}...` : r.owner_name}
                        </span>
                        <span className="text-[10px] text-slate-400 ml-1">[{r.owner_suffix}]</span>
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">
                        {r.credit_applied_paise > 0 ? (
                          <div>
                            <span className="inline-flex items-center text-[11px] font-semibold text-purple-700 bg-purple-50/80 border border-purple-200 px-1.5 py-0.5 rounded">
                              {r.payment_mode || 'Bank Transfer + Credit'}
                            </span>
                            <div className="text-[10px] text-purple-700 font-semibold mt-0.5 whitespace-nowrap">
                              {formatINR(r.amount_received_paise || 0)} Transfer + {formatINR(r.credit_applied_paise)} Credit
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-600">
                            {r.payment_mode || 'Bank Transfer'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-emerald-700 bg-emerald-50/30">
                        <div>
                          {formatINR(
                            r.credit_applied_paise > 0
                              ? (r.total_settlement_paise || ((r.amount_received_paise || 0) + (r.credit_applied_paise || 0)))
                              : r.amount_received_paise
                          )}
                        </div>
                        {r.excess_amount_paise > 0 && (
                          <div className="text-[10px] text-emerald-800 font-semibold" title="Excess credited to tenant account for future dues">
                            +{formatINR(r.excess_amount_paise)} Credit
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {r.invoice_number ? (
                          <span className="text-[11px] font-mono font-semibold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">
                            {r.invoice_number}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setLinkingReceipt(r)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 px-2 py-0.5 rounded cursor-pointer transition"
                            title="Click to link this receipt to an invoice"
                          >
                            <Link2 className="w-3 h-3 text-amber-600" />
                            Direct (Link Now)
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <Badge variant={r.email_status === 'sent' ? 'sent' : 'slate'} size="sm" dot>
                          {r.email_status === 'sent' ? 'Sent' : 'Draft'}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {!r.invoice_id && (
                            <button
                              type="button"
                              onClick={() => setLinkingReceipt(r)}
                              title="Link to Invoice"
                              className="p-1 hover:bg-slate-100 rounded text-amber-600 hover:text-amber-800 cursor-pointer"
                            >
                              <Link2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedReceipt(r)}
                            title="View Receipt Details"
                            className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setEditingReceipt(r)}
                            title="Edit Receipt & Regenerate PDF"
                            className="p-1 hover:bg-slate-100 rounded text-amber-600 hover:text-amber-800 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => window.open(receiptService.getPDFUrl(r.id), '_blank')}
                            title="Download Receipt PDF"
                            className="p-1 hover:bg-slate-100 rounded text-blue-600 hover:text-blue-800 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setEmailReceipt(r)}
                            title="Email Receipt PDF"
                            className="p-1 hover:bg-slate-100 rounded text-emerald-600 hover:text-emerald-800 cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteReceipt(r)}
                            title="Delete Receipt"
                            className="p-1 hover:bg-red-50 rounded text-red-500 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-100/90 border-t-2 border-slate-300 text-xs font-bold text-slate-800">
                  <tr>
                    <td colSpan={6} className="py-3 px-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold uppercase tracking-wider text-slate-900">TOTAL</span>
                        <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                          {bankTotals.tenantCount} {bankTotals.tenantCount === 1 ? 'Tenant' : 'Tenants'}
                        </span>
                        <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                          {bankTotals.ownerCount} {bankTotals.ownerCount === 1 ? 'Co-Owner' : 'Co-Owners'}
                        </span>
                        <span className="text-slate-500 font-medium text-[11px]">
                          ({bankTotals.receiptCount} {bankTotals.receiptCount === 1 ? 'Receipt' : 'Receipts'})
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-extrabold text-slate-900 whitespace-nowrap">
                      {formatINR(bankTotals.totalReceivedPaise)}
                    </td>
                    <td colSpan={3} className="py-3 px-3"></td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
          <Pagination
            currentPage={bankPage}
            totalPages={Math.ceil(displayedBankReceipts.length / bankLimit) || 1}
            totalItems={displayedBankReceipts.length}
            limit={bankLimit}
            onPageChange={setBankPage}
            onLimitChange={(l) => {
              setBankLimit(l);
              setBankPage(1);
            }}
            limitOptions={[25, 50, 100]}
          />
        </Card>
      )}

      {/* TABLE 2: Credit Settlements */}
      {activeTab === 'credit' && (
        <Card>
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-4">
                <TableSkeleton rows={5} cols={8} />
              </div>
            ) : sortedCreditReceipts.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  icon={Wallet}
                  title="No Credit Settlements Found"
                  description="When an invoice is paid using a tenant's available credit balance, it will be listed in this dedicated table."
                  actionLabel="Record Payment"
                  onAction={() => setIsRecordModalOpen(true)}
                />
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-purple-50/60 border-b border-purple-200 text-purple-900 font-semibold text-[11px] uppercase tracking-wider">
                  <tr>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-purple-100/60 select-none"
                      onClick={() => handleSort('receipt_number')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Credit #</span>
                        {getSortIcon('receipt_number')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-purple-100/60 select-none"
                      onClick={() => handleSort('payment_date')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Date</span>
                        {getSortIcon('payment_date')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-purple-100/60 select-none"
                      onClick={() => handleSort('customer_name')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Tenant</span>
                        {getSortIcon('customer_name')}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-purple-100/60 select-none"
                      onClick={() => handleSort('owner_name')}
                    >
                      <div className="flex items-center gap-1">
                        <span>Co-Owner</span>
                        {getSortIcon('owner_name')}
                      </div>
                    </th>
                    <th className="py-3 px-3 text-left">
                      <span>Payment Mode</span>
                    </th>
                    <th
                      className="py-3 px-3 text-right cursor-pointer hover:bg-purple-100/60 select-none"
                      onClick={() => handleSort('credit_applied_paise')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Amount Settled</span>
                        {getSortIcon('credit_applied_paise')}
                      </div>
                    </th>
                    <th className="py-3 px-3 text-center">Invoice Settled</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-100 text-slate-700">
                  {sortedCreditReceipts
                    .slice((creditPage - 1) * creditLimit, creditPage * creditLimit)
                    .map((r) => (
                    <tr key={r.id} className="hover:bg-purple-50/40 transition">
                      <td className="py-3 px-3 font-bold text-purple-950">
                        <button
                          type="button"
                          onClick={() => setSelectedReceipt(r)}
                          className="text-purple-700 hover:underline font-mono font-bold cursor-pointer"
                        >
                          {r.receipt_number}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                        {formatDate(r.payment_date)}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900 max-w-[150px] truncate">
                        {r.customer_name?.length > 15 ? `${r.customer_name.slice(0, 15)}...` : r.customer_name}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-medium text-slate-800">
                          {r.owner_name?.length > 15 ? `${r.owner_name.slice(0, 15)}...` : r.owner_name}
                        </span>
                        <span className="text-[10px] text-slate-400 ml-1">[{r.owner_suffix}]</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">
                          Credit
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-purple-950 bg-purple-50/50">
                        <div>{formatINR(r.credit_applied_paise || r.total_settlement_paise)}</div>
                        {r.prior_credit_paise > 0 ? (
                          <div
                            className="text-[10px] text-purple-700 font-semibold mt-0.5 whitespace-nowrap"
                            title={`Initial Credit: ${formatINR(r.prior_credit_paise)} - Applied: ${formatINR(r.credit_applied_paise)} = Remaining Balance: ${formatINR(r.credit_balance_after_paise)}`}
                          >
                            {formatINR(r.prior_credit_paise)} − {formatINR(r.credit_applied_paise)} = {formatINR(r.credit_balance_after_paise)} Bal
                          </div>
                        ) : (
                          <div className="text-[10px] text-purple-600 font-medium mt-0.5">
                            Credit Settled
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {r.invoice_number ? (
                          <span className="text-[11px] font-mono font-semibold text-purple-900 bg-purple-100/70 border border-purple-200 px-2 py-0.5 rounded">
                            {r.invoice_number}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-xs italic">Advance Credit</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {/* Eye / PDF Preview Disabled */}
                          <span
                            className="p-1 text-slate-300 cursor-not-allowed inline-flex"
                            title="PDF receipt disabled for Credit settlements"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </span>

                          {/* Download PDF Disabled */}
                          <span
                            className="p-1 text-slate-300 cursor-not-allowed inline-flex"
                            title="PDF download disabled for Credit settlements"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </span>

                          {/* Email Disabled */}
                          <span
                            className="p-1 text-slate-300 cursor-not-allowed inline-flex"
                            title="Emailing disabled for Credit settlements"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </span>

                          {/* Edit Active */}
                          <button
                            type="button"
                            onClick={() => setEditingReceipt(r)}
                            title="Edit Credit Settlement Details"
                            className="p-1 hover:bg-purple-100/50 rounded text-purple-700 hover:text-purple-900 cursor-pointer transition"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Active */}
                          <button
                            type="button"
                            onClick={() => handleDeleteReceipt(r)}
                            title="Delete Credit Settlement (Restores Tenant Credit)"
                            className="p-1 hover:bg-red-50 rounded text-red-500 hover:text-red-700 cursor-pointer transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-100/90 border-t-2 border-slate-300 text-xs font-bold text-slate-800">
                  <tr>
                    <td colSpan={5} className="py-3 px-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold uppercase tracking-wider text-slate-900">TOTAL</span>
                        <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                          {creditTotals.tenantCount} {creditTotals.tenantCount === 1 ? 'Tenant' : 'Tenants'}
                        </span>
                        <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                          {creditTotals.ownerCount} {creditTotals.ownerCount === 1 ? 'Co-Owner' : 'Co-Owners'}
                        </span>
                        <span className="text-slate-500 font-medium text-[11px]">
                          ({creditTotals.settlementCount} {creditTotals.settlementCount === 1 ? 'Settlement' : 'Settlements'})
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-extrabold text-purple-950 bg-purple-50/40 whitespace-nowrap">
                      {formatINR(creditTotals.totalAppliedPaise)}
                    </td>
                    <td colSpan={3} className="py-3 px-3"></td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
          <Pagination
            currentPage={creditPage}
            totalPages={Math.ceil(sortedCreditReceipts.length / creditLimit) || 1}
            totalItems={sortedCreditReceipts.length}
            limit={creditLimit}
            onPageChange={setCreditPage}
            onLimitChange={(l) => {
              setCreditLimit(l);
              setCreditPage(1);
            }}
            limitOptions={[25, 50, 100]}
          />
        </Card>
      )}

      {/* Record Payment Modal */}
      <RecordPaymentModal
        isOpen={isRecordModalOpen}
        onClose={() => setIsRecordModalOpen(false)}
        onSuccess={() => fetchReceipts()}
      />

      {/* Edit Receipt Modal */}
      <EditReceiptModal
        isOpen={!!editingReceipt}
        onClose={() => setEditingReceipt(null)}
        receipt={editingReceipt}
        onSuccess={() => fetchReceipts()}
      />

      {/* Detail Modal */}
      <ReceiptDetailModal
        isOpen={!!selectedReceipt}
        onClose={() => setSelectedReceipt(null)}
        receipt={selectedReceipt}
      />

      {/* Single Email Modal */}
      <SendReceiptEmailModal
        isOpen={!!emailReceipt}
        onClose={() => setEmailReceipt(null)}
        receipt={emailReceipt}
        onSuccess={() => fetchReceipts()}
      />

      {/* Bulk Email Modal */}
      <BulkReceiptEmailModal
        isOpen={isBulkEmailOpen}
        onClose={() => setIsBulkEmailOpen(false)}
        receipts={selectedList}
        customerName={focusedCustomerName}
        onSuccess={() => {
          setSelectedIds(new Set());
          fetchReceipts();
        }}
      />

      {/* Link Direct Receipt Modal */}
      <LinkReceiptInvoiceModal
        isOpen={!!linkingReceipt}
        onClose={() => setLinkingReceipt(null)}
        receipt={linkingReceipt}
        onSuccess={() => fetchReceipts()}
      />

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        title={deleteConfirm.title}
        message={deleteConfirm.message}
        confirmLabel="Delete"
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteConfirm({ isOpen: false, title: '', message: '', receiptId: null })}
      />
    </div>
  );
};
