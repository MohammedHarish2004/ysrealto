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
  Calculator,
  Pencil,
} from 'lucide-react';
import { invoiceService, customerService, ownerService } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { StatCard } from '../../components/StatCard';
import { TaxYearFilter } from '../../components/TaxYearFilter';
import { EmptyState } from '../../components/EmptyState';
import { TableSkeleton } from '../../components/Loader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Pagination } from '../../components/Pagination';
import { formatINR, formatDate, formatBillingMonth, getInvoiceZohoStatus } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import GenerateInvoicesModal from './GenerateInvoicesModal';
import CreateInvoiceModal from './CreateInvoiceModal';
import InvoiceDetailModal from './InvoiceDetailModal';
import EditInvoiceModal from './EditInvoiceModal';
import { SendEmailModal } from './SendEmailModal';
import { BulkEmailModal } from './BulkEmailModal';
import { RecordPaymentModal } from '../Receipts/RecordPaymentModal';
import { RecordTdsModal } from '../TDS/RecordTdsModal';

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
  const [taxYearFilter, setTaxYearFilter] = useState({ year: 2026, quarter: '' });
  const [invoiceDateFilter, setInvoiceDateFilter] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [rentStatusFilter, setRentStatusFilter] = useState('all');
  const [tdsStatusFilter, setTdsStatusFilter] = useState('all');
  const [generationTypeFilter, setGenerationTypeFilter] = useState('');
  const [emailStatusFilter, setEmailStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Modals
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(null);
  const [emailInvoiceId, setEmailInvoiceId] = useState(null);
  const [isBulkEmailOpen, setIsBulkEmailOpen] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState(null);
  const [tdsInvoice, setTdsInvoice] = useState(null);
  const [editingInvoice, setEditingInvoice] = useState(null);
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
      if (taxYearFilter?.dateFrom) params.from_date = taxYearFilter.dateFrom;
      if (taxYearFilter?.dateTo) params.to_date = taxYearFilter.dateTo;
      if (billingMonthFilter && !taxYearFilter?.dateFrom) params.billing_month = billingMonthFilter;
      if (invoiceDateFilter && !taxYearFilter?.dateFrom) params.invoice_date = invoiceDateFilter;
      if (customerFilter) params.customer_id = customerFilter;
      if (ownerFilter) params.owner_id = ownerFilter;
      if (generationTypeFilter && generationTypeFilter !== 'all') params.generation_type = generationTypeFilter;
      if (emailStatusFilter && emailStatusFilter !== 'all') params.email_status = emailStatusFilter;
      if (searchTerm) params.search = searchTerm;
      params.page = currentPage;
      params.limit = itemsPerPage;

      const res = await invoiceService.getAll(params);
      if (res && res.success) {
        setInvoices(res.data || []);
        if (res.stats) setStats(res.stats);
        if (res.pagination) setPagination(res.pagination);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [billingMonthFilter, taxYearFilter, invoiceDateFilter, customerFilter, ownerFilter, generationTypeFilter, emailStatusFilter, searchTerm, currentPage, itemsPerPage]);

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
  // - Focus on customer if single selected
  // - Filter by Rent Payment Status (Paid, Partial, Not Paid including Overdue, Overdue only)
  // - Filter by TDS Status (Paid, Not Paid, Certificate Received)
  const displayedInvoices = useMemo(() => {
    let list = invoices;

    if (!isSelectAllMode && focusedCustomerId) {
      list = list.filter((inv) => inv.customer_id === focusedCustomerId);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return list.filter((inv) => {
      const tot = inv.total_amount_paise || 0;
      const tdsReq = inv.tds_amount_paise || Math.round(tot * 0.312);
      const rAmt = inv.rent_amount_paise || Math.max(0, tot - tdsReq);
      const rPaid = inv.paid_amount_paise || 0;
      const rBal = Math.max(0, rAmt - rPaid);

      const tdsOut = inv.tds_outstanding_paise !== undefined && inv.tds_outstanding_paise !== null 
        ? inv.tds_outstanding_paise 
        : tdsReq;
      const pTds = Math.max(0, tdsReq - tdsOut);

      const dueDateObj = inv.due_date ? new Date(inv.due_date) : null;
      if (dueDateObj) dueDateObj.setHours(0, 0, 0, 0);
      const isOverdue = rBal > 0 && dueDateObj && dueDateObj.getTime() < today.getTime();

      // Rent status filtering
      if (rentStatusFilter === 'paid') {
        if (rBal > 0 || rAmt === 0) return false;
      } else if (rentStatusFilter === 'partial') {
        if (!(rPaid > 0 && rBal > 0)) return false;
      } else if (rentStatusFilter === 'not_paid') {
        // "if i give not paid means overdue also need to show"
        if (rBal === 0) return false;
      } else if (rentStatusFilter === 'overdue') {
        // "and select overdue means only overdue need to show not other not paid"
        if (!isOverdue) return false;
      }

      // TDS status filtering
      if (tdsStatusFilter === 'paid') {
        if (!(pTds >= tdsReq && tdsReq > 0)) return false;
      } else if (tdsStatusFilter === 'not_paid') {
        if (pTds > 0) return false;
      } else if (tdsStatusFilter === 'certificate_received') {
        if (!((inv.tds_refunded_paise || 0) > 0)) return false;
      }

      return true;
    });
  }, [invoices, isSelectAllMode, focusedCustomerId, rentStatusFilter, tdsStatusFilter]);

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
      } else if (sortConfig.key === 'rent_amount') {
        aVal = Number(a.rent_amount_paise || Math.max(0, (a.total_amount_paise || 0) - (a.tds_amount_paise || Math.round((a.total_amount_paise || 0) * 0.312))));
        bVal = Number(b.rent_amount_paise || Math.max(0, (b.total_amount_paise || 0) - (b.tds_amount_paise || Math.round((b.total_amount_paise || 0) * 0.312))));
      } else if (sortConfig.key === 'paid_amount') {
        aVal = Number(a.paid_amount_paise || 0);
        bVal = Number(b.paid_amount_paise || 0);
      } else if (sortConfig.key === 'rent_balance') {
        const rA = Number(a.rent_amount_paise || Math.max(0, (a.total_amount_paise || 0) - (a.tds_amount_paise || Math.round((a.total_amount_paise || 0) * 0.312))));
        const rB = Number(b.rent_amount_paise || Math.max(0, (b.total_amount_paise || 0) - (b.tds_amount_paise || Math.round((b.total_amount_paise || 0) * 0.312))));
        aVal = Math.max(0, rA - (a.paid_amount_paise || 0));
        bVal = Math.max(0, rB - (b.paid_amount_paise || 0));
      } else if (sortConfig.key === 'tds') {
        aVal = Number(a.tds_amount_paise || Math.round((a.total_amount_paise || 0) * 0.312));
        bVal = Number(b.tds_amount_paise || Math.round((b.total_amount_paise || 0) * 0.312));
      } else if (sortConfig.key === 'paid_tds') {
        const tReqA = Number(a.tds_amount_paise || Math.round((a.total_amount_paise || 0) * 0.312));
        const tReqB = Number(b.tds_amount_paise || Math.round((b.total_amount_paise || 0) * 0.312));
        const tOutA = a.tds_outstanding_paise !== undefined && a.tds_outstanding_paise !== null ? Number(a.tds_outstanding_paise) : tReqA;
        const tOutB = b.tds_outstanding_paise !== undefined && b.tds_outstanding_paise !== null ? Number(b.tds_outstanding_paise) : tReqB;
        aVal = Math.max(0, tReqA - tOutA);
        bVal = Math.max(0, tReqB - tOutB);
      } else if (sortConfig.key === 'tds_withheld') {
        const tReqA = Number(a.tds_amount_paise || Math.round((a.total_amount_paise || 0) * 0.312));
        const tReqB = Number(b.tds_amount_paise || Math.round((b.total_amount_paise || 0) * 0.312));
        aVal = Math.max(0, tReqA - (a.tds_refunded_paise || 0));
        bVal = Math.max(0, tReqB - (b.tds_refunded_paise || 0));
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

  const tableTotals = useMemo(() => {
    let grossTotalPaise = 0;
    let rentAmountPaise = 0;
    let paidAmountPaise = 0;
    let rentBalancePaise = 0;
    let tdsTotalPaise = 0;
    let paidTdsPaise = 0;
    let tdsOutstandingPaise = 0;

    const tenantSet = new Set();
    const ownerSet = new Set();

    sortedInvoices.forEach((inv) => {
      const totalPaise = inv.total_amount_paise || 0;
      const tdsRequired = inv.tds_amount_paise || Math.round(totalPaise * 0.312);
      const rentAmount = inv.rent_amount_paise || Math.max(0, totalPaise - tdsRequired);
      const rentPaid = inv.paid_amount_paise || 0;
      const rentBalance = Math.max(0, rentAmount - rentPaid);
      const tdsOutstanding =
        inv.tds_outstanding_paise !== undefined && inv.tds_outstanding_paise !== null
          ? inv.tds_outstanding_paise
          : tdsRequired;
      const paidTds = Math.max(0, tdsRequired - tdsOutstanding);

      grossTotalPaise += totalPaise;
      rentAmountPaise += rentAmount;
      paidAmountPaise += rentPaid;
      rentBalancePaise += rentBalance;
      tdsTotalPaise += tdsRequired;
      paidTdsPaise += paidTds;
      tdsOutstandingPaise += tdsOutstanding;

      if (inv.customer_id) tenantSet.add(inv.customer_id);
      else if (inv.customer_name) tenantSet.add(inv.customer_name);

      if (inv.owner_id) ownerSet.add(inv.owner_id);
      else if (inv.owner_name) ownerSet.add(inv.owner_name);
    });

    return {
      grossTotalPaise,
      rentAmountPaise,
      paidAmountPaise,
      rentBalancePaise,
      tdsTotalPaise,
      paidTdsPaise,
      tdsOutstandingPaise,
      tenantCount: tenantSet.size,
      ownerCount: ownerSet.size,
      invoiceCount: sortedInvoices.length,
    };
  }, [sortedInvoices]);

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

  const hasActiveFilters = Boolean(
    searchTerm ||
    taxYearFilter?.quarter ||
    invoiceDateFilter ||
    customerFilter ||
    ownerFilter ||
    rentStatusFilter !== 'all' ||
    tdsStatusFilter !== 'all' ||
    generationTypeFilter ||
    emailStatusFilter !== 'all'
  );

  const handleResetFilters = () => {
    const d = new Date();
    setBillingMonthFilter(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    setTaxYearFilter({ year: 2026, quarter: '' });
    setInvoiceDateFilter('');
    setSearchTerm('');
    setCustomerFilter('');
    setOwnerFilter('');
    setRentStatusFilter('all');
    setTdsStatusFilter('all');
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

            {/* Tax Year Filter */}
            <TaxYearFilter
              value={taxYearFilter}
              onChange={(val) => {
                setTaxYearFilter(val);
                if (val.quarter) {
                  setBillingMonthFilter('');
                  setInvoiceDateFilter('');
                }
              }}
            />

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

            {/* Rent Payment Status Filter */}
            <div>
              <label className="block text-[11px] font-semibold text-emerald-900 mb-1">Rent Payment Status</label>
              <select
                value={rentStatusFilter}
                onChange={(e) => setRentStatusFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-emerald-50/20 font-medium"
              >
                <option value="all">All Rent Statuses</option>
                <option value="paid">Rent Paid</option>
                <option value="partial">Rent Partial</option>
                <option value="not_paid">Rent Not Paid (Includes Overdue)</option>
                <option value="overdue">Rent Overdue Only</option>
              </select>
            </div>

            {/* TDS Status Filter */}
            <div>
              <label className="block text-[11px] font-semibold text-amber-900 mb-1">TDS Status</label>
              <select
                value={tdsStatusFilter}
                onChange={(e) => setTdsStatusFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-amber-600 bg-amber-50/20 font-medium"
              >
                <option value="all">All TDS Statuses</option>
                <option value="paid">TDS Paid / Recorded</option>
                <option value="not_paid">TDS Not Paid / Pending</option>
                <option value="certificate_received">Form 16A Certificate Received</option>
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
          subtitle={`Showing ${sortedInvoices.length} invoices matching active filters`}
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
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                  {/* Category Grouping Row */}
                  <tr className="border-b border-slate-200 text-[11px] font-bold">
                    <th colSpan={6} className="py-2 px-3 text-center text-slate-700 bg-slate-100/70 tracking-wider border-r-2 border-slate-300">
                      Invoice Details
                    </th>
                    <th colSpan={3} className="py-2 px-3 text-center text-emerald-900 bg-emerald-50/80 tracking-wider border-r-2 border-slate-300">
                      Rent Breakdown
                    </th>
                    <th colSpan={3} className="py-2 px-3 text-center text-amber-900 bg-amber-50/80 tracking-wider border-r-2 border-slate-300">
                      TDS Breakdown
                    </th>
                    <th colSpan={2} className="py-2 px-3 text-center text-slate-700 bg-slate-100/70 tracking-wider">
                      Signature & Actions
                    </th>
                  </tr>

                  {/* Individual Column Headers */}
                  <tr className="bg-slate-50/90 text-slate-600">
                    <th className="px-3 py-2.5 w-10 text-center">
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
                    <th className="px-3 py-2.5">{renderSortHeader('Invoice #', 'invoice_number')}</th>
                    <th className="px-3 py-2.5">{renderSortHeader('Date', 'date')}</th>
                    <th className="px-3 py-2.5">{renderSortHeader('Tenant', 'tenant')}</th>
                    <th className="px-3 py-2.5">{renderSortHeader('Co-Owner', 'owner')}</th>
                    <th className="px-3 py-2.5 text-right border-r-2 border-slate-300">
                      {renderSortHeader('Total Amount', 'amount', 'right')}
                    </th>

                    {/* Rent Breakdown */}
                    <th className="px-3 py-2.5 text-right bg-emerald-50/20">
                      {renderSortHeader('Rent Amount', 'rent_amount', 'right')}
                    </th>
                    <th className="px-3 py-2.5 text-right bg-emerald-50/20">
                      {renderSortHeader('Rent Paid', 'paid_amount', 'right')}
                    </th>
                    <th className="px-3 py-2.5 text-right bg-emerald-50/20 border-r-2 border-slate-300">
                      {renderSortHeader('Rent Balance', 'rent_balance', 'right')}
                    </th>

                    {/* TDS Breakdown */}
                    <th className="px-3 py-2.5 text-right bg-amber-50/20">
                      {renderSortHeader('TDS Amount', 'tds', 'right')}
                    </th>
                    <th className="px-3 py-2.5 text-right bg-amber-50/20">
                      {renderSortHeader('Paid TDS', 'paid_tds', 'right')}
                    </th>
                    <th className="px-3 py-2.5 text-right bg-amber-50/20 border-r-2 border-slate-300">
                      {renderSortHeader('TDS Withheld', 'tds_withheld', 'right')}
                    </th>

                    <th className="px-3 py-2.5 whitespace-nowrap">{renderSortHeader('Signature & Email', 'signature')}</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedInvoices.map((inv) => {
                    const totalPaise = inv.total_amount_paise || 0;
                    const tdsRequired = inv.tds_amount_paise || Math.round(totalPaise * 0.312);
                    const rentAmount = inv.rent_amount_paise || Math.max(0, totalPaise - tdsRequired);
                    const rentPaid = inv.paid_amount_paise || 0;
                    const rentBalance = Math.max(0, rentAmount - rentPaid);

                    const tdsOutstanding = inv.tds_outstanding_paise !== undefined && inv.tds_outstanding_paise !== null
                      ? inv.tds_outstanding_paise
                      : tdsRequired;
                    const paidTds = Math.max(0, tdsRequired - tdsOutstanding);
                    const tdsWithheld = Math.max(0, tdsRequired - (inv.tds_refunded_paise || 0));

                    const isRentFullyPaid = rentBalance === 0 && rentAmount > 0;
                    const isRentPartial = rentPaid > 0 && rentBalance > 0;
                    const isTdsFullyPaid = paidTds >= tdsRequired && tdsRequired > 0;
                    const isBothPaid = isRentFullyPaid && isTdsFullyPaid;
                    const isAnyPaid = rentPaid > 0 || paidTds > 0 || (inv.tds_refunded_paise || 0) > 0;

                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const dueDateObj = inv.due_date ? new Date(inv.due_date) : null;
                    if (dueDateObj) dueDateObj.setHours(0, 0, 0, 0);

                    let overdueDays = 0;
                    let dueInDays = 0;
                    let isRentOverdue = false;
                    let isDueToday = false;

                    if (dueDateObj && rentBalance > 0) {
                      const diffTime = today.getTime() - dueDateObj.getTime();
                      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
                      if (diffDays > 0) {
                        isRentOverdue = true;
                        overdueDays = diffDays;
                      } else if (diffDays === 0) {
                        isDueToday = true;
                      } else {
                        dueInDays = Math.abs(diffDays);
                      }
                    }

                    // Row styling based on user request:
                    // Paid row completely in green, partial in amber, overdue in red, not paid in grey
                    let rowBgClass = 'bg-slate-50/70 hover:bg-slate-100/80 border-l-4 border-l-slate-300 text-slate-800';
                    if (selectedIds.has(inv.id)) {
                      rowBgClass = 'bg-blue-100/70 hover:bg-blue-100 border-l-4 border-l-blue-500 text-slate-900';
                    } else if (isRentFullyPaid) {
                      rowBgClass = 'bg-emerald-50/80 hover:bg-emerald-100/70 border-l-4 border-l-emerald-500 text-slate-900';
                    } else if (isRentOverdue) {
                      rowBgClass = 'bg-rose-50/80 hover:bg-rose-100/70 border-l-4 border-l-rose-500 text-slate-900';
                    } else if (isRentPartial) {
                      rowBgClass = 'bg-amber-50/80 hover:bg-amber-100/70 border-l-4 border-l-amber-500 text-slate-900';
                    }

                    return (
                      <tr
                        key={inv.id}
                        className={`transition group ${rowBgClass}`}
                      >
                        {/* Checkbox Column */}
                        <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.has(inv.id)}
                            onChange={() => handleToggleRow(inv.id)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>

                        {/* Invoice Number & Type Badge */}
                        <td className="px-3 py-2.5 whitespace-nowrap">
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
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="text-[10px] text-slate-500 font-mono block">
                            {formatDate(inv.invoice_date)}
                          </span>
                          <span className="text-[9px] text-slate-400 block font-mono">
                            Due: {formatDate(inv.due_date)}
                          </span>
                        </td>

                        {/* Customer */}
                        <td className="px-3 py-2.5">
                          <span title={inv.customer_company_name} className="font-medium text-slate-900 block truncate max-w-[130px]">
                            {inv.customer_company_name ? inv.customer_company_name.slice(0, 13) + '...' : ''}
                          </span>
                          <span title={inv.customer_email} className="text-[10px] text-slate-400 block truncate max-w-[130px]">
                            {inv.customer_email ? inv.customer_email.slice(0, 15) + '...' : '—'}
                          </span>
                        </td>

                        {/* Co-Owner */}
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded bg-blue-50 text-blue-700 font-bold font-mono text-[10px] flex items-center justify-center border border-blue-200 shrink-0">
                              {inv.owner_suffix}
                            </span>
                            <span title={inv.owner_name} className="font-medium text-slate-800 truncate max-w-[110px]">
                              {inv.owner_name ? inv.owner_name.slice(0, 11) + '...' : ''}
                            </span>
                          </div>
                        </td>

                        {/* Total Amount + Below Text */}
                        <td className="px-3 py-2.5 text-right whitespace-nowrap border-r-2 border-slate-300">
                          <span className="font-mono font-bold text-slate-900 block">
                            {formatINR(totalPaise)}
                          </span>
                          {isBothPaid ? (
                            <span className="text-[10px] text-emerald-700 font-semibold block">Fully Paid</span>
                          ) : isAnyPaid ? (
                            <span className="text-[10px] text-amber-600 font-semibold block">Partially Paid</span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-medium block">Unpaid</span>
                          )}
                        </td>

                        {/* Rent Amount */}
                        <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono text-slate-800">
                          {formatINR(rentAmount)}
                        </td>

                        {/* Rent Paid + Below Text */}
                        <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono font-bold">
                          <span className={rentPaid > 0 ? 'text-emerald-700' : 'text-slate-400 font-medium'}>
                            {formatINR(rentPaid)}
                          </span>
                          {isRentFullyPaid ? (
                            <span className="text-[10px] text-emerald-700 font-semibold block">Paid</span>
                          ) : rentPaid === 0 ? (
                            <span className="text-[10px] text-slate-400 font-medium block">Not Paid</span>
                          ) : (
                            <span className="text-[10px] text-amber-600 font-semibold block">
                              Partial (Due {formatINR(rentBalance)})
                            </span>
                          )}
                        </td>

                        {/* Rent Balance */}
                        <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono border-r-2 border-slate-300">
                          {rentBalance > 0 ? (
                            <div>
                              <span className={`font-bold px-1.5 py-0.5 rounded inline-block ${
                                isRentOverdue ? 'text-rose-800 bg-rose-100/80' : 'text-slate-800 bg-slate-100'
                              }`}>
                                {formatINR(rentBalance)}
                              </span>
                              {isRentOverdue ? (
                                <span className="text-[10px] text-rose-700 font-bold block mt-0.5">
                                  Overdue {overdueDays} day{overdueDays > 1 ? 's' : ''}
                                </span>
                              ) : isDueToday ? (
                                <span className="text-[10px] text-amber-700 font-semibold block mt-0.5">
                                  Due Today
                                </span>
                              ) : dueInDays > 0 ? (
                                <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                                  Due in {dueInDays} day{dueInDays > 1 ? 's' : ''}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                                  Pending
                                </span>
                              )}
                            </div>
                          ) : (
                            <div>
                              <span className="text-emerald-700 font-bold block">₹0.00</span>
                              <span className="text-[10px] text-emerald-700 font-semibold block mt-0.5">Paid</span>
                            </div>
                          )}
                        </td>

                        {/* TDS Amount */}
                        <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono text-amber-900">
                          {formatINR(tdsRequired)}
                        </td>

                        {/* Paid TDS + Below Text */}
                        <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono font-bold">
                          <span className={paidTds > 0 ? 'text-amber-900' : 'text-slate-400 font-medium'}>
                            {formatINR(paidTds)}
                          </span>
                          {isTdsFullyPaid ? (
                            <span className="text-[10px] text-emerald-700 font-semibold block">Paid</span>
                          ) : paidTds === 0 ? (
                            <span className="text-[10px] text-slate-400 font-medium block">Not Paid</span>
                          ) : (
                            <span className="text-[10px] text-amber-600 font-semibold block">
                              Partial (Due {formatINR(tdsOutstanding)})
                            </span>
                          )}
                        </td>

                        {/* TDS Withheld */}
                        <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono border-r-2 border-slate-300">
                          {tdsWithheld > 0 ? (
                            <span className="text-amber-800 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
                              {formatINR(tdsWithheld)}
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-medium">₹0.00</span>
                          )}
                        </td>

                        {/* Signature & Email */}
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-start">
                            <Badge
                              variant={inv.signature_status === 'signed' ? 'success' : 'default'}
                              size="sm"
                              dot
                            >
                              {inv.signature_status === 'signed' ? 'Digitally Signed' : 'Unsigned'}
                            </Badge>
                            {inv.email_status === 'sent' ? (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 rounded whitespace-nowrap"
                                title={`Emailed to ${inv.last_emailed_to || inv.customer_email || 'tenant'}${inv.emailed_at ? ` on ${formatDate(inv.emailed_at)}` : ''}`}
                              >
                                <Mail className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                                Sent
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 bg-slate-50 border border-slate-200/80 px-1.5 py-0.5 rounded whitespace-nowrap">
                                <Mail className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                                Not Sent
                              </span>
                            )}
                          </div>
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
                            onClick={() => setEditingInvoice(inv)}
                            className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded transition"
                            title="Edit Invoice Details (Number, Dates, Month)"
                          >
                            <Pencil className="w-4 h-4" />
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
                                : 'Record Payment Receipt (Rent 68.8%)'
                            }
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                          {(() => {
                            const isTdsRecorded = (inv.tds_outstanding_paise !== undefined && inv.tds_outstanding_paise !== null)
                              ? inv.tds_outstanding_paise === 0
                              : false;
                            return (
                              <button
                                onClick={() => {
                                  if (isTdsRecorded) {
                                    toast.info(`TDS for Invoice ${inv.invoice_number} is already recorded`);
                                    return;
                                  }
                                  setTdsInvoice(inv);
                                }}
                                className={`p-1.5 rounded transition ${
                                  isTdsRecorded
                                    ? 'text-slate-300 cursor-not-allowed opacity-50'
                                    : 'text-slate-400 hover:text-purple-600 hover:bg-purple-50'
                                }`}
                                title={
                                  isTdsRecorded
                                    ? 'TDS is already recorded for this invoice'
                                    : 'Record TDS Deduction (31.2%)'
                                }
                              >
                                <Calculator className="w-4 h-4" />
                              </button>
                            );
                          })()}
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
                  );
                })}
                </tbody>
                <tfoot className="bg-slate-100/90 border-t-2 border-slate-300 text-xs font-bold text-slate-800">
                  <tr>
                    <td colSpan={5} className="py-3 px-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold uppercase tracking-wider text-slate-900">TOTAL</span>
                        <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                          {tableTotals.tenantCount} {tableTotals.tenantCount === 1 ? 'Tenant' : 'Tenants'}
                        </span>
                        <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                          {tableTotals.ownerCount} {tableTotals.ownerCount === 1 ? 'Co-Owner' : 'Co-Owners'}
                        </span>
                        <span className="text-slate-500 font-medium text-[11px]">
                          ({tableTotals.invoiceCount} {tableTotals.invoiceCount === 1 ? 'Invoice' : 'Invoices'})
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-extrabold text-slate-900 border-r-2 border-slate-300 whitespace-nowrap">
                      {formatINR(tableTotals.grossTotalPaise)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-800 bg-emerald-50/20 whitespace-nowrap">
                      {formatINR(tableTotals.rentAmountPaise)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-emerald-700 bg-emerald-50/20 whitespace-nowrap">
                      {formatINR(tableTotals.paidAmountPaise)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-rose-700 bg-emerald-50/20 border-r-2 border-slate-300 whitespace-nowrap">
                      {formatINR(tableTotals.rentBalancePaise)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900 bg-amber-50/20 whitespace-nowrap">
                      {formatINR(tableTotals.tdsTotalPaise)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-emerald-700 bg-amber-50/20 whitespace-nowrap">
                      {formatINR(tableTotals.paidTdsPaise)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-amber-900 bg-amber-50/20 border-r-2 border-slate-300 whitespace-nowrap">
                      {formatINR(tableTotals.tdsOutstandingPaise)}
                    </td>
                    <td colSpan={2} className="py-3 px-3"></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardBody>

        {/* Backend Pagination Bar */}
        <Pagination
          currentPage={currentPage}
          totalPages={pagination.totalPages || 1}
          totalItems={pagination.total || sortedInvoices.length}
          limit={itemsPerPage}
          onPageChange={(p) => setCurrentPage(p)}
          onLimitChange={(l) => {
            setItemsPerPage(l);
            setCurrentPage(1);
          }}
          limitOptions={[25, 50, 100]}
        />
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

      {/* Edit Invoice Modal */}
      {editingInvoice && (
        <EditInvoiceModal
          isOpen={!!editingInvoice}
          invoice={editingInvoice}
          onClose={() => setEditingInvoice(null)}
          onSuccess={() => {
            fetchInvoices();
            setEditingInvoice(null);
          }}
        />
      )}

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

      {/* Record TDS Modal */}
      <RecordTdsModal
        isOpen={!!tdsInvoice}
        initialInvoice={tdsInvoice}
        onClose={() => setTdsInvoice(null)}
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
