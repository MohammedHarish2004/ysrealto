import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileText,
  Search,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Edit,
  Edit2,
  Trash2,
  Download,
  Wallet,
  Plus,
} from 'lucide-react';
import { tdsService, customerService, ownerService } from '../../services/api';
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
import { AddCertificateModal } from './AddCertificateModal';
import { EditTdsModal } from './EditTdsModal';
import { EditTdsCreditModal } from './EditTdsCreditModal';
import { RecordTdsModal } from './RecordTdsModal';
import { ReceiptDetailModal } from '../Receipts/ReceiptDetailModal';
import { InvoiceDetailModal } from '../Invoices/InvoiceDetailModal';

export const TDSList = () => {
  const [records, setRecords] = useState([]);
  const [credits, setCredits] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [owners, setOwners] = useState([]);
  const [viewReceipt, setViewReceipt] = useState(null);
  const [viewInvoiceId, setViewInvoiceId] = useState(null);
  const [stats, setStats] = useState({
    totalCount: 0,
    totalTdsPaise: 0,
    outstandingTdsPaise: 0,
    settledTdsPaise: 0,
    countPending: 0,
    countReflected: 0,
    countSettled: 0,
    totalTdsCreditPaise: 0,
    totalCreditsCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadingCredits, setLoadingCredits] = useState(false);

  // Tab State: 'deductions' (Normal TDS) vs 'credits' (TDS Credits)
  const [activeTab, setActiveTab] = useState('deductions');

  // Normal TDS Filters & Sort
  const [statusFilter, setStatusFilter] = useState('all');
  const [customerFilter, setCustomerFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [taxYearFilter, setTaxYearFilter] = useState({ year: 2026, quarter: '' });
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState({
    key: 'id',
    direction: 'desc',
  });

  // Pagination
  const [tdsPage, setTdsPage] = useState(1);
  const [tdsLimit, setTdsLimit] = useState(25);
  const [creditPage, setCreditPage] = useState(1);
  const [creditLimit, setCreditLimit] = useState(25);

  // TDS Credits Filters & Sort
  const [creditSearch, setCreditSearch] = useState('');
  const [creditCustomerFilter, setCreditCustomerFilter] = useState('');
  const [creditOwnerFilter, setCreditOwnerFilter] = useState('');
  const [creditSortConfig, setCreditSortConfig] = useState({
    key: 'id',
    direction: 'desc',
  });
  
  useEffect(() => {
    setTdsPage(1);
  }, [statusFilter, customerFilter, ownerFilter, searchTerm]);

  useEffect(() => {
    setCreditPage(1);
  }, [creditCustomerFilter, creditOwnerFilter, creditSearch]);


  // Modals
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [editingTds, setEditingTds] = useState(null);
  const [editingCredit, setEditingCredit] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    title: '',
    message: '',
    tdsId: null,
    creditId: null,
  });

  const toast = useToast();

    useEffect(() => {
    setTdsPage(1);
  }, [statusFilter, customerFilter, ownerFilter, searchTerm]);

  useEffect(() => {
    setCreditPage(1);
  }, [creditCustomerFilter, creditOwnerFilter, creditSearch]);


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
        console.error('Error loading masters for TDS:', err);
      }
    };
    loadMasters();
  }, []);

  const fetchTdsRecords = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (taxYearFilter?.dateFrom) params.date_from = taxYearFilter.dateFrom;
      if (taxYearFilter?.dateTo) params.date_to = taxYearFilter.dateTo;
      if (statusFilter && statusFilter !== 'all') params.status = statusFilter;
      if (customerFilter) params.customer_id = customerFilter;
      if (ownerFilter) params.owner_id = ownerFilter;
      if (searchTerm) params.search = searchTerm;

      const res = await tdsService.getAll(params);
      if (res && res.success) {
        setRecords(res.data || []);
        if (res.stats) setStats(res.stats);
      }
    } catch (err) {
      console.error('Error fetching TDS records:', err);
      toast.error(err.message || 'Failed to fetch TDS records');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, customerFilter, ownerFilter, taxYearFilter, searchTerm, toast]);

  const fetchCredits = useCallback(async () => {
    try {
      setLoadingCredits(true);
      const res = await tdsService.getAllCredits();
      if (res && res.success) {
        setCredits(res.data || []);
      }
    } catch (err) {
      console.error('Error fetching TDS credits:', err);
    } finally {
      setLoadingCredits(false);
    }
  }, []);

  useEffect(() => {
    fetchTdsRecords();
    fetchCredits();
  }, [fetchTdsRecords, fetchCredits]);

  // Sorting handlers
  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  const handleCreditSort = (key) => {
    setCreditSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  // Distinguish between Normal Deductions and Credit Settlements (mirroring Receipts)
  const isCreditRecord = (r) =>
    r.payment_mode === 'Credit' ||
    r.payment_mode === 'TDS Credit' ||
    r.tds_number?.startsWith('CR-') ||
    r.tds_number?.startsWith('TDSC-') ||
    (r.credit_used_paise > 0 && (!r.tds_amount_paise || r.tds_amount_paise === r.credit_used_paise));

  const allDeductions = useMemo(() => records.filter((r) => !isCreditRecord(r)), [records]);
  const allCreditSettlements = useMemo(() => records.filter(isCreditRecord), [records]);

  // Filtered & Sorted Normal TDS (Tab 1: Deductions ONLY)
  const sortedRecords = useMemo(() => {
    const list = [...allDeductions];
    if (!sortConfig.key) return list;

    return list.sort((a, b) => {
      if (sortConfig.key === 'id') {
        const idA = Number(a.id || 0);
        const idB = Number(b.id || 0);
        return sortConfig.direction === 'asc' ? idA - idB : idB - idA;
      }

      if (sortConfig.key === 'payment_date') {
        const dateA = new Date(a.tds_date || a.payment_date || a.created_at || 0).getTime();
        const dateB = new Date(b.tds_date || b.payment_date || b.created_at || 0).getTime();
        if (dateA !== dateB) {
          return sortConfig.direction === 'asc' ? dateA - dateB : dateB - dateA;
        }
        return Number(b.id || 0) - Number(a.id || 0);
      }

      if (sortConfig.key === 'certificate_received_at') {
        const dateA = new Date(a.certificate_received_at || 0).getTime();
        const dateB = new Date(b.certificate_received_at || 0).getTime();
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
  }, [allDeductions, sortConfig]);

  // Filtered & Sorted TDS Credit Settlements (Tab 2: Mirroring Receipts Table 2)
  const filteredCreditSettlements = useMemo(() => {
    return allCreditSettlements.filter((c) => {
      if (creditCustomerFilter && String(c.customer_id) !== String(creditCustomerFilter)) return false;
      if (creditOwnerFilter && String(c.owner_id) !== String(creditOwnerFilter)) return false;
      if (creditSearch && creditSearch.trim()) {
        const q = creditSearch.trim().toLowerCase();
        const num = (c.tds_number || '').toLowerCase();
        const cust = (c.customer_name || '').toLowerCase();
        const owner = (c.owner_name || '').toLowerCase();
        const inv = (c.invoice_number || '').toLowerCase();
        const notes = (c.notes || '').toLowerCase();
        if (!num.includes(q) && !cust.includes(q) && !owner.includes(q) && !inv.includes(q) && !notes.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allCreditSettlements, creditCustomerFilter, creditOwnerFilter, creditSearch]);

  const sortedCreditSettlements = useMemo(() => {
    const list = [...filteredCreditSettlements];
    if (!creditSortConfig.key) return list;
    return list.sort((a, b) => {
      let aVal = a[creditSortConfig.key];
      let bVal = b[creditSortConfig.key];
      if (aVal === undefined || aVal === null) aVal = '';
      if (bVal === undefined || bVal === null) bVal = '';
      if (typeof aVal === 'string') {
        return creditSortConfig.direction === 'asc'
          ? aVal.localeCompare(bVal, undefined, { numeric: true })
          : bVal.localeCompare(aVal, undefined, { numeric: true });
      }
      return creditSortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal;
    });
  }, [filteredCreditSettlements, creditSortConfig]);

  const deductionTotals = useMemo(() => {
    let totalPaidPaise = 0;
    let totalOutstandingPaise = 0;
    const tenantSet = new Set();
    const ownerSet = new Set();

    sortedRecords.forEach((r) => {
      totalPaidPaise += r.tds_amount_paise || 0;
      totalOutstandingPaise += r.outstanding_amount_paise || 0;
      if (r.customer_id) tenantSet.add(r.customer_id);
      else if (r.customer_name) tenantSet.add(r.customer_name);

      if (r.owner_id) ownerSet.add(r.owner_id);
      else if (r.owner_name) ownerSet.add(r.owner_name);
    });

    return {
      totalPaidPaise,
      totalOutstandingPaise,
      tenantCount: tenantSet.size,
      ownerCount: ownerSet.size,
      recordCount: sortedRecords.length,
    };
  }, [sortedRecords]);

  const creditLedgerTotals = useMemo(() => {
    let totalSettledPaise = 0;
    const tenantSet = new Set();
    const ownerSet = new Set();

    sortedCreditSettlements.forEach((c) => {
      totalSettledPaise += c.credit_used_paise || c.tds_amount_paise || 0;
      if (c.customer_id) tenantSet.add(c.customer_id);
      else if (c.customer_name) tenantSet.add(c.customer_name);

      if (c.owner_id) ownerSet.add(c.owner_id);
      else if (c.owner_name) ownerSet.add(c.owner_name);
    });

    return {
      totalSettledPaise,
      tenantCount: tenantSet.size,
      ownerCount: ownerSet.size,
      count: sortedCreditSettlements.length,
    };
  }, [sortedCreditSettlements]);

  const getSortIcon = (key) => {
    if (sortConfig.key !== key) return <ArrowUpDown className="w-3 h-3 text-slate-400" />;
    return sortConfig.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-purple-600" />
    ) : (
      <ArrowDown className="w-3 h-3 text-purple-600" />
    );
  };

  const openCertificateModal = (record) => {
    setSelectedRecord(record);
    setIsModalOpen(true);
  };

  const handleStatusChange = async (record, newStatus) => {
    try {
      const res = await tdsService.updateStatus(record.id, newStatus);
      if (res && res.success) {
        toast.success(res.message);
        fetchTdsRecords();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to update TDS status');
    }
  };

  const handleDeleteTds = (record) => {
    setDeleteConfirm({
      isOpen: true,
      title: `Delete TDS Record ${record.tds_number || `TDS-${record.id}`}`,
      message: `Are you sure you want to delete TDS Record ${record.tds_number || `TDS-${record.id}`} (${formatINR(record.tds_amount_paise)})? Any linked invoice TDS dues will be restored, and unused excess credits will be removed.`,
      tdsId: record.id,
      creditId: null,
    });
  };

  const handleDeleteCredit = (credit) => {
    if (credit.used_amount_paise > 0) {
      toast.error(`Cannot delete credit ${credit.credit_number} because it has already been partially or fully used.`);
      return;
    }
    setDeleteConfirm({
      isOpen: true,
      title: `Delete TDS Credit ${credit.credit_number}`,
      message: `Are you sure you want to delete TDS Credit ${credit.credit_number} (${formatINR(credit.credit_amount_paise)})?`,
      tdsId: null,
      creditId: credit.id,
    });
  };

  const confirmDelete = async () => {
    try {
      if (deleteConfirm.tdsId) {
        const res = await tdsService.delete(deleteConfirm.tdsId);
        if (res && res.success) {
          toast.success(res.message || 'TDS Record deleted successfully');
          fetchTdsRecords();
          fetchCredits();
        } else {
          toast.error(res?.message || 'Failed to delete TDS record');
        }
      } else if (deleteConfirm.creditId) {
        const res = await tdsService.deleteCredit(deleteConfirm.creditId);
        if (res && res.success) {
          toast.success(res.message || 'TDS Credit deleted successfully');
          fetchCredits();
          fetchTdsRecords();
        } else {
          toast.error(res?.message || 'Failed to delete TDS credit');
        }
      }
    } catch (err) {
      toast.error(err.message || 'Error deleting record');
    } finally {
      setDeleteConfirm({ isOpen: false, title: '', message: '', tdsId: null, creditId: null });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">TDS Tracking & Deductions</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Three-stage withholding tax lifecycle: 1. Pending → 2. Reflected in IT Portal → 3. Certificate Received (drops to ₹0 outstanding)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => setIsRecordModalOpen(true)}
            title="Record a TDS deduction against an invoice"
          >
            Record TDS
          </Button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          title="Total TDS Withheld"
          value={formatINR(stats.activeWithheldTdsPaise ?? stats.outstandingTdsPaise ?? 0)}
          icon={FileText}
          variant="purple"
          subtitle={
            (stats.activeWithheldTdsPaise ?? stats.outstandingTdsPaise ?? 0) === 0 && stats.totalCount > 0
              ? 'All TDS deductions fully refunded (₹0 Withheld)'
              : `${(stats.countPending || 0) + (stats.countReflected || 0)} awaiting refund in Stage 1 & 2`
          }
        />
        <StatCard
          title="Stage 1: Pending"
          value={String(stats.countPending || 0)}
          icon={Clock}
          variant="amber"
          subtitle="Deducted, awaiting 26AS reflection"
        />
        <StatCard
          title="Stage 2: Reflected"
          value={String(stats.countReflected || 0)}
          icon={CheckCircle2}
          variant="blue"
          subtitle="Visible in IT portal, awaiting Form 16A"
        />
        <StatCard
          title="Stage 3: Refunded TDS"
          value={formatINR(stats.settledTdsPaise || 0)}
          icon={ShieldCheck}
          variant="green"
          subtitle={`${stats.countSettled || 0} certificates received (Fully Settled)`}
        />
        <StatCard
          title="Customer TDS Credits"
          value={formatINR(stats.totalTdsCreditPaise || 0)}
          icon={Wallet}
          variant="purple"
          subtitle="Surplus TDS available for future dues"
        />
      </div>

      {/* Navigation Tabs (Mirroring Receipts Tabs) */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('deductions')}
          className={`flex items-center gap-2 px-4 py-2.5 font-semibold text-xs border-b-2 transition cursor-pointer ${
            activeTab === 'deductions'
              ? 'border-emerald-600 text-emerald-950 bg-emerald-50/50 rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
          }`}
        >
          <FileText className="w-4 h-4 text-emerald-600" />
          <span>TDS Deductions</span>
          <span className="ml-1 text-[11px] px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold font-mono">
            {allDeductions.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('credits')}
          className={`flex items-center gap-2 px-4 py-2.5 font-semibold text-xs border-b-2 transition cursor-pointer ${
            activeTab === 'credits'
              ? 'border-purple-600 text-purple-950 bg-purple-50/50 rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
          }`}
        >
          <Wallet className="w-4 h-4 text-purple-600" />
          <span>Credit Settlements</span>
          <span className="ml-1 text-[11px] px-1.5 py-0.5 rounded-full bg-purple-200 text-purple-800 font-bold font-mono">
            {allCreditSettlements.length}
          </span>
        </button>
      </div>

      {/* Tab 1: TDS Deductions Content */}
      {activeTab === 'deductions' && (
        <>
          {/* Filters Card */}
          <Card>
            <CardBody className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                {/* Search */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search</label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="TDS #, Cert #, or Tenant..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600"
                    />
                  </div>
                </div>

                {/* Tax Year & Quarter Filter */}
                <div>
                  <TaxYearFilter
                    value={taxYearFilter}
                    onChange={(val) => setTaxYearFilter(val)}
                  />
                </div>

                {/* Lifecycle Status Filter */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">TDS Lifecycle Stage</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600"
                  >
                    <option value="all">All Stages (1, 2 & 3)</option>
                    <option value="pending">Stage 1: Pending</option>
                    <option value="reflected">Stage 2: Reflected in IT Portal</option>
                    <option value="certificate_received">Stage 3: Certificate Received</option>
                  </select>
                </div>

                {/* Tenant Filter */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tenant</label>
                  <select
                    value={customerFilter}
                    onChange={(e) => setCustomerFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600 truncate"
                  >
                    <option value="">All Tenants</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company_name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Owner Filter */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Co-Owner</label>
                  <select
                    value={ownerFilter}
                    onChange={(e) => setOwnerFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600 truncate"
                  >
                    <option value="">All Co-Owners</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} [{o.invoice_suffix}]
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </CardBody>
          </Card>

          {/* TDS Records Table */}
          <Card>
            <div className="overflow-x-auto">
              {loading ? (
                <div className="p-4">
                  <TableSkeleton rows={5} cols={9} />
                </div>
              ) : sortedRecords.length === 0 ? (
                <div className="p-8">
                  <EmptyState
                    icon={FileText}
                    title="No TDS Records Found"
                    description="Record a TDS deduction against an invoice using the '+ Record TDS' button above or directly in the Invoices table."
                  />
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th
                        className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none"
                        onClick={() => handleSort('tds_number')}
                      >
                        <div className="flex items-center gap-1">
                          <span>TDS</span>
                          {getSortIcon('tds_number')}
                        </div>
                      </th>
                      <th
                        className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap"
                        onClick={() => handleSort('payment_date')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Recorded Date</span>
                          {getSortIcon('payment_date')}
                        </div>
                      </th>
                      <th
                        className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap"
                        onClick={() => handleSort('certificate_received_at')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Refund Date</span>
                          {getSortIcon('certificate_received_at')}
                        </div>
                      </th>
                      <th
                        className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none"
                        onClick={() => handleSort('invoice_number')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Invoice</span>
                          {getSortIcon('invoice_number')}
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
                      <th className="py-3 px-3">Mode</th>
                      <th
                        className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none"
                        onClick={() => handleSort('tds_amount_paise')}
                      >
                        <div className="flex items-center justify-end gap-1">
                          <span>Paid Amount</span>
                          {getSortIcon('tds_amount_paise')}
                        </div>
                      </th>
                      <th
                        className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none"
                        onClick={() => handleSort('outstanding_amount_paise')}
                      >
                        <div className="flex items-center justify-end gap-1">
                          <span>Remaining Amount</span>
                          {getSortIcon('outstanding_amount_paise')}
                        </div>
                      </th>
                      <th className="py-3 px-3">Certificate</th>
                      <th className="py-3 px-3 text-center">Status</th>
                      <th className="py-3 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {sortedRecords
                      .slice((tdsPage - 1) * tdsLimit, tdsPage * tdsLimit)
                      .map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/50 transition">
                        <td className="py-3 px-3 font-bold text-slate-900 font-mono">
                          {r.tds_number || `TDS-${r.id}`}
                        </td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                          {formatDate(r.tds_date || r.payment_date || r.created_at)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {r.certificate_received_at ? (
                            <span className="inline-flex items-center font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded text-[11px]">
                              {formatDate(r.certificate_received_at)}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {r.invoice_number ? (
                            <button
                              type="button"
                              onClick={() => setViewInvoiceId(r.invoice_id)}
                              className="font-mono font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200/80 px-2 py-0.5 rounded cursor-pointer transition text-[11px]"
                              title={`Click to view Invoice ${r.invoice_number}`}
                            >
                              {r.invoice_number}
                            </button>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Direct</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-900 max-w-[150px] truncate" title={r.customer_name}>
                          {r.customer_name}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-medium text-slate-800">{r.owner_name}</span>
                          <span className="text-[10px] text-slate-400 ml-1">[{r.owner_suffix}]</span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {r.payment_mode === 'TDS Credit' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded">
                              <Wallet className="w-3 h-3 text-purple-600" />
                              Credit
                            </span>
                          ) : r.credit_used_paise > 0 ? (
                            <div>
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 bg-purple-50/80 border border-purple-200 px-1.5 py-0.5 rounded">
                                Split + Credit
                              </span>
                              <div className="text-[10px] text-purple-700 font-semibold mt-0.5 whitespace-nowrap">
                                {formatINR(Math.max(0, (r.tds_amount_paise || 0) - (r.credit_used_paise || 0)))} Paid + {formatINR(r.credit_used_paise)} Credit
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-500 font-medium">
                              Deduction
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-medium text-emerald-900 bg-emerald-50/20">
                          <div className="font-bold">{formatINR(r.tds_amount_paise)}</div>
                          {r.excess_amount_paise > 0 && (
                            <div
                              className="text-[10px] text-emerald-800 font-semibold mt-0.5 whitespace-nowrap"
                              title={`Surplus credit created: ${formatINR(r.excess_amount_paise)}`}
                            >
                              +{formatINR(r.excess_amount_paise)} Credit
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-bold">
                          {r.outstanding_amount_paise > 0 ? (
                            <span className="text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                              {formatINR(r.outstanding_amount_paise)}
                            </span>
                          ) : (
                            <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                              ₹0.00 (Settled)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {r.certificate_number ? (
                            <span className="font-mono text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              {r.certificate_number}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Not Received Yet</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {r.status === 'certificate_received' ? (
                            <Badge variant="paid" size="sm" dot>
                              Certificate Received
                            </Badge>
                          ) : r.status === 'reflected' ? (
                            <Badge variant="reflected" size="sm" dot>
                              Reflected
                            </Badge>
                          ) : (
                            <Badge variant="pending" size="sm" dot>
                              Pending
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {r.status === 'pending' && (
                              <Button
                                variant="outline"
                                size="xs"
                                icon={CheckCircle2}
                                className="text-blue-700 border-blue-200 hover:bg-blue-50"
                                onClick={() => handleStatusChange(r, 'reflected')}
                                title="Mark as Reflected in IT Portal"
                              >
                                
                              </Button>
                            )}
                            {r.status === 'reflected' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(r, 'pending')}
                                  className="text-[11px] text-slate-500 hover:text-slate-700 underline px-1 cursor-pointer"
                                  title="Revert back to Pending stage"
                                >
                                  Revert
                                </button>
                                <Button
                                  variant="outline"
                                  size="xs"
                                  icon={ShieldCheck}
                                  title="Mark as Certificate Received"
                                  className="text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                                  onClick={() => openCertificateModal(r)}
                                >
                                  
                                </Button>
                              </>
                            )}
                            {r.status === 'certificate_received' && (
                              <Button
                                variant="ghost"
                                size="xs"
                                icon={Edit}
                                onClick={() => openCertificateModal(r)}
                              >
                                Edit Cert #
                              </Button>
                            )}

                            <button
                              type="button"
                              onClick={() => setEditingTds(r)}
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition cursor-pointer"
                              title="Edit TDS Record"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteTds(r)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition cursor-pointer"
                              title="Delete TDS Record"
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
                      <td colSpan={7} className="py-3 px-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold uppercase tracking-wider text-slate-900">TOTAL</span>
                          <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                            {deductionTotals.tenantCount} {deductionTotals.tenantCount === 1 ? 'Tenant' : 'Tenants'}
                          </span>
                          <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                            {deductionTotals.ownerCount} {deductionTotals.ownerCount === 1 ? 'Co-Owner' : 'Co-Owners'}
                          </span>
                          <span className="text-slate-500 font-medium text-[11px]">
                            ({deductionTotals.recordCount} {deductionTotals.recordCount === 1 ? 'Record' : 'Records'})
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-extrabold text-slate-900 whitespace-nowrap">
                        {formatINR(deductionTotals.totalPaidPaise)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-amber-900 bg-amber-50/30 whitespace-nowrap">
                        {formatINR(deductionTotals.totalOutstandingPaise)}
                      </td>
                      <td colSpan={3} className="py-3 px-3"></td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
            <Pagination
              currentPage={tdsPage}
              totalPages={Math.ceil(sortedRecords.length / tdsLimit) || 1}
              totalItems={sortedRecords.length}
              limit={tdsLimit}
              onPageChange={setTdsPage}
              onLimitChange={(l) => {
                setTdsLimit(l);
                setTdsPage(1);
              }}
              limitOptions={[25, 50, 100]}
            />
          </Card>
        </>
      )}

      {/* Tab 2: TDS Credits Content */}
      {activeTab === 'credits' && (
        <>
          <Card>
            <CardBody className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {/* Search */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search</label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Credit #, Tenant, Co-Owner..."
                      value={creditSearch}
                      onChange={(e) => setCreditSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600"
                    />
                  </div>
                </div>

                {/* Tenant Filter */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tenant</label>
                  <select
                    value={creditCustomerFilter}
                    onChange={(e) => setCreditCustomerFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600 truncate"
                  >
                    <option value="">All Tenants</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company_name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Co-Owner Filter */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Co-Owner</label>
                  <select
                    value={creditOwnerFilter}
                    onChange={(e) => setCreditOwnerFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600 truncate"
                  >
                    <option value="">All Co-Owners</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} [{o.invoice_suffix}]
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <div className="overflow-x-auto">
              {loading ? (
                <div className="p-4">
                  <TableSkeleton rows={5} cols={8} />
                </div>
              ) : sortedCreditSettlements.length === 0 ? (
                <div className="p-8">
                  <EmptyState
                    icon={Wallet}
                    title="No Credit Settlements Found"
                    description="When an invoice's TDS is paid using a tenant's available TDS credit balance, it will be listed in this dedicated table."
                    actionLabel="Record TDS"
                    onAction={() => setIsRecordModalOpen(true)}
                  />
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-purple-50/60 border-b border-purple-200 text-purple-900 font-semibold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th
                        className="py-3 px-3 cursor-pointer hover:bg-purple-100/60 select-none"
                        onClick={() => handleCreditSort('tds_number')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Credit #</span>
                          {creditSortConfig.key === 'tds_number' && (
                            <span className="text-purple-600 font-bold">{creditSortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </div>
                      </th>
                      <th
                        className="py-3 px-3 cursor-pointer hover:bg-purple-100/60 select-none"
                        onClick={() => handleCreditSort('tds_date')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Date</span>
                          {creditSortConfig.key === 'tds_date' && (
                            <span className="text-purple-600 font-bold">{creditSortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </div>
                      </th>
                      <th
                        className="py-3 px-3 cursor-pointer hover:bg-purple-100/60 select-none"
                        onClick={() => handleCreditSort('customer_name')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Tenant</span>
                          {creditSortConfig.key === 'customer_name' && (
                            <span className="text-purple-600 font-bold">{creditSortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </div>
                      </th>
                      <th
                        className="py-3 px-3 cursor-pointer hover:bg-purple-100/60 select-none"
                        onClick={() => handleCreditSort('owner_name')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Co-Owner</span>
                          {creditSortConfig.key === 'owner_name' && (
                            <span className="text-purple-600 font-bold">{creditSortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </div>
                      </th>
                      <th className="py-3 px-3 text-left">
                        <span>Payment Mode</span>
                      </th>
                      <th
                        className="py-3 px-3 text-right cursor-pointer hover:bg-purple-100/60 select-none"
                        onClick={() => handleCreditSort('credit_used_paise')}
                      >
                        <div className="flex items-center justify-end gap-1">
                          <span>Amount Settled</span>
                          {creditSortConfig.key === 'credit_used_paise' && (
                            <span className="text-purple-600 font-bold">{creditSortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </div>
                      </th>
                      <th className="py-3 px-3 text-center">Invoice Settled</th>
                      <th className="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-purple-100 text-slate-700">
                    {sortedCreditSettlements
                      .slice((creditPage - 1) * creditLimit, creditPage * creditLimit)
                      .map((r) => (
                      <tr key={r.id} className="hover:bg-purple-50/40 transition">
                        <td className="py-3 px-3 font-bold text-purple-950 font-mono">
                          {r.tds_number}
                        </td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                          {formatDate(r.tds_date || r.payment_date || r.created_at)}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-900 max-w-[150px] truncate" title={r.customer_name}>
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
                          <div>{formatINR(r.credit_used_paise || r.applied_amount_paise || r.tds_amount_paise)}</div>
                          {r.prior_credit_paise > 0 ? (
                            <div
                              className="text-[10px] text-purple-700 font-semibold mt-0.5 whitespace-nowrap"
                              title={`Initial Credit: ${formatINR(r.prior_credit_paise)} - Applied: ${formatINR(r.credit_used_paise)} = Remaining Balance: ${formatINR(r.credit_balance_after_paise)}`}
                            >
                              {formatINR(r.prior_credit_paise)} − {formatINR(r.credit_used_paise || r.applied_amount_paise || r.tds_amount_paise)} = {formatINR(r.credit_balance_after_paise)} Bal
                            </div>
                          ) : (
                            <div className="text-[10px] text-purple-600 font-medium mt-0.5">
                              Credit Settled
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          {r.invoice_number ? (
                            <button
                              type="button"
                              onClick={() => setViewInvoiceId(r.invoice_id)}
                              className="text-[11px] font-mono font-semibold text-purple-900 bg-purple-100/70 border border-purple-200 px-2 py-0.5 rounded hover:bg-purple-200 transition cursor-pointer"
                            >
                              {r.invoice_number}
                            </button>
                          ) : (
                            <span className="text-slate-400 text-xs italic">Advance Credit</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingTds(r)}
                              title="Edit Credit Settlement Details"
                              className="p-1 hover:bg-purple-100/50 rounded text-purple-700 hover:text-purple-900 cursor-pointer transition"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTds(r)}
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
                            {creditLedgerTotals.tenantCount} {creditLedgerTotals.tenantCount === 1 ? 'Tenant' : 'Tenants'}
                          </span>
                          <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                            {creditLedgerTotals.ownerCount} {creditLedgerTotals.ownerCount === 1 ? 'Co-Owner' : 'Co-Owners'}
                          </span>
                          <span className="text-slate-500 font-medium text-[11px]">
                            ({creditLedgerTotals.count} {creditLedgerTotals.count === 1 ? 'Settlement' : 'Settlements'})
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-extrabold text-purple-950 bg-purple-50/40 whitespace-nowrap">
                        {formatINR(creditLedgerTotals.totalSettledPaise)}
                      </td>
                      <td colSpan={2} className="py-3 px-3"></td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
            <Pagination
              currentPage={creditPage}
              totalPages={Math.ceil(sortedCreditSettlements.length / creditLimit) || 1}
              totalItems={sortedCreditSettlements.length}
              limit={creditLimit}
              onPageChange={setCreditPage}
              onLimitChange={(l) => {
                setCreditLimit(l);
                setCreditPage(1);
              }}
              limitOptions={[25, 50, 100]}
            />
          </Card>
        </>
      )}

      {/* Record TDS Modal */}
      <RecordTdsModal
        isOpen={isRecordModalOpen}
        onClose={() => setIsRecordModalOpen(false)}
        onSuccess={() => {
          fetchTdsRecords();
          fetchCredits();
        }}
      />

      {/* Edit TDS Modal */}
      <EditTdsModal
        isOpen={!!editingTds}
        tdsRecord={editingTds}
        onClose={() => setEditingTds(null)}
        onSuccess={() => {
          fetchTdsRecords();
          fetchCredits();
        }}
      />

      {/* Edit TDS Credit Modal */}
      <EditTdsCreditModal
        isOpen={!!editingCredit}
        creditRecord={editingCredit}
        onClose={() => setEditingCredit(null)}
        onSuccess={() => {
          fetchCredits();
          fetchTdsRecords();
        }}
      />

      {/* Add / Edit Certificate Modal */}
      <AddCertificateModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        tdsRecord={selectedRecord}
        onSuccess={() => {
          fetchTdsRecords();
          fetchCredits();
        }}
      />

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        title={deleteConfirm.title}
        message={deleteConfirm.message}
        confirmText="Delete"
        confirmVariant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteConfirm({ isOpen: false, title: '', message: '', tdsId: null, creditId: null })}
      />

      {/* Receipt Detail Modal */}
      <ReceiptDetailModal
        isOpen={!!viewReceipt}
        onClose={() => setViewReceipt(null)}
        receipt={viewReceipt}
      />

      {/* Invoice Detail Modal */}
      <InvoiceDetailModal
        isOpen={!!viewInvoiceId}
        invoiceId={viewInvoiceId}
        onClose={() => setViewInvoiceId(null)}
      />
    </div>
  );
};

export default TDSList;
