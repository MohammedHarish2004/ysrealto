import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Plus,
  Search,
  Filter,
  Download,
  Eye,
  Trash2,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertCircle,
  Building2,
  Users,
  Mail,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Receipt,
} from 'lucide-react';
import { invoiceService, customerService, ownerService } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { StatCard } from '../../components/StatCard';
import { EmptyState } from '../../components/EmptyState';
import { TableSkeleton } from '../../components/Loader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { formatINR, formatDate, formatBillingMonth, getInvoiceZohoStatus } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import GenerateInvoicesModal from './GenerateInvoicesModal';
import CreateInvoiceModal from './CreateInvoiceModal';
import InvoiceDetailModal from './InvoiceDetailModal';
import { SendEmailModal } from './SendEmailModal';
import { BulkEmailModal } from './BulkEmailModal';
import { RecordPaymentModal } from '../Receipts/RecordPaymentModal';

export const InvoicesList = () => {
  const [invoices, setInvoices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [owners, setOwners] = useState([]);
  const [stats, setStats] = useState({
    totalInvoices: 0,
    totalAmountPaise: 0,
    paidAmountPaise: 0,
    outstandingAmountPaise: 0,
    sentCount: 0,
    unsentCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [tokenConnected, setTokenConnected] = useState(false);
  const [tokenDetails, setTokenDetails] = useState('');
  const [batchSigning, setBatchSigning] = useState(false);
  const [signingInvoiceId, setSigningInvoiceId] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [isSelectAllMode, setIsSelectAllMode] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [sortConfig, setSortConfig] = useState({
    key: 'id',
    direction: 'desc',
  });

  // Filters
  const [billingMonthFilter, setBillingMonthFilter] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [invoiceDateFilter, setInvoiceDateFilter] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [generationTypeFilter, setGenerationTypeFilter] = useState('');
  const [emailStatusFilter, setEmailStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(null);
  const [emailInvoiceId, setEmailInvoiceId] = useState(null);
  const [isBulkEmailOpen, setIsBulkEmailOpen] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    title: '',
    message: '',
    action: null,
  });

  const toast = useToast();
  const navigate = useNavigate();

  const checkToken = useCallback(async () => {
    try {
      const res = await invoiceService.getTokenStatus();
      if (res && res.success) {
        setTokenConnected(!!res.connected);
        if (res.provider) setTokenDetails(res.provider);
      }
    } catch {
      setTokenConnected(false);
    }
  }, []);

  // Load masters (customers & owners) and check token status once on mount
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
        console.error('Error loading master filters:', err);
      }
    };
    loadMasters();
    checkToken();
  }, [checkToken]);

  const fetchInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (billingMonthFilter) params.billing_month = billingMonthFilter;
      if (invoiceDateFilter) params.invoice_date = invoiceDateFilter;
      if (customerFilter) params.customer_id = customerFilter;
      if (ownerFilter) params.owner_id = ownerFilter;
      if (statusFilter && statusFilter !== 'all') params.status = statusFilter;
      if (generationTypeFilter && generationTypeFilter !== 'all') params.generation_type = generationTypeFilter;
      if (emailStatusFilter && emailStatusFilter !== 'all') params.email_status = emailStatusFilter;
      if (searchTerm) params.search = searchTerm;

      const res = await invoiceService.getAll(params);
      if (res && res.success) {
        setInvoices(res.data || []);
        if (res.stats) setStats(res.stats);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [billingMonthFilter, invoiceDateFilter, customerFilter, ownerFilter, statusFilter, generationTypeFilter, emailStatusFilter, searchTerm]);

  useEffect(() => {
    setSelectedIds(new Set());
    setIsSelectAllMode(false);
    fetchInvoices();
  }, [fetchInvoices]);

  const handleSingleSign = async (inv) => {
    if (inv.signature_status === 'signed') {
      toast.info('This invoice is already signed');
      return;
    }

    if (!tokenConnected) {
      toast.error('Watchdata PROXKey USB token is not detected. Please plug in the USB token and click the badge to refresh.');
      return;
    }

    try {
      setSigningInvoiceId(inv.id);
      setBatchSigning(true);
      toast.info(`Signing invoice ${inv.invoice_number} digitally with USB token...`);

      const res = await invoiceService.regeneratePDF(inv.id, { apply_signature: true });
      if (res && res.success) {
        toast.success(`Invoice ${inv.invoice_number} digitally signed!`);
        fetchInvoices();
        checkToken();
      } else if (res?.already_signed) {
        toast.info(res.message || 'This invoice is already signed');
      } else {
        throw new Error(res?.message || 'Failed to sign invoice');
      }
    } catch (err) {
      if (err.message && err.message.toLowerCase().includes('already signed')) {
        toast.info('This invoice is already signed');
      } else {
        toast.error(err.message || `Failed to sign invoice ${inv.invoice_number}`);
      }
    } finally {
      setSigningInvoiceId(null);
      setBatchSigning(false);
    }
  };

  const handleBulkSign = async () => {
    if (selectedIds.size === 0) return;

    if (!tokenConnected) {
      toast.error('Watchdata PROXKey USB token is not detected. Please plug in the USB token and click the badge to refresh.');
      return;
    }

    const selected = invoices.filter((i) => selectedIds.has(i.id));
    const unsigned = selected.filter((i) => i.signature_status !== 'signed');
    if (unsigned.length === 0) {
      toast.info('This invoice is already signed');
      return;
    }
    if (unsigned.length < selected.length) {
      const alreadyCount = selected.length - unsigned.length;
      toast.info(`${alreadyCount} invoice(s) already signed, proceeding with ${unsigned.length} unsigned invoice(s)`);
    }

    const total = unsigned.length;
    setBatchSigning(true);
    toast.info(`Signing digitally: 0 of ${total} invoices...`);

    let signedCount = 0;
    try {
      for (let i = 0; i < total; i++) {
        const inv = unsigned[i];
        setSigningInvoiceId(inv.id);
        toast.info(`Signing digitally: ${i + 1} of ${total} invoices (Now signing ${inv.invoice_number})...`);

        try {
          const res = await invoiceService.regeneratePDF(inv.id, { apply_signature: true });
          if (res && res.success) {
            signedCount++;
            toast.info(`Signing digitally: ${signedCount} of ${total} invoices completed`);
          } else if (res?.already_signed) {
            signedCount++;
          }
        } catch (itemErr) {
          console.error(`Error signing invoice ${inv.invoice_number}:`, itemErr);
          toast.error(`Failed to sign invoice ${inv.invoice_number}: ${itemErr.message}`);
          break; // Stop if cancelled or error
        }
      }

      if (signedCount > 0) {
        toast.success(`Successfully digitally signed ${signedCount} of ${total} invoice(s)!`);
        setSelectedIds(new Set());
        setIsSelectAllMode(false);
        fetchInvoices();
        checkToken();
      }
    } finally {
      setSigningInvoiceId(null);
      setBatchSigning(false);
    }
  };

  const handleDeleteInvoice = (inv) => {
    setDeleteConfirm({
      isOpen: true,
      title: 'Delete Invoice',
      message: `Are you sure you want to delete invoice "${inv.invoice_number}"? This will remove the record and generated PDF.`,
      action: async () => {
        try {
          const res = await invoiceService.delete(inv.id);
          if (res && res.success) {
            toast.success(`Invoice ${inv.invoice_number} deleted`);
            fetchInvoices();
          }
        } catch (err) {
          toast.error(err.message || 'Failed to delete invoice');
        } finally {
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // Track selected invoices
  const selectedInvoicesList = invoices.filter((inv) => selectedIds.has(inv.id));
  const uniqueCustomerIds = new Set(selectedInvoicesList.map((inv) => inv.customer_id));
  const isSingleTenant = uniqueCustomerIds.size === 1 && selectedInvoicesList.length > 0;
  const focusedCustomerId = !isSelectAllMode && isSingleTenant ? selectedInvoicesList[0].customer_id : null;
  const focusedCustomerName = isSingleTenant
    ? (selectedInvoicesList[0].company_name || selectedInvoicesList[0].customer_name || 'Selected Tenant')
    : '';

  // Filter displayed invoices:
  // - When a single customer row is clicked, hide other companies (like before) so user can focus on that customer
  // - When "Select All" is clicked or multiple customers are selected, NEVER hide other companies (keep all visible)
  const displayedInvoices = (!isSelectAllMode && focusedCustomerId)
    ? invoices.filter((inv) => inv.customer_id === focusedCustomerId)
    : invoices;

  const handleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return {
          key,
          direction: prev.direction === 'desc' ? 'asc' : 'desc',
        };
      }
      return { key, direction: 'desc' }; // Latest / highest first on first click
    });
  };

  const sortedInvoices = useMemo(() => {
    if (!sortConfig.key) return displayedInvoices;
    const sorted = [...displayedInvoices].sort((a, b) => {
      let aVal = a[sortConfig.key];
      let bVal = b[sortConfig.key];

      if (sortConfig.key === 'id') {
        aVal = Number(a.id || 0);
        bVal = Number(b.id || 0);
        return sortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal;
      } else if (sortConfig.key === 'tenant') {
        aVal = a.company_name || a.customer_name || '';
        bVal = b.company_name || b.customer_name || '';
      } else if (sortConfig.key === 'owner') {
        aVal = a.owner_name || '';
        bVal = b.owner_name || '';
      } else if (sortConfig.key === 'amount') {
        aVal = Number(a.total_amount_paise || 0);
        bVal = Number(b.total_amount_paise || 0);
      } else if (sortConfig.key === 'paid_amount') {
        aVal = Number(a.paid_amount_paise || 0);
        bVal = Number(b.paid_amount_paise || 0);
      } else if (sortConfig.key === 'tds') {
        aVal = Number(a.tds_amount_paise || 0);
        bVal = Number(b.tds_amount_paise || 0);
      } else if (sortConfig.key === 'date') {
        aVal = a.invoice_date || a.created_at || '';
        bVal = b.invoice_date || b.created_at || '';
      } else if (sortConfig.key === 'signature') {
        aVal = a.signature_status || '';
        bVal = b.signature_status || '';
      } else if (sortConfig.key === 'status') {
        aVal = `${a.status || ''}_${a.email_status || ''}`;
        bVal = `${b.status || ''}_${b.email_status || ''}`;
      } else if (sortConfig.key === 'invoice_number') {
        const parseNum = (str) => {
          const match = String(str || '').match(/^(\d+)(.*)$/);
          return match ? { num: parseInt(match[1], 10), suffix: match[2] || '' } : { num: 0, suffix: String(str || '') };
        };
        const rA = parseNum(aVal);
        const rB = parseNum(bVal);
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

      if (typeof aVal === 'number' && typeof bVal === 'number') {
        if (aVal !== bVal) {
          return sortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal;
        }
        return Number(b.id || 0) - Number(a.id || 0);
      }

      const strA = String(aVal || '').toLowerCase();
      const strB = String(bVal || '').toLowerCase();
      if (strA !== strB) {
        return sortConfig.direction === 'asc'
          ? strA.localeCompare(strB, undefined, { numeric: true })
          : strB.localeCompare(strA, undefined, { numeric: true });
      }
      return Number(b.id || 0) - Number(a.id || 0);
    });
    return sorted;
  }, [displayedInvoices, sortConfig]);

  const renderSortHeader = (label, key, align = 'left') => {
    const isActive = sortConfig.key === key;
    return (
      <button
        type="button"
        onClick={() => handleSort(key)}
        className={`inline-flex items-center gap-1.5 font-semibold text-[10px] uppercase tracking-wider transition select-none group/sort cursor-pointer ${
          align === 'right' ? 'justify-end w-full' : 'justify-start'
        } ${isActive ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'}`}
        title={`Sort by ${label} (${isActive ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'click to sort'})`}
      >
        <span>{label}</span>
        <span className="shrink-0">
          {isActive ? (
            sortConfig.direction === 'asc' ? (
              <ArrowUp className="w-3 h-3 text-blue-600" />
            ) : (
              <ArrowDown className="w-3 h-3 text-blue-600" />
            )
          ) : (
            <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover/sort:text-slate-500 transition" />
          )}
        </span>
      </button>
    );
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
    setIsSelectAllMode(false);
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setIsSelectAllMode(true);
      setSelectedIds(new Set(invoices.map((inv) => inv.id)));
    } else {
      handleClearSelection();
    }
  };

  const handleToggleRow = (id) => {
    setIsSelectAllMode(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    setDeleteConfirm({
      isOpen: true,
      title: `Delete ${count} Selected Invoice${count > 1 ? 's' : ''}`,
      message: `Are you sure you want to delete ${count} selected invoice(s)? This will permanently remove their records and generated PDF files. (Invoices with recorded payments will be preserved).`,
      action: async () => {
        try {
          setBulkDeleting(true);
          const res = await invoiceService.bulkDelete(Array.from(selectedIds));
          if (res && res.success) {
            toast.success(res.message);
            handleClearSelection();
            fetchInvoices();
          }
        } catch (err) {
          toast.error(err.message || 'Failed to delete selected invoices');
        } finally {
          setBulkDeleting(false);
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const handleBulkEmailOpen = () => {
    if (selectedIds.size === 0) return;
    const selectedInvoices = invoices.filter((i) => selectedIds.has(i.id));
    const customerIds = new Set(selectedInvoices.map((i) => i.customer_id));
    if (customerIds.size > 1) {
      toast.error('Please select invoices belonging to a single tenant to send in one consolidated email.');
      return;
    }
    setIsBulkEmailOpen(true);
  };

  const handleDownloadPDF = (inv) => {
    const url = invoiceService.getPDFUrl(inv.id);
    window.open(url, '_blank');
  };

  const handleExportFiltered = () => {
    if (sortedInvoices.length === 0) {
      toast.info('No invoices to export with current filters');
      return;
    }

    const headers = [
      'Invoice #',
      'Invoice Date',
      'Billing Month',
      'Tenant / Company Name',
      'Tenant Email',
      'Co-Owner Name',
      'Owner Suffix',
      'Total Amount (INR)',
      'Paid Amount (INR)',
      'Outstanding Due (INR)',
      'Payment Status',
      'Signature Status',
      'Email Status',
      'Linked Receipt #',
    ];

    const rows = sortedInvoices.map((inv) => [
      `"${inv.invoice_number || ''}"`,
      `"${inv.invoice_date || ''}"`,
      `"${inv.billing_month || ''}"`,
      `"${(inv.customer_company_name || inv.customer_name || '').replace(/"/g, '""')}"`,
      `"${(inv.customer_email || '').replace(/"/g, '""')}"`,
      `"${(inv.owner_name || '').replace(/"/g, '""')}"`,
      `"${inv.owner_suffix || ''}"`,
      ((inv.total_amount_paise || 0) / 100).toFixed(2),
      ((inv.paid_amount_paise || 0) / 100).toFixed(2),
      ((inv.outstanding_amount_paise || 0) / 100).toFixed(2),
      `"${inv.status || 'pending'}"`,
      `"${inv.signature_status || 'unsigned'}"`,
      `"${inv.email_status || 'unsent'}"`,
      `"${inv.linked_receipt_number || ''}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const today = new Date().toISOString().split('T')[0];
    link.href = url;
    link.download = `Invoices_${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${sortedInvoices.length} invoice(s) to Excel/CSV`);
  };

  const hasActiveFilters = Boolean(
    searchTerm ||
    invoiceDateFilter ||
    customerFilter ||
    ownerFilter ||
    statusFilter !== 'all' ||
    generationTypeFilter ||
    emailStatusFilter !== 'all'
  );

  const handleResetFilters = () => {
    const d = new Date();
    setBillingMonthFilter(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    setInvoiceDateFilter('');
    setSearchTerm('');
    setCustomerFilter('');
    setOwnerFilter('');
    setStatusFilter('all');
    setGenerationTypeFilter('');
    setEmailStatusFilter('all');
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Rental Invoices</h1>
            <button
              type="button"
              onClick={checkToken}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition cursor-pointer hover:shadow-xs ${
                tokenConnected
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
              }`}
              title={tokenConnected ? `Connected: ${tokenDetails || 'Watchdata PROXKey USB CCID Key'} (Click to refresh)` : 'USB token not detected (Click to refresh)'}
            >
              <span className={`w-2 h-2 rounded-full ${tokenConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
              <span>{tokenConnected ? 'PROXKey USB Connected' : 'USB Token Not Detected'}</span>
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Multi-owner distribution invoices with professional PDF generation and digital signature stamps
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            icon={Download}
            onClick={handleExportFiltered}
            title="Export currently filtered invoices to Excel / CSV"
          >
            Export ({sortedInvoices.length})
          </Button>

          <Button
            variant="outline"
            size="sm"
            icon={Plus}
            onClick={() => setIsCreateOpen(true)}
          >
            Create Invoice
          </Button>

          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => setIsGenerateOpen(true)}
          >
            Generate Monthly Invoices
          </Button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4">
        <StatCard
          title="Invoices in Selection"
          value={stats.totalInvoices}
          icon={FileText}
          variant="blue"
          subtitle={`${stats.sentCount || 0} Sent • ${stats.unsentCount || 0} Not Sent`}
        />
        <StatCard
          title="Total Billed"
          value={formatINR(stats.totalAmountPaise)}
          icon={Building2}
          variant="purple"
          subtitle="Customer shared rental total"
        />
        <StatCard
          title="Outstanding Balance"
          value={formatINR(stats.outstandingAmountPaise)}
          icon={Clock}
          variant="amber"
          subtitle="Pending customer payment"
        />
        <StatCard
          title="Total Paid"
          value={formatINR(stats.paidAmountPaise)}
          icon={CheckCircle2}
          variant="green"
          subtitle="Recorded via Receipts"
        />
      </div>

      {/* Filters Card */}
      <Card>
        <CardBody className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {/* Search */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Invoice # or name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
            </div>

            {/* Billing Month */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-500">Billing Month</label>
                {billingMonthFilter && (
                  <button
                    type="button"
                    onClick={() => setBillingMonthFilter('')}
                    className="text-[10px] text-blue-600 hover:text-blue-800 font-medium"
                  >
                    All Months
                  </button>
                )}
              </div>
              <input
                type="month"
                value={billingMonthFilter}
                onChange={(e) => setBillingMonthFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium"
              />
            </div>

            {/* Invoice Date */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-500">Invoice Date</label>
                {invoiceDateFilter && (
                  <button
                    type="button"
                    onClick={() => setInvoiceDateFilter('')}
                    className="text-[10px] text-blue-600 hover:text-blue-800 font-medium"
                  >
                    Clear Date
                  </button>
                )}
              </div>
              <input
                type="date"
                value={invoiceDateFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setInvoiceDateFilter(val);
                  if (val && val.length >= 7) {
                    setBillingMonthFilter(val.slice(0, 7));
                  }
                }}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium"
              />
            </div>

            {/* Generation Type Filter */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Invoice Type</label>
              <select
                value={generationTypeFilter}
                onChange={(e) => setGenerationTypeFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="">All Types (Monthly & Manual)</option>
                <option value="monthly">Monthly Batch Only</option>
                <option value="manual">Manual Invoice Only</option>
              </select>
            </div>

            {/* Customer Filter */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tenant (Customer)</label>
              <select
                value={customerFilter}
                onChange={(e) => setCustomerFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 truncate"
              >
                <option value="">All Tenants</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name} {c.email ? `(${c.email})` : ''}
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
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 truncate"
              >
                <option value="">All {owners.length} Co-Owners</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} [{o.invoice_suffix}]
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Payment Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="partially_paid">Partially Paid</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>

            {/* Email Tracking Filter */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Email Tracking</label>
              <select
                value={emailStatusFilter}
                onChange={(e) => setEmailStatusFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="all">All Email Status ({stats.totalInvoices || 0})</option>
                <option value="sent">Sent ({stats.sentCount || 0})</option>
                <option value="unsent">Not Sent ({stats.unsentCount || 0})</option>
              </select>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Invoices Table */}
      <Card>
        <CardHeader
          title="Generated Invoices"
          subtitle={`Showing ${invoices.length} invoices matching active filters`}
          action={
            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                  className="text-slate-600 hover:text-slate-900 border-slate-300"
                >
                  Reset Filters
                </Button>
              )}
              {selectedIds.size > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md">
                    {selectedIds.size} selected
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleClearSelection}
                  >
                    Clear
                  </Button>
                  {isSingleTenant ? (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={Mail}
                      onClick={handleBulkEmailOpen}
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
                  <Button
                    variant="outline"
                    size="sm"
                    icon={ShieldCheck}
                    onClick={handleBulkSign}
                    isLoading={batchSigning}
                    className="text-emerald-700 border-emerald-300 hover:bg-emerald-50 bg-white"
                  >
                    Sign Invoices ({selectedIds.size})
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    icon={Trash2}
                    isLoading={bulkDeleting}
                    onClick={handleBulkDelete}
                  >
                    Delete Selected ({selectedIds.size})
                  </Button>
                </div>
              )}
            </div>
          }
        />
        <CardBody className="p-0">
          {selectedIds.size > 0 && (
            <div className="bg-amber-50/90 border-b border-amber-200 px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-bold text-amber-950 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  {isSingleTenant
                    ? `${selectedIds.size} of ${displayedInvoices.length} selected for:`
                    : `${selectedIds.size} of ${displayedInvoices.length} invoice(s) selected`}
                </span>
                {isSingleTenant && focusedCustomerName && (
                  <span className="font-bold text-blue-900 bg-blue-100/90 border border-blue-300 px-2.5 py-0.5 rounded-full">
                    {focusedCustomerName}
                  </span>
                )}
                {isSingleTenant && invoices.length > displayedInvoices.length && (
                  <span className="text-amber-800/90 text-[11px] font-medium bg-amber-100/80 px-2 py-0.5 rounded border border-amber-200">
                    {invoices.length - displayedInvoices.length} other company invoice(s) hidden to prevent overlap
                  </span>
                )}
             
                {selectedIds.size < displayedInvoices.length && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set(displayedInvoices.map((inv) => inv.id)))}
                    className="text-amber-900 underline hover:text-black font-semibold cursor-pointer"
                  >
                    Select all {displayedInvoices.length}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="text-slate-600 underline hover:text-slate-900 cursor-pointer font-medium ml-1"
                >
                  Clear (show all {invoices.length} invoices)
                </button>
              </div>
              
            </div>
          )}
          {loading ? (
            <div className="p-6">
              <TableSkeleton rows={5} cols={8} />
            </div>
          ) : invoices.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No invoices found"
              description={
                billingMonthFilter
                  ? `No invoices have been generated for ${formatBillingMonth(billingMonthFilter)} yet. Click "Generate Monthly Invoices" to create invoices for all active tenants divided equally among the 5 co-owners.`
                  : 'Try selecting a different filter or generate monthly invoices.'
              }
              actionLabel="Generate Monthly Invoices"
              onAction={() => setIsGenerateOpen(true)}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                  <tr>
                    <th className="px-4 py-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={sortedInvoices.length > 0 && selectedIds.size === sortedInvoices.length}
                        ref={(el) => {
                          if (el) {
                            el.indeterminate = selectedIds.size > 0 && selectedIds.size < sortedInvoices.length;
                          }
                        }}
                        onChange={handleSelectAll}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </th>
                    <th className="px-5 py-3">{renderSortHeader('Invoice', 'invoice_number')}</th>
                    <th className="px-5 py-3">{renderSortHeader('Date', 'date')}</th>
                    <th className="px-5 py-3">{renderSortHeader('Tenant', 'tenant')}</th>
                    <th className="px-5 py-3">{renderSortHeader('Co-Owner', 'owner')}</th>
                    <th className="px-5 py-3 text-right">{renderSortHeader('Total Amount', 'amount', 'right')}</th>
                    <th className="px-5 py-3 text-right">{renderSortHeader('Paid Amount', 'paid_amount', 'right')}</th>
                    <th className="px-5 py-3 text-right">{renderSortHeader('TDS', 'tds', 'right')}</th>
                    <th className="px-5 py-3">{renderSortHeader('Signature', 'signature')}</th>
                    <th className="px-5 py-3 min-w-[220px] whitespace-nowrap">{renderSortHeader('Status', 'status')}</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedInvoices.map((inv) => (
                    <tr
                      key={inv.id}
                      className={`hover:bg-slate-50/80 transition group ${
                        selectedIds.has(inv.id) ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      {/* Checkbox Column */}
                      <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(inv.id)}
                          onChange={() => handleToggleRow(inv.id)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      {/* Invoice Number & Type Badge */}
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-slate-900">
                            {inv.invoice_number}
                          </span>
                          {inv.generation_type === 'manual' ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200">
                              Manual
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-sky-50 text-sky-700 border border-sky-200">
                              Monthly
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Month & Date */}
                      <td className="px-5 py-3">
                        <span className="text-[10px] text-slate-400 font-mono block">
                          {formatDate(inv.invoice_date)} • Due: {formatDate(inv.due_date)}
                        </span>
                      </td>

                      {/* Customer */}
                      <td className="px-5 py-3">
                        <span title={inv.customer_company_name} className="font-medium text-slate-900 block truncate max-w-xs">
                          {inv.customer_company_name ? inv.customer_company_name.slice(0,13) + "..." : ''}
                        </span>
                        <span title={inv.customer_email} className="text-[10px] text-slate-400 block">{inv.customer_email ? inv.customer_email.slice(0,15) + "..." : '—'}</span>
                      </td>

                      {/* Co-Owner */}
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded bg-blue-50 text-blue-700 font-bold font-mono text-[10px] flex items-center justify-center border border-blue-200">
                            {inv.owner_suffix}
                          </span>
                          <span title={inv.owner_name} className="font-medium text-slate-800 truncate max-w-[150px]">
                            {inv.owner_name ? inv.owner_name.slice(0,13) + "..." : ''}
                          </span>
                        </div>
                      </td>

                      {/* Total Amount */}
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900 block">
                          {formatINR(inv.total_amount_paise)}
                        </span>
                      </td>

                      {/* Paid Amount */}
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {inv.paid_amount_paise > 0 ? (
                          <span className="font-mono font-bold text-emerald-700 block">
                            {formatINR(inv.paid_amount_paise)}
                          </span>
                        ) : (
                          <span className="font-mono font-medium text-slate-400 block">
                            ₹0.00
                          </span>
                        )}
                      </td>

                      {/* TDS Amount */}
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <span className="font-mono font-medium text-amber-800 block">
                          {formatINR(inv.tds_amount_paise || 0)}
                        </span>
                      </td>

                      {/* Signature Status */}
                      <td className="px-5 py-3">
                        <Badge
                          variant={inv.signature_status === 'signed' ? 'success' : 'default'}
                          size="sm"
                          dot
                        >
                          {inv.signature_status === 'signed' ? 'Digitally Signed' : 'Unsigned'}
                        </Badge>
                      </td>

                      {/* Status - Single Clean Line */}
                      <td className="px-5 py-3 whitespace-nowrap">
                        {(() => {
                          const zoho = getInvoiceZohoStatus(inv);
                          return (
                            <div className="inline-flex items-center gap-2 whitespace-nowrap">
                              <Badge
                                variant={zoho.variant}
                                size="sm"
                                dot
                                className="whitespace-nowrap font-medium"
                              >
                                {zoho.label}
                              </Badge>
                              {inv.email_status === 'sent' ? (
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded whitespace-nowrap"
                                  title={`Emailed to ${inv.last_emailed_to || inv.customer_email || 'tenant'}${inv.emailed_at ? ` on ${formatDate(inv.emailed_at)}` : ''}`}
                                >
                                  <Mail className="w-3 h-3 text-emerald-600 shrink-0" />
                                  Sent
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 bg-slate-50 border border-slate-200/80 px-2 py-0.5 rounded whitespace-nowrap">
                                  <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                  Not Sent
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleSingleSign(inv)}
                            disabled={batchSigning}
                            className={`p-1.5 rounded transition ${
                              inv.signature_status === 'signed'
                                ? 'text-emerald-600 hover:bg-emerald-50'
                                : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={inv.signature_status === 'signed' ? 'Already digitally signed' : 'Digitally sign with PROXKey USB token'}
                          >
                            {signingInvoiceId === inv.id ? (
                              <RefreshCw className="w-4 h-4 text-emerald-600 animate-spin" />
                            ) : (
                              <ShieldCheck className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            onClick={() => setSelectedInvoiceId(inv.id)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition"
                            title="View Invoice Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDownloadPDF(inv)}
                            className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded transition"
                            title="Download PDF"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setEmailInvoiceId(inv.id)}
                            className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition"
                            title="Send Invoice via Email"
                          >
                            <Mail className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              if (inv.status === 'paid' || inv.outstanding_amount_paise === 0) {
                                toast.info(`Invoice ${inv.invoice_number} is already fully paid`);
                                return;
                              }
                              setPaymentInvoice(inv);
                            }}
                            className={`p-1.5 rounded transition ${
                              inv.status === 'paid' || inv.outstanding_amount_paise === 0
                                ? 'text-slate-300 cursor-not-allowed opacity-50'
                                : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'
                            }`}
                            title={
                              inv.status === 'paid' || inv.outstanding_amount_paise === 0
                                ? 'Invoice is fully paid (Receipt already recorded)'
                                : 'Record Payment Receipt (TDS 31.2%)'
                            }
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                          {(inv.status === 'pending' || inv.status === 'overdue') && inv.paid_amount_paise === 0 && (
                            <button
                              onClick={() => handleDeleteInvoice(inv)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                              title="Delete Invoice"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Generate Invoices Modal */}
      <GenerateInvoicesModal
        isOpen={isGenerateOpen}
        onClose={() => setIsGenerateOpen(false)}
        onSuccess={() => fetchInvoices()}
        customers={customers}
        owners={owners}
      />

      {/* Manual Create Invoice Modal */}
      <CreateInvoiceModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={() => fetchInvoices()}
        customers={customers}
        owners={owners}
        tokenConnected={tokenConnected}
      />

      {/* Invoice Details Modal */}
      <InvoiceDetailModal
        isOpen={!!selectedInvoiceId}
        invoiceId={selectedInvoiceId}
        onClose={() => setSelectedInvoiceId(null)}
        onRefresh={() => fetchInvoices()}
      />

      {/* Send Email Modal */}
      <SendEmailModal
        isOpen={!!emailInvoiceId}
        invoiceId={emailInvoiceId}
        onClose={() => setEmailInvoiceId(null)}
        onSuccess={() => fetchInvoices()}
      />

      {/* Bulk Send Email Modal */}
      <BulkEmailModal
        isOpen={isBulkEmailOpen}
        invoiceIds={Array.from(selectedIds)}
        onClose={() => setIsBulkEmailOpen(false)}
        onSuccess={() => {
          handleClearSelection();
          fetchInvoices();
        }}
      />

      {/* Record Payment Modal */}
      <RecordPaymentModal
        isOpen={!!paymentInvoice}
        initialInvoice={paymentInvoice}
        onClose={() => setPaymentInvoice(null)}
        onSuccess={() => fetchInvoices()}
      />

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        title={deleteConfirm.title}
        message={deleteConfirm.message}
        confirmText="Delete Invoice"
        confirmVariant="danger"
        onConfirm={deleteConfirm.action}
        onCancel={() => setDeleteConfirm((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export default InvoicesList;
