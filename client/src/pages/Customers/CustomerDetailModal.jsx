import React, { useState, useEffect } from 'react';
import { X, Building2, Phone, Mail, MapPin, Calendar, Clock, Layers, Users, CheckCircle2, AlertCircle, Trash2, Wallet } from 'lucide-react';
import { Badge } from '../../components/Badge';
import Button from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { formatINR, formatDate } from '../../utils/formatters';
import { customerService, logsService, receiptService } from '../../services/api';
import { DistributionPreviewBox } from './DistributionPreviewBox';
import { useToast } from '../../context/ToastContext';

export const CustomerDetailModal = ({ isOpen, onClose, customerId }) => {
  const [customer, setCustomer] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [credits, setCredits] = useState([]);
  const [totalCredit, setTotalCredit] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    title: '',
    message: '',
    action: null,
  });

  const toast = useToast();

  useEffect(() => {
    if (!isOpen || !customerId) return;
    const fetchDetail = async () => {
      try {
        setLoading(true);
        const [cRes, credRes] = await Promise.all([
          customerService.getById(customerId),
          receiptService.getCustomerCredits(customerId).catch(() => null),
        ]);
        if (cRes && cRes.success) {
          setCustomer(cRes.data);
          setActivityLogs(cRes.data.activity_logs || []);
        }
        if (credRes && credRes.success) {
          setCredits(credRes.data || []);
          setTotalCredit(credRes.totalCreditPaise || 0);
        }
      } catch (err) {
        console.error('Error fetching customer details:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [isOpen, customerId]);

  if (!isOpen) return null;

  // Delete single log
  const handleDeleteLog = (logId) => {
    setDeleteConfirm({
      isOpen: true,
      title: 'Delete Activity Log',
      message: 'Are you sure you want to remove this activity log entry?',
      action: async () => {
        try {
          const res = await logsService.deleteCustomerLog(logId);
          if (res.success) {
            toast.success('Log entry deleted');
            setActivityLogs((prev) => prev.filter((l) => l.id !== logId));
          }
        } catch (err) {
          toast.error(err.message || 'Failed to delete log');
        } finally {
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // Clear all customer logs
  const handleClearAllLogs = () => {
    if (activityLogs.length === 0) return;
    setDeleteConfirm({
      isOpen: true,
      title: 'Clear All Customer Logs',
      message: `Are you sure you want to delete all ${activityLogs.length} activity log entries for this customer?`,
      action: async () => {
        try {
          const res = await logsService.clearCustomerLogs(customerId);
          if (res.success) {
            toast.success('All customer activity logs cleared');
            setActivityLogs([]);
          }
        } catch (err) {
          toast.error(err.message || 'Failed to clear logs');
        } finally {
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const renderLogMessage = (log) => {
    if (!log.details) return '—';
    try {
      if (typeof log.details === 'string' && log.details.startsWith('{')) {
        const parsed = JSON.parse(log.details);
        return (
          <p className="text-slate-800 font-medium leading-relaxed">
            {parsed.message || log.action}
          </p>
        );
      }
      return <p className="text-slate-800 font-medium leading-relaxed">{log.details}</p>;
    } catch {
      return <p className="text-slate-800 font-medium leading-relaxed">{log.details}</p>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl max-w-3xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden my-auto">
        {/* Header - Clean Customer Profile without Base # */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600/30 border border-blue-400/40 flex items-center justify-center font-bold text-white shadow-xs">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base leading-tight">
                {customer?.company_name || 'Customer Details'}
              </h3>
              <p className="text-xs text-slate-300">
                {customer?.trade_name ? `Trade Name: ${customer.trade_name} • ` : ''}
                Tenant Profile
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 overflow-y-auto text-xs flex-1 min-h-0">
          {loading || !customer ? (
            <div className="py-12 text-center text-slate-500">Loading customer profile...</div>
          ) : (
            <>
              {/* Profile Overview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-400 block mb-0.5">Billing Address</span>
                  <p className="text-slate-800 font-medium leading-relaxed">{customer.address}</p>
                </div>

                <div className="space-y-2">
                  <div>
                    <span className="text-slate-400 block mb-0.5">Email Address</span>
                    <span className="font-medium text-slate-800">{customer.email}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block mb-0.5">Mobile Phone</span>
                    <span className="font-medium text-slate-800">{customer.mobile}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block mb-0.5">Status</span>
                    <Badge variant={customer.is_active ? 'success' : 'default'} size="sm" dot>
                      {customer.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                </div>
              </div>

              {/* Monthly Line Items */}
              <div>
                <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px] mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    Monthly Recurring Charges
                  </span>
                  <span className="text-blue-700 font-bold">
                    Total: {formatINR(customer.monthly_total_paise)} / mo
                  </span>
                </h4>

                <div className="border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-600 font-semibold">
                      <tr>
                        <th className="px-4 py-2">Line Item</th>
                        <th className="px-4 py-2">Catalog Description</th>
                        <th className="px-4 py-2 text-right">Customer Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(customer.line_items || []).map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-bold text-slate-900">{item.item_name}</td>
                          <td className="px-4 py-2.5 text-slate-500">{item.default_description || '—'}</td>
                          <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                            {formatINR(item.amount_paise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Live Multi-Owner Equal Distribution Breakdown */}
              <div>
                <DistributionPreviewBox distribution={customer.distribution} />
              </div>

              {/* Credit / Overpayment Balance */}
              {totalCredit > 0 && (
                <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-950 flex items-center gap-1.5 text-xs">
                      <Wallet className="w-4 h-4 text-emerald-600" />
                      Available Credit (0% TDS)
                    </span>
                    <span className="font-bold text-sm text-emerald-900 bg-white border border-emerald-300 px-2.5 py-0.5 rounded-lg shadow-2xs">
                      {formatINR(totalCredit)}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                    This balance is stored from excess payments and round-offs. It can be applied against future invoices for this customer.
                  </p>
                  <div className="divide-y divide-emerald-200/60 pt-1 text-[11px]">
                    {credits.map((cr) => (
                      <div key={cr.id} className="py-1 flex items-center justify-between text-emerald-950">
                        <span>
                          From Receipt #{cr.receipt_number || 'Direct'} • Co-Owner: {cr.owner_name} [{cr.owner_suffix}]
                        </span>
                        <span className="font-semibold">{formatINR(cr.balance_amount_paise)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Customer Activity Logs with Delete Option and Monthly Amount Details */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    Customer Activity Log
                  </h4>
                  {activityLogs.length > 0 && (
                    <button
                      onClick={handleClearAllLogs}
                      className="text-[10px] text-rose-600 hover:text-rose-800 font-medium hover:underline flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear All Logs
                    </button>
                  )}
                </div>

                {activityLogs.length === 0 ? (
                  <div className="p-4 text-center border border-slate-200 rounded-lg bg-slate-50 text-slate-400 text-xs">
                    No activity logs recorded for this customer.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50/50">
                    {activityLogs.map((log) => (
                      <div key={log.id} className="p-3 text-[11px] flex items-start justify-between gap-3 hover:bg-white transition group">
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          <Badge
                            variant={log.action === 'CREATED' ? 'success' : 'info'}
                            size="sm"
                            className="mt-0.5 shrink-0"
                          >
                            {log.action}
                          </Badge>
                          <div className="flex-1 min-w-0">
                            {renderLogMessage(log)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] text-slate-400 font-mono">
                            {log.created_at ? new Date(log.created_at).toLocaleString('en-IN') : '—'}
                          </span>
                          <button
                            onClick={() => handleDeleteLog(log.id)}
                            className="p-1 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                            title="Delete this log"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-400">
            {customer ? `Registered: ${formatDate(customer.created_at)}` : ''}
          </span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>

      {/* Confirmation Dialog for Log Deletions */}
      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        title={deleteConfirm.title}
        message={deleteConfirm.message}
        confirmText="Delete"
        confirmVariant="danger"
        onConfirm={deleteConfirm.action}
        onCancel={() => setDeleteConfirm((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export default CustomerDetailModal;
