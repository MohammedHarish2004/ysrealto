import React from 'react';
import { Loader2 } from 'lucide-react';

export const Spinner = ({ size = 'md', className = '' }) => {
  const sizes = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
    xl: 'w-12 h-12',
  };
  return (
    <Loader2 className={`animate-spin text-blue-600 ${sizes[size] || sizes.md} ${className}`} />
  );
};

export const PageLoader = ({ message = 'Loading data...' }) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[350px] p-8 text-center">
      <Spinner size="lg" />
      <p className="mt-4 text-sm font-medium text-slate-500">{message}</p>
    </div>
  );
};

export const CardSkeleton = () => {
  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm animate-pulse">
      <div className="flex items-center justify-between mb-3">
        <div className="h-4 bg-slate-200 rounded w-24"></div>
        <div className="w-8 h-8 bg-slate-100 rounded-lg"></div>
      </div>
      <div className="h-7 bg-slate-200 rounded w-32 mb-2"></div>
      <div className="h-3 bg-slate-100 rounded w-20"></div>
    </div>
  );
};

export const TableSkeleton = ({ rows = 4, cols = 5 }) => {
  return (
    <div className="w-full animate-pulse">
      <div className="h-10 bg-slate-100 rounded-t-lg mb-2"></div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-4 py-3 border-b border-slate-100">
          {Array.from({ length: cols }).map((_, c) => (
            <div key={c} className="h-4 bg-slate-100 rounded flex-1"></div>
          ))}
        </div>
      ))}
    </div>
  );
};

export default Spinner;
