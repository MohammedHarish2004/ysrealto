import React from 'react';

export const Badge = ({
  children,
  variant = 'default',
  size = 'md',
  dot = false,
  className = '',
}) => {
  const variants = {
    // Green for paid / sent / success
    paid: 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-emerald-600/20',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-emerald-600/20',
    sent: 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-emerald-600/20',
    green: 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-emerald-600/20',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-emerald-600/20',
    
    // Orange / Amber for pending / partially paid / reflected
    pending: 'bg-amber-50 text-amber-700 border-amber-200 ring-amber-600/20',
    partially_paid: 'bg-orange-50 text-orange-700 border-orange-200 ring-orange-600/20',
    warning: 'bg-amber-50 text-amber-700 border-amber-200 ring-amber-600/20',
    amber: 'bg-amber-50 text-amber-700 border-amber-200 ring-amber-600/20',

    // Red for overdue / cancelled
    overdue: 'bg-rose-50 text-rose-700 border-rose-200 ring-rose-600/20',
    danger: 'bg-rose-50 text-rose-700 border-rose-200 ring-rose-600/20',
    cancelled: 'bg-rose-50 text-rose-700 border-rose-200 ring-rose-600/20',

    // Blue & Neutral
    info: 'bg-blue-50 text-blue-700 border-blue-200 ring-blue-600/20',
    active: 'bg-blue-50 text-blue-700 border-blue-200 ring-blue-600/20',
    reflected: 'bg-blue-50 text-blue-700 border-blue-200 ring-blue-600/20',
    default: 'bg-slate-100 text-slate-700 border-slate-200 ring-slate-600/10',
    draft: 'bg-slate-100 text-slate-600 border-slate-200 ring-slate-600/10',
    slate: 'bg-slate-100 text-slate-600 border-slate-200 ring-slate-600/10',
    inactive: 'bg-slate-100 text-slate-500 border-slate-200 ring-slate-600/10',
  };

  const dotColors = {
    paid: 'bg-emerald-500',
    success: 'bg-emerald-500',
    sent: 'bg-emerald-500',
    green: 'bg-emerald-500',
    emerald: 'bg-emerald-500',
    pending: 'bg-amber-500',
    partially_paid: 'bg-orange-500',
    warning: 'bg-amber-500',
    amber: 'bg-amber-500',
    overdue: 'bg-rose-500',
    danger: 'bg-rose-500',
    cancelled: 'bg-rose-500',
    info: 'bg-blue-500',
    active: 'bg-blue-500',
    reflected: 'bg-blue-500',
    default: 'bg-slate-400',
    draft: 'bg-slate-400',
    slate: 'bg-slate-400',
    inactive: 'bg-slate-400',
  };

  const sizes = {
    sm: 'text-[11px] px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
    lg: 'text-sm px-3 py-1.5',
  };

  const normalizedVariant = variant?.toLowerCase() || 'default';
  const badgeClass = variants[normalizedVariant] || variants.default;
  const dotClass = dotColors[normalizedVariant] || dotColors.default;

  return (
    <span
      className={`inline-flex items-center font-medium rounded-full border ring-1 ring-inset whitespace-nowrap ${badgeClass} ${sizes[size] || sizes.md} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full mr-1.5 shrink-0 ${dotClass}`} />}
      {children}
    </span>
  );
};

export default Badge;
