import React, { useState, useEffect, useCallback } from 'react';
import { ListChecks, Plus, Search, Edit2, Trash2, Tag } from 'lucide-react';
import { lineItemService } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { EmptyState } from '../../components/EmptyState';
import { TableSkeleton } from '../../components/Loader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Pagination } from '../../components/Pagination';
import { useToast } from '../../context/ToastContext';
import { LineItemModal } from './LineItemModal';

export const LineItemsList = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    action: null,
  });

  const toast = useToast();

  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);
      const res = await lineItemService.getAll({
        search: search.trim(),
        page,
        limit,
      });
      if (res && res.success) {
        setItems(res.data || []);
        if (res.pagination) setPagination(res.pagination);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load line items');
    } finally {
      setLoading(false);
    }
  }, [search, page, limit]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleSave = async (formData) => {
    try {
      setIsSubmitting(true);
      if (selectedItem) {
        const res = await lineItemService.update(selectedItem.id, formData);
        if (res.success) {
          toast.success(`Line item "${formData.name}" updated`);
          setIsModalOpen(false);
          fetchItems();
        }
      } else {
        const res = await lineItemService.create(formData);
        if (res.success) {
          toast.success(`Line item "${formData.name}" created`);
          setIsModalOpen(false);
          fetchItems();
        }
      }
    } catch (err) {
      toast.error(err.message || 'Error saving line item');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (item) => {
    if (!item.can_delete) {
      toast.error(
        `Cannot delete "${item.name}". It is in use by ${item.customer_usage_count} customer(s) or ${item.invoice_usage_count} historical invoice(s).`
      );
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: 'Delete Line Item',
      message: `Are you sure you want to delete line item "${item.name}"? This action cannot be undone.`,
      action: async () => {
        try {
          const res = await lineItemService.delete(item.id);
          if (res.success) {
            toast.success(res.message);
            fetchItems();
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Line Items Catalog</h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage reusable rental heads such as Rent, CMS, and associated standard descriptions
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          icon={Plus}
          onClick={() => {
            setSelectedItem(null);
            setIsModalOpen(true);
          }}
        >
          Add Line Item
        </Button>
      </div>

      <Card>
        <CardBody className="p-4">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search line items by name or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Line Items List"
          subtitle={`Showing ${items.length} items`}
        />
        <CardBody className="p-0">
          {loading ? (
            <div className="p-6">
              <TableSkeleton rows={3} cols={4} />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="No line items registered"
              description="Create line items like 'Rent' and 'CMS' so customers can configure their monthly rental packages."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  icon={Plus}
                  onClick={() => {
                    setSelectedItem(null);
                    setIsModalOpen(true);
                  }}
                >
                  Create First Line Item
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="px-5 py-3">Item Name</th>
                    <th className="px-5 py-3">Description</th>
                    <th className="px-5 py-3 text-center">Status</th>
                    <th className="px-5 py-3 text-center">Usage</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-5 py-3.5 font-bold text-slate-900">
                        {item.name}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 max-w-sm">
                        {item.description || '—'}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <Badge variant={item.is_active ? 'success' : 'default'} size="sm" dot>
                          {item.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-center text-slate-500">
                        {item.customer_usage_count > 0 ? (
                          <span className="font-semibold text-slate-700">
                            {item.customer_usage_count} customer(s)
                          </span>
                        ) : (
                          'Unassigned'
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => {
                              setSelectedItem(item);
                              setIsModalOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded transition"
                            title="Edit Item"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(item)}
                            className={`p-1.5 rounded transition ${
                              item.can_delete
                                ? 'text-rose-500 hover:bg-rose-50'
                                : 'text-slate-300 cursor-not-allowed'
                            }`}
                            title={
                              item.can_delete
                                ? 'Delete Item'
                                : 'Cannot delete: assigned to customers or invoices'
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
          totalItems={pagination.total || items.length}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(l) => {
            setLimit(l);
            setPage(1);
          }}
          limitOptions={[25, 50, 100]}
        />
      </Card>

      <LineItemModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSave}
        initialData={selectedItem}
        isLoading={isSubmitting}
      />

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText="Delete"
        confirmVariant="danger"
        onConfirm={confirmDialog.action}
        onCancel={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export default LineItemsList;
