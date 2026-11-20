import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Plus,
  Search,
  Eye,
  Edit2,
  Trash2,
  Power,
  ShieldCheck,
  AlertCircle,
  CreditCard,
  Building2,
} from 'lucide-react';
import { ownerService } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { EmptyState } from '../../components/EmptyState';
import { TableSkeleton } from '../../components/Loader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Pagination } from '../../components/Pagination';
import { useToast } from '../../context/ToastContext';
import { OwnerModal } from './OwnerModal';
import { OwnerDetailModal } from './OwnerDetailModal';

export const OwnersList = () => {
  const [owners, setOwners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Modals state
  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [selectedOwner, setSelectedOwner] = useState(null);
  const [detailOwner, setDetailOwner] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Confirmation dialogs
  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: '',
    confirmVariant: 'primary',
    action: null,
  });

  const toast = useToast();

  const fetchOwners = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== 'all') params.status = statusFilter;
      params.page = page;
      params.limit = limit;

      const res = await ownerService.getAll(params);
      if (res && res.success) {
        setOwners(res.data || []);
        if (res.pagination) setPagination(res.pagination);
      } else {
        throw new Error(res?.message || 'Failed to fetch owners');
      }
    } catch (err) {
      console.error('Error fetching owners:', err);
      toast.error(err.message || 'Error loading owners');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page, limit]);

  useEffect(() => {
    fetchOwners();
  }, [fetchOwners]);

  // Handle Add / Edit submit
  const handleSaveOwner = async (formData) => {
    try {
      setIsSubmitting(true);
      if (selectedOwner) {
        const res = await ownerService.update(selectedOwner.id, formData);
        if (res.success) {
          toast.success(`Owner "${formData.name}" updated successfully`);
          setIsAddEditOpen(false);
          fetchOwners();
        }
      } else {
        const res = await ownerService.create(formData);
        if (res.success) {
          toast.success(`Owner "${formData.name}" added successfully`);
          setIsAddEditOpen(false);
          fetchOwners();
        }
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save owner');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Toggle Status
  const handleToggleStatus = (owner) => {
    const actionLabel = owner.is_active ? 'deactivate' : 'activate';
    setConfirmDialog({
      isOpen: true,
      title: `${actionLabel.toUpperCase()} Owner`,
      message: `Are you sure you want to ${actionLabel} "${owner.name}"? ${
        owner.is_active
          ? 'Deactivated owners will NOT receive monthly customer invoice splits.'
          : 'Active owners participate equally in monthly rental invoice generation.'
      }`,
      confirmText: owner.is_active ? 'Deactivate' : 'Activate',
      confirmVariant: owner.is_active ? 'danger' : 'success',
      action: async () => {
        try {
          const res = await ownerService.toggleStatus(owner.id);
          if (res.success) {
            toast.success(res.message);
            fetchOwners();
          }
        } catch (err) {
          toast.error(err.message || 'Status toggle failed');
        } finally {
          setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // Handle Delete Owner
  const handleDeleteOwner = (owner) => {
    if (!owner.can_delete) {
      toast.error(
        `Cannot delete "${owner.name}". This owner has historical invoices. Please deactivate instead to preserve audit integrity.`
      );
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: 'Delete Property Owner',
      message: `Are you sure you want to permanently delete owner "${owner.name}" (Suffix: ${owner.invoice_suffix})? This action cannot be undone.`,
      confirmText: 'Delete Permanently',
      confirmVariant: 'danger',
      action: async () => {
        try {
          const res = await ownerService.delete(owner.id);
          if (res.success) {
            toast.success(res.message);
            fetchOwners();
          }
        } catch (err) {
          toast.error(err.message || 'Deletion failed');
        } finally {
          setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Property Co-Owners</h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage property owners, single bank details text area, and unique invoice suffixes
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          icon={Plus}
          onClick={() => {
            setSelectedOwner(null);
            setIsAddEditOpen(true);
          }}
        >
          Add Property Owner
        </Button>
      </div>

      {/* Filter and Search Bar */}
      <Card>
        <CardBody className="p-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by name, suffix, PAN, email..."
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

      {/* Owners Table */}
      <Card>
        <CardHeader
          title="Registered Property Owners"
          subtitle={`Showing ${owners.length} owners`}
        />
        <CardBody className="p-0">
          {loading ? (
            <div className="p-6">
              <TableSkeleton rows={4} cols={6} />
            </div>
          ) : owners.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No property owners found"
              description="Add your property co-owners with their bank details and unique invoice suffixes to begin managing rental distributions."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  icon={Plus}
                  onClick={() => {
                    setSelectedOwner(null);
                    setIsAddEditOpen(true);
                  }}
                >
                  Add First Owner
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="px-5 py-3">Suffix</th>
                    <th className="px-5 py-3">Owner Name</th>
                    <th className="px-5 py-3">PAN</th>
                    <th className="px-5 py-3">Bank Details</th>
                    <th className="px-5 py-3 text-center">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {owners.map((owner) => (
                    <tr key={owner.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-5 py-3.5">
                        <span className="font-mono font-bold px-2.5 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200">
                          {owner.invoice_suffix}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{owner.name}</p>
                        <p className="text-[11px] text-slate-400 line-clamp-3">{owner.address || 'No address'}</p>
                         <p className="text-slate-800">{owner.mobile || '—'}</p>
                        <p className="text-[11px] text-slate-400">{owner.email || '—'}</p>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-700">
                        {owner.pan || '—'}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="max-w-[180px] truncate text-[11px] font-mono text-slate-600 bg-slate-50 px-2 py-1 rounded border border-slate-200" title={owner.bank_details}>
                          {owner.bank_details ? owner.bank_details.split('\n')[0] : 'No bank details'}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <Badge variant={owner.is_active ? 'success' : 'default'} size="sm" dot>
                          {owner.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setDetailOwner(owner)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition"
                            title="View Owner Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedOwner(owner);
                              setIsAddEditOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition"
                            title="Edit Owner"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleToggleStatus(owner)}
                            className={`p-1.5 rounded transition ${
                              owner.is_active
                                ? 'text-amber-600 hover:bg-amber-50'
                                : 'text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={owner.is_active ? 'Deactivate' : 'Activate'}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteOwner(owner)}
                            className={`p-1.5 rounded transition ${
                              owner.can_delete
                                ? 'text-rose-500 hover:bg-rose-50'
                                : 'text-slate-300 cursor-not-allowed'
                            }`}
                            title={
                              owner.can_delete
                                ? 'Delete Owner'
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
          totalItems={pagination.total || owners.length}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(l) => {
            setLimit(l);
            setPage(1);
          }}
          limitOptions={[25, 50, 100]}
        />
      </Card>

      {/* Add / Edit Owner Modal */}
      <OwnerModal
        isOpen={isAddEditOpen}
        onClose={() => setIsAddEditOpen(false)}
        onSubmit={handleSaveOwner}
        initialData={selectedOwner}
        isLoading={isSubmitting}
      />

      {/* Owner Detail View Modal */}
      <OwnerDetailModal
        isOpen={!!detailOwner}
        onClose={() => setDetailOwner(null)}
        owner={detailOwner}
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

export default OwnersList;
