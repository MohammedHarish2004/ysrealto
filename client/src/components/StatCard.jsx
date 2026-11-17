import React from 'react';

export const StatCard = ({
  title,
  value,
  subtitle,
  icon: Icon,
  variant = 'blue',
  iconColor,
  badge,
  isLoading = false,
}) => {
  const iconVariants = {
    blue: 'bg-blue-50 text-blue-600 border-blue-200/80',
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-200/80',
    green: 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
    amber: 'bg-amber-50 text-amber-600 border-amber-200/80',
    orange: 'bg-orange-50 text-orange-600 border-orange-200/80',
    rose: 'bg-rose-50 text-rose-600 border-rose-200/80',
    purple: 'bg-purple-50 text-purple-600 border-purple-200/80',
    slate: 'bg-slate-100 text-slate-600 border-slate-200/80',
  };

  const borderVariants = {
    blue: 'border-t-blue-500',
    indigo: 'border-t-indigo-500',
    green: 'border-t-emerald-500',
    emerald: 'border-t-emerald-500',
    amber: 'border-t-amber-500',
    orange: 'border-t-orange-500',
    rose: 'border-t-rose-500',
    purple: 'border-t-purple-500',
    slate: 'border-t-slate-400',
  };

  // Derive variant if iconColor was passed
  let resolvedVariant = variant;
  if (iconColor && variant === 'blue') {
    if (iconColor.includes('indigo')) resolvedVariant = 'indigo';
    else if (iconColor.includes('purple')) resolvedVariant = 'purple';
    else if (iconColor.includes('emerald') || iconColor.includes('green')) resolvedVariant = 'green';
    else if (iconColor.includes('amber')) resolvedVariant = 'amber';
    else if (iconColor.includes('orange')) resolvedVariant = 'orange';
    else if (iconColor.includes('rose') || iconColor.includes('red')) resolvedVariant = 'rose';
  }

  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs animate-pulse">
        <div className="flex items-center justify-between mb-3">
          <div className="h-3.5 bg-slate-200 rounded w-24"></div>
          <div className="w-9 h-9 bg-slate-100 rounded-lg"></div>
        </div>
        <div className="h-6 bg-slate-200 rounded w-28 mb-2"></div>
        <div className="h-3 bg-slate-100 rounded w-16"></div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-xl border border-slate-200/80 border-t-2 ${borderVariants[resolvedVariant] || borderVariants.blue} p-5 shadow-xs hover:shadow-md transition-shadow`}>
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0 pr-2">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider truncate mb-1">
            {title}
          </p>
          <div className="flex items-baseline gap-2">
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {value}
            </h3>
            {badge && <div>{badge}</div>}
          </div>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
              {subtitle}
            </p>
          )}
        </div>
        {Icon && (
          <div className={`p-2.5 rounded-lg border shrink-0 ${iconVariants[resolvedVariant] || iconVariants.blue}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
    </div>
  );
};

export default StatCard;
