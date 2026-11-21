import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * TaxYearFilter - Single unified control:
 * - Dynamic Year Picker with prev/next buttons (‹ ›) + direct editable year input (no hardcoded limits!)
 * - Quarter dropdown showing ONLY Q1, Q2, Q3, Q4 for that year on the right.
 * - Uses native inline controls so it NEVER clips or hides under overflow:hidden.
 */
export const TaxYearFilter = ({
  value = { year: 2026, quarter: '' },
  onChange,
  className = '',
  label = 'Tax Year',
}) => {
  const currentYear = new Date().getFullYear();
  const initialYear = value?.year || currentYear || 2026;

  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [yearInput, setYearInput] = useState(String(initialYear));
  const [selectedQuarter, setSelectedQuarter] = useState(() => value?.quarter || '');

  useEffect(() => {
    if (value?.year) {
      setSelectedYear(value.year);
      setYearInput(String(value.year));
    }
    if (value?.quarter !== undefined) {
      setSelectedQuarter(value.quarter);
    }
  }, [value?.year, value?.quarter]);

  const notifyChange = (year, quarter) => {
    const nextYear = year + 1;
    let dateFrom = '';
    let dateTo = '';

    if (quarter) {
      switch (quarter) {
        case 'Q1':
          dateFrom = `${year}-04-01`;
          dateTo = `${year}-06-30`;
          break;
        case 'Q2':
          dateFrom = `${year}-07-01`;
          dateTo = `${year}-09-30`;
          break;
        case 'Q3':
          dateFrom = `${year}-10-01`;
          dateTo = `${year}-12-31`;
          break;
        case 'Q4':
          dateFrom = `${nextYear}-01-01`;
          dateTo = `${nextYear}-03-31`;
          break;
        case 'all':
        default:
          dateFrom = `${year}-04-01`;
          dateTo = `${nextYear}-03-31`;
          break;
      }
    }

    if (onChange) {
      onChange({ year, quarter, dateFrom, dateTo });
    }
  };

  const handleYearChange = (newYear) => {
    if (isNaN(newYear)) return;
    setSelectedYear(newYear);
    setYearInput(String(newYear));
    notifyChange(newYear, selectedQuarter);
  };

  const handleYearInputBlur = () => {
    const parsed = parseInt(yearInput, 10);
    if (!isNaN(parsed) && parsed >= 1900 && parsed <= 2100) {
      handleYearChange(parsed);
    } else {
      // Revert to current selected year if invalid
      setYearInput(String(selectedYear));
    }
  };

  const handleYearInputKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.target.blur();
    }
  };

  const handleQuarterChange = (e) => {
    const newQuarter = e.target.value;
    setSelectedQuarter(newQuarter);
    notifyChange(selectedYear, newQuarter);
  };

  const nextYear = selectedYear + 1;

  return (
    <div className={`w-full ${className}`}>
      {label && <label className="block text-[11px] font-semibold text-slate-500 mb-1">{label}</label>}

      {/* Unified Single Input Slot */}
      <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden focus-within:ring-1 focus-within:ring-blue-600 focus-within:border-blue-600 transition-colors">
        {/* Dynamic Year Picker: < [ 2026 ] > */}
        <div className="flex items-center bg-slate-100/90 border-r border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => handleYearChange(selectedYear - 1)}
            className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-200/80 transition-colors"
            title="Previous Tax Year"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <input
            type="text"
            value={yearInput}
            onChange={(e) => {
              const val = e.target.value;
              setYearInput(val);
              const parsed = parseInt(val, 10);
              if (!isNaN(parsed) && val.length === 4) {
                handleYearChange(parsed);
              }
            }}
            onBlur={handleYearInputBlur}
            onKeyDown={handleYearInputKeyDown}
            className="w-10 text-center font-bold text-xs text-slate-800 bg-transparent focus:outline-none focus:bg-white rounded py-0.5 cursor-text"
            title="Tax Year (Click to type any year, or use arrows)"
          />

          <button
            type="button"
            onClick={() => handleYearChange(selectedYear + 1)}
            className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-200/80 transition-colors"
            title="Next Tax Year"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Quarter Select for THAT Year Only */}
        <select
          value={selectedQuarter}
          onChange={handleQuarterChange}
          className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white focus:outline-none cursor-pointer"
          title={`Quarters for Tax Year ${selectedYear}`}
        >
          <option value="">All Dates / All Time</option>
          <option value="all">All</option>
          <option value="Q1">Q1 - April, May, June</option>
          <option value="Q2">Q2 - July, August, Sept</option>
          <option value="Q3">Q3 - Oct, Nov, Dec</option>
          <option value="Q4">Q4 - Jan, Feb, March Year {nextYear}</option>
        </select>
      </div>
    </div>
  );
};
