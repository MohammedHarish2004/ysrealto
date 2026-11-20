import React, { useState, useEffect, useCallback } from 'react';
import { ScrollText, Search, Filter, Clock, Tag, RefreshCw, Trash2 } from 'lucide-react';
import { logsService } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { TableSkeleton } from '../../components/Loader';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Pagination } from '../../components/Pagination';
import { formatDate } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

export const MasterLogsList = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    title: '',
    message: '',
    action: null,
  });

  const toast = useToast();

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (moduleFilter !== 'all') params.module = moduleFilter;
      params.page = page;
      params.limit = limit;

      const res = await logsService.getActivityLogs(params);
      if (res && res.success) {
        setLogs(res.data || []);
        if (res.pagination) setPagination(res.pagination);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load activity logs');
    } finally {
      setLoading(false);
    }
  }, [moduleFilter, page, limit]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleDeleteLog = (logId) => {
    setDeleteConfirm({
      isOpen: true,
      title: 'Delete Activity Log',
      message: 'Are you sure you want to delete this activity log record?',
      action: async () => {
        try {
          const res = await logsService.deleteActivityLog(logId);
          if (res.success) {
            toast.success('Log record deleted');
            setLogs((prev) => prev.filter((l) => l.id !== logId));
          }
        } catch (err) {
          toast.error(err.message || 'Failed to delete log');
        } finally {
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const handleClearAllLogs = () => {
    const filterText = moduleFilter !== 'all' ? ` for module "${moduleFilter}"` : '';
    setDeleteConfirm({
      isOpen: true,
      title: 'Clear All Activity Logs',
      message: `Are you sure you want to permanently clear all activity logs${filterText}? This action cannot be undone.`,
      action: async () => {
        try {
          const params = {};
          if (moduleFilter !== 'all') params.module = moduleFilter;
          const res = await logsService.clearActivityLogs(params);
          if (res && res.success) {
            toast.success('Activity logs cleared successfully');
            if (moduleFilter !== 'all') {
              setLogs((prev) => prev.filter((l) => l.module !== moduleFilter));
            } else {
              setLogs([]);
            }
          }
        } catch (err) {
          toast.error(err.message || 'Failed to clear activity logs');
        } finally {
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const parseDetails = (detailsStr) => {
    if (!detailsStr) return '—';
    try {
      if (detailsStr.startsWith('{')) {
        const parsed = JSON.parse(detailsStr);
        if (parsed.changes && Array.isArray(parsed.changes)) {
          return (
            <div className="space-y-1">
              <span className="font-semibold text-slate-800">{parsed.company_name || ''}</span>
              {parsed.changes.map((chg, idx) => (
                <div key={idx} className="text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200  mr-1">
                  {chg}
                </div>
              ))}
            </div>
          );
        }
        return Object.entries(parsed)
          .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
          .join(' • ');
      }
      return detailsStr;
    } catch {
      return detailsStr;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Master Activity Logs</h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Audit trail of master data revisions, customer modifications, and financial changes
          </p>
        </div>

        <div className="flex items-center gap-2">
          {logs.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              icon={Trash2}
              onClick={handleClearAllLogs}
              className="text-rose-600 border-rose-200 hover:bg-rose-50 hover:border-rose-300"
            >
              Clear All Logs
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            onClick={fetchLogs}
            isLoading={loading}
          >
            Refresh Logs
          </Button>
        </div>
      </div>

      {/* Module Filter Tabs */}
      <Card>
        <CardBody className="p-4">
          <div className="flex items-center gap-2 overflow-x-auto">
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap">Filter by Module:</span>
            {['all', 'Owners', 'Line Items', 'Customers'].map((mod) => (
              <button
                key={mod}
                onClick={() => setModuleFilter(mod)}
                className={`px-3 py-1 text-xs rounded-lg font-medium transition whitespace-nowrap ${
                  moduleFilter === mod
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {mod === 'all' ? 'All Activity' : mod}
              </button>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* Logs Table */}
      <Card>
        <CardHeader
          title="System Audit Trail"
          subtitle={`Showing latest ${logs.length} logged events`}
          action={
            logs.length > 0 ? (
              <button
                onClick={handleClearAllLogs}
                className="text-xs text-rose-600 hover:text-rose-800 font-medium hover:underline flex items-center gap-1.5 px-2 py-1 rounded hover:bg-rose-50 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear All Logs
              </button>
            ) : null
          }
        />
        <CardBody className="p-0">
          {loading ? (
            <div className="p-6">
              <TableSkeleton rows={5} cols={6} />
            </div>
          ) : logs.length === 0 ? (
            <EmptyState
              icon={ScrollText}
              title="No activity recorded yet"
              description="Actions such as creating, updating, activating, and deactivating owners, customers, or line items will automatically log here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="px-5 py-3">Timestamp</th>
                    <th className="px-5 py-3">Module</th>
                    <th className="px-5 py-3">Action</th>
                    <th className="px-5 py-3">Audit Details</th>
                    <th className="px-5 py-3 text-right">Delete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition group">
                      <td className="px-5 py-3 text-slate-500 whitespace-nowrap font-sans">
                        {log.created_at ? new Date(log.created_at).toLocaleString('en-IN') : '—'}
                      </td>
                      <td className="px-5 py-3 font-sans">
                        <span className="font-semibold text-slate-800 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px]">
                          {log.module}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <Badge
                          variant={
                            log.action === 'CREATE'
                              ? 'success'
                              : log.action === 'UPDATE'
                              ? 'info'
                              : log.action === 'DELETE' || log.action === 'DELETE_REJECTED'
                              ? 'danger'
                              : 'warning'
                          }
                          size="sm"
                        >
                          {log.action}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-slate-700 font-sans text-xs ">
                        {parseDetails(log.details)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => handleDeleteLog(log.id)}
                          className="p-1 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                          title="Delete this log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
          totalItems={pagination.total || logs.length}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(l) => {
            setLimit(l);
            setPage(1);
          }}
          limitOptions={[25, 50, 100]}
        />
      </Card>

      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        title={deleteConfirm.title}
        message={deleteConfirm.message}
        confirmText="Delete Log"
        confirmVariant="danger"
        onConfirm={deleteConfirm.action}
        onCancel={() => setDeleteConfirm((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export default MasterLogsList;
