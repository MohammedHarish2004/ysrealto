import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Plus,
  Search,
  Eye,
  Edit2,
  Trash2,
  Power,
  Layers,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import { customerService } from '../../services/api';
import { formatINR } from '../../utils/formatters';
import { Card, CardHeader, CardBody } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { EmptyState } from '../../components/EmptyState';
import { TableSkeleton } from '../../components/Loader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Pagination } from '../../components/Pagination';
import { useToast } from '../../context/ToastContext';
import { CustomerFormModal } from './CustomerFormModal';
import { CustomerDetailModal } from './CustomerDetailModal';

export const CustomersList = () => {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Modals state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [detailCustomerId, setDetailCustomerId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: '',
    confirmVariant: 'primary',
    action: null,
  });

  const toast = useToast();

  const fetchCustomers = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== 'all') params.status = statusFilter;
      params.page = page;
      params.limit = limit;

      const res = await customerService.getAll(params);
      if (res && res.success) {
        setCustomers(res.data || []);
        if (res.pagination) setPagination(res.pagination);
      }
    } catch (err) {
      console.error('Error fetching customers:', err);
      toast.error(err.message || 'Error loading customers');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page, limit]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const handleSaveCustomer = async (formData) => {
    try {
      setIsSubmitting(true);
      if (selectedCustomer) {
        const res = await customerService.update(selectedCustomer.id, formData);
        if (res.success) {
          toast.success(`Customer "${formData.company_name}" updated`);
          setIsFormOpen(false);
          fetchCustomers();
        }
      } else {
        const res = await customerService.create(formData);
        if (res.success) {
          toast.success(`Customer "${formData.company_name}" registered successfully`);
          setIsFormOpen(false);
          fetchCustomers();
        }
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save customer');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = (cust) => {
    const actionLabel = cust.is_active ? 'deactivate' : 'activate';
    setConfirmDialog({
      isOpen: true,
      title: `${actionLabel.toUpperCase()} Customer`,
      message: `Are you sure you want to ${actionLabel} "${cust.company_name}"? Inactive customers will be excluded from future monthly invoice generation runs.`,
      confirmText: cust.is_active ? 'Deactivate' : 'Activate',
      confirmVariant: cust.is_active ? 'danger' : 'success',
      action: async () => {
        try {
          const res = await customerService.toggleStatus(cust.id);
          if (res.success) {
            toast.success(res.message);
            fetchCustomers();
          }
        } catch (err) {
          toast.error(err.message || 'Status toggle failed');
        } finally {
          setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const handleDelete = (cust) => {
    if (!cust.can_delete) {
      toast.error(
        `Cannot delete "${cust.company_name}". Historical invoices exist for this customer. Please deactivate instead.`
      );
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: 'Delete Customer Profile',
      message: `Are you sure you want to permanently delete customer "${cust.company_name}"? All recurring line items for this customer will also be removed.`,
      confirmText: 'Delete Customer',
      confirmVariant: 'danger',
      action: async () => {
        try {
          const res = await customerService.delete(cust.id);
          if (res.success) {
            toast.success(res.message);
            fetchCustomers();
          }
        } catch (err) {
          toast.error(err.message || 'Deletion failed');
        } finally {
          setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // Grand monthly total
  const grandTotalMonthlyPaise = customers.reduce(
    (sum, c) => sum + (c.is_active ? c.monthly_total_paise || 0 : 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Customer Tenants</h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage tenants, permanent invoice base numbering, recurring monthly rental charges, and live multi-owner equal distribution
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => {
              setSelectedCustomer(null);
              setIsFormOpen(true);
            }}
          >
            Register New Customer
          </Button>
        </div>
      </div>

      {/* Overview Stat Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Active Customers</p>
            <p className="text-xl font-bold text-slate-900 mt-1">
              {customers.filter((c) => c.is_active).length} <span className="text-xs text-slate-400 font-normal">/ {customers.length} total</span>
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-100">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Monthly Recurring Rent</p>
            <p className="text-xl font-bold text-blue-700 mt-1">
              {formatINR(grandTotalMonthlyPaise)}
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Multi-Owner Distribution</p>
            <p className="text-xs font-semibold text-emerald-700 mt-1 flex items-center gap-1">
              <span>Equal Share Auto-Reconciled</span>
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100">
            <Layers className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card>
        <CardBody className="p-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by company, trade name, mobile, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <span className="text-xs text-slate-500 font-medium">Filter Status:</span>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-xs">
                {['all', 'active', 'inactive'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1 rounded-md capitalize font-medium transition ${
                      statusFilter === st
                        ? 'bg-white text-blue-600 shadow-2xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Customers Table */}
      <Card>
        <CardHeader
          title="Customer Tenants Directory"
          subtitle={`Showing ${customers.length} customer records`}
        />
        <CardBody className="p-0">
          {loading ? (
            <div className="p-6">
              <TableSkeleton rows={4} cols={7} />
            </div>
          ) : customers.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No customer tenants registered"
              description="Register your commercial and residential tenants with their recurring line items to start generating monthly invoices."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  icon={Plus}
                  onClick={() => {
                    setSelectedCustomer(null);
                    setIsFormOpen(true);
                  }}
                >
                  Register First Customer
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="px-5 py-3">Customer / Company</th>
                    <th className="px-5 py-3">Line Items</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                    <th className="px-5 py-3 text-center">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((cust) => (
                    <tr key={cust.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{cust.company_name}</p>
                        {cust.trade_name && (
                          <p className="text-[11px] text-slate-500 font-normal">({cust.trade_name})</p>
                        )}  
                        <p className="text-[11px] text-slate-400 line-clamp-2">{cust.address}</p>
                       <p className="text-slate-800 font-medium">{cust.mobile}</p>
                        <p className="text-[11px] text-slate-500">{cust.email}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="space-y-1 min-w-[220px]">
                          {(cust.line_items || []).map((li) => (
                            <div
                              key={li.id}
                              className="flex items-center justify-between text-xs py-1 px-2 rounded bg-slate-50 border border-slate-200/70"
                            >
                              <span className="font-medium text-slate-700 truncate mr-2">
                                {li.item_name}
                              </span>
                              <span className="font-bold text-slate-900 font-mono shrink-0">
                                {formatINR(li.amount_paise)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">Total Monthly</span>
                        <span className="font-extrabold text-blue-700 text-sm">
                          {formatINR(cust.monthly_total_paise)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <Badge variant={cust.is_active ? 'success' : 'default'} size="sm" dot>
                          {cust.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setDetailCustomerId(cust.id)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition"
                            title="View Customer & Distribution"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedCustomer(cust);
                              setIsFormOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition"
                            title="Edit Customer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleToggleStatus(cust)}
                            className={`p-1.5 rounded transition ${
                              cust.is_active
                                ? 'text-amber-600 hover:bg-amber-50'
                                : 'text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={cust.is_active ? 'Deactivate' : 'Activate'}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(cust)}
                            className={`p-1.5 rounded transition ${
                              cust.can_delete
                                ? 'text-rose-500 hover:bg-rose-50'
                                : 'text-slate-300 cursor-not-allowed'
                            }`}
                            title={
                              cust.can_delete
                                ? 'Delete Customer'
                                : 'Cannot delete: historical invoices exist'
                            }
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
        <Pagination
          currentPage={page}
          totalPages={pagination.totalPages || 1}
          totalItems={pagination.total || customers.length}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(l) => {
            setLimit(l);
            setPage(1);
          }}
          limitOptions={[25, 50, 100]}
        />
      </Card>

      {/* Add / Edit Customer Form Modal with Live Distribution Preview */}
      <CustomerFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSubmit={handleSaveCustomer}
        initialData={selectedCustomer}
        isLoading={isSubmitting}
      />

      {/* Customer Detail & Distribution Modal */}
      <CustomerDetailModal
        isOpen={!!detailCustomerId}
        onClose={() => setDetailCustomerId(null)}
        customerId={detailCustomerId}
      />

      {/* Confirmation Dialog */}
      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        confirmVariant={confirmDialog.confirmVariant}
        onConfirm={confirmDialog.action}
        onCancel={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export default CustomersList;
