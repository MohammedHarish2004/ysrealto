import React from 'react';
import { formatINR } from '../../utils/formatters';
import { Users, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { Badge } from '../../components/Badge';

export const DistributionPreviewBox = ({ distribution, isLoading = false }) => {
  if (isLoading) {
    return (
      <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 animate-pulse text-xs">
        <div className="h-4 bg-slate-200 rounded w-48 mb-2"></div>
        <div className="h-8 bg-slate-200 rounded w-full mb-3"></div>
        <div className="h-20 bg-slate-100 rounded w-full"></div>
      </div>
    );
  }

  if (!distribution) return null;

  const {
    activeOwnerCount = 0,
    originalTotalPaise = 0,
    totalDistributedPaise = 0,
    isBalanced = false,
    ownerAllocations = [],
    error,
  } = distribution;

  if (activeOwnerCount === 0) {
    return (
      <div className="bg-amber-50 rounded-xl p-4 border border-amber-200 text-amber-900 text-xs">
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>No Active Property Owners Found</span>
        </div>
        <p className="mt-1 text-slate-600 text-[11px]">
          Customer line items require at least one active owner to calculate multi-owner split allocations. Please add or activate property owners in the Owners module.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-200 text-xs space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-blue-600" />
          <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
            Live Multi-Owner Distribution Preview
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="info" size="sm">
            {activeOwnerCount} Active Owners
          </Badge>
          {isBalanced ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" />
              100% Exact Match
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
              <AlertTriangle className="w-3.5 h-3.5" />
              Imbalanced
            </span>
          )}
        </div>
      </div>

      {/* Top 4 Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
        <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
          <div className="text-[10px] text-slate-500 uppercase font-medium">Customer Monthly</div>
          <div className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
            {formatINR(originalTotalPaise)}
          </div>
        </div>

        <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
          <div className="text-[10px] text-slate-500 uppercase font-medium">Active Owners</div>
          <div className="text-xs sm:text-sm font-bold text-blue-600 mt-0.5">
            {activeOwnerCount}
          </div>
        </div>

        <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
          <div className="text-[10px] text-slate-500 uppercase font-medium">Avg Per Owner</div>
          <div className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
            {activeOwnerCount > 0 ? formatINR(Math.floor(originalTotalPaise / activeOwnerCount)) : '₹0.00'}
          </div>
        </div>

        <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
          <div className="text-[10px] text-slate-500 uppercase font-medium">Total Distributed</div>
          <div className="text-xs sm:text-sm font-bold text-emerald-700 mt-0.5">
            {formatINR(totalDistributedPaise)}
          </div>
        </div>
      </div>

      {/* Per-Owner Allocation Breakdown */}
      {ownerAllocations.length > 0 && (
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="px-3 py-2">Suffix</th>
                <th className="px-3 py-2">Owner Name</th>
                <th className="px-3 py-2">Line Items Breakdown</th>
                <th className="px-3 py-2 text-right">Owner Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ownerAllocations.map((alloc, idx) => (
                <tr key={alloc.ownerId} className="hover:bg-slate-50/60">
                  <td className="px-3 py-2 font-mono font-bold text-blue-700">
                    -{alloc.invoiceSuffix}
                  </td>
                  <td className="px-3 py-2 font-medium text-slate-800">
                    {alloc.ownerName}
                    {idx === ownerAllocations.length - 1 && activeOwnerCount > 1 && (
                      <span className="ml-1 text-[10px] text-slate-400 font-normal">
                        (reconciled)
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      {alloc.items.map((it, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded bg-slate-50 text-slate-700 text-[10px] border border-slate-200"
                        >
                          <span className="font-medium text-slate-600">{it.itemName}:</span>{' '}
                          <span className="font-bold text-slate-900">{formatINR(it.allocatedPaise)}</span>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-slate-900">
                    {formatINR(alloc.totalPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[10px] text-slate-500 leading-relaxed italic">
        * Rule: Line item amounts are shared equally among all active owners. Rounding differences are automatically absorbed by the final owner so that combined invoices match the customer total exactly down to the last paise.
      </p>
    </div>
  );
};

export default DistributionPreviewBox;
