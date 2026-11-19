import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileText,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Building2,
  Users,
  ShieldCheck,
  AlertCircle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Edit,
  ExternalLink,
  Download,
} from 'lucide-react';
import { tdsService, customerService, ownerService } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { StatCard } from '../../components/StatCard';
import { EmptyState } from '../../components/EmptyState';
import { TableSkeleton } from '../../components/Loader';
import { formatINR, formatDate } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { AddCertificateModal } from './AddCertificateModal';
import { ReceiptDetailModal } from '../Receipts/ReceiptDetailModal';
import { InvoiceDetailModal } from '../Invoices/InvoiceDetailModal';

export const TDSList = () => {
  const [records, setRecords] = useState([]);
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
  });
  const [loading, setLoading] = useState(true);
  const [sortConfig, setSortConfig] = useState({
    key: 'id',
    direction: 'desc', // Latest first
  });

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [customerFilter, setCustomerFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Modal
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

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
        console.error('Error loading masters for TDS:', err);
      }
    };
    loadMasters();
  }, []);

  const fetchTdsRecords = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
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
  }, [statusFilter, customerFilter, ownerFilter, searchTerm, toast]);

  useEffect(() => {
    fetchTdsRecords();
  }, [fetchTdsRecords]);

  // Sorting
  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  const sortedRecords = useMemo(() => {
    const list = [...records];
    if (!sortConfig.key) return list;

    return list.sort((a, b) => {
      if (sortConfig.key === 'id') {
        const idA = Number(a.id || 0);
        const idB = Number(b.id || 0);
        return sortConfig.direction === 'asc' ? idA - idB : idB - idA;
      }

      if (sortConfig.key === 'payment_date') {
        const dateA = new Date(a.payment_date || a.created_at || 0).getTime();
        const dateB = new Date(b.payment_date || b.created_at || 0).getTime();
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
  }, [records, sortConfig]);

  // Export currently filtered/sorted TDS records to Excel / CSV
  const handleExportFiltered = () => {
    if (sortedRecords.length === 0) {
      toast.info('No TDS records to export with current filters');
      return;
    }

    const headers = [
      'TDS #',
      'Date',
      'Tenant / Company Name',
      'Tenant Email',
      'Co-Owner Name',
      'Owner Suffix',
      'Linked Invoice #',
      'Linked Receipt #',
      'TDS Amount (INR)',
      'Outstanding Due (INR)',
      'Certificate Number',
      'Certificate Received Date',
      'Stage / Status',
    ];

    const getStageLabel = (st) => {
      if (st === 'certificate_received') return 'Stage 3: Certificate Received (Settled)';
      if (st === 'reflected') return 'Stage 2: Reflected in IT Portal';
      return 'Stage 1: Pending';
    };

    const rows = sortedRecords.map((r) => [
      `"${r.tds_number || ''}"`,
      `"${r.payment_date || (r.created_at ? r.created_at.split(' ')[0] : '')}"`,
      `"${(r.customer_name || '').replace(/"/g, '""')}"`,
      `"${(r.customer_email || '').replace(/"/g, '""')}"`,
      `"${(r.owner_name || '').replace(/"/g, '""')}"`,
      `"${r.owner_suffix || ''}"`,
      `"${r.invoice_number || 'Direct'}"`,
      `"${r.receipt_number || ''}"`,
      ((r.tds_amount_paise || 0) / 100).toFixed(2),
      ((r.outstanding_amount_paise || 0) / 100).toFixed(2),
      `"${r.certificate_number || ''}"`,
      `"${r.certificate_received_at || ''}"`,
      `"${getStageLabel(r.status)}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const today = new Date().toISOString().split('T')[0];
    link.href = url;
    link.download = `TDS_Tracking_Report_${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${sortedRecords.length} TDS record(s) to Excel / CSV`);
  };

  const getSortIcon = (key) => {
    if (sortConfig.key !== key) return <ArrowUpDown className="w-3 h-3 text-slate-400" />;
    return sortConfig.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-blue-600" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-600" />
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

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">TDS Tracking</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Three-stage withholding tax lifecycle: 1. Pending → 2. Reflected in IT Portal → 3. Certificate Received (drops to ₹0 outstanding)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            icon={Download}
            onClick={handleExportFiltered}
            title="Export currently filtered TDS records to Excel / CSV"
          >
            Export CSV ({sortedRecords.length})
          </Button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                  placeholder="TDS #, Cert #, or Tenant..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
            </div>

            {/* Lifecycle Status Filter */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">TDS Lifecycle Stage</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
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

            {/* Owner Filter */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Co-Owner</label>
              <select
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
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
                description="TDS records are automatically generated when payment receipts with 31.2% tax withholding are created."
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
                  <th
                    className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none"
                    onClick={() => handleSort('tds_amount_paise')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>TDS Amount</span>
                      {getSortIcon('tds_amount_paise')}
                    </div>
                  </th>
                  <th
                    className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none"
                    onClick={() => handleSort('outstanding_amount_paise')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Outstanding Due</span>
                      {getSortIcon('outstanding_amount_paise')}
                    </div>
                  </th>
                  <th className="py-3 px-3"> Certificate</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {sortedRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50 transition">
                    <td className="py-3 px-3 font-bold text-slate-900 font-mono">
                      {(r.tds_number || '').replace(/^TDS[-\s]*/i, '')}
                    </td>
                    <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                      {formatDate(r.payment_date || r.created_at)}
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
                    <td className="py-3 px-3 font-medium text-slate-900 max-w-[150px] truncate">
                      {r.customer_name.slice(0,13) + "..."}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-medium text-slate-800">{r.owner_name.slice(0, 15)+"..."}</span>
                      <span className="text-[10px] text-slate-400 ml-1">[{r.owner_suffix}]</span>
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-slate-800">
                      {formatINR(r.tds_amount_paise)}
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
                          Reflected in IT Portal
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
                            title="Mark as Reflected in IT Portal / 26AS"
                          >
                            Mark Reflected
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
                              className="text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                              onClick={() => openCertificateModal(r)}
                            >
                              Add Certificate #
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
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Add / Edit Certificate Modal */}
      <AddCertificateModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        tdsRecord={selectedRecord}
        onSuccess={() => fetchTdsRecords()}
      />

      {/* Receipt Detail & PDF Preview Modal */}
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
