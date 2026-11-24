import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Check, X } from 'lucide-react';

/**
 * TaxYearFilter - Bulletproof Dynamic Tax Year & Quarter Picker
 * - Uses React Portal to document.body so it NEVER clips or hides under overflow:hidden on any card/table.
 * - Dynamic Year Picker (< Year >): click arrows or type any year without limits.
 * - Shows Quarters (Q1, Q2, Q3, Q4) for that selected year only.
 * - Smart auto-flip positioning: flips upward if near the bottom of the viewport.
 */
export const TaxYearFilter = ({
  value = { year: 2026, quarter: '' },
  onChange,
  className = '',
  label = 'Tax Year',
}) => {
  const currentYear = new Date().getFullYear();
  const initialYear = value?.year || currentYear || 2026;

  const [isOpen, setIsOpen] = useState(false);
  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [yearInput, setYearInput] = useState(String(initialYear));
  const [selectedQuarter, setSelectedQuarter] = useState(() => value?.quarter || '');
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0, width: 280, showAbove: false });

  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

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
    if (selectedQuarter) {
      notifyChange(newYear, selectedQuarter);
    }
  };

  const handleYearInputBlur = () => {
    const parsed = parseInt(yearInput, 10);
    if (!isNaN(parsed) && parsed >= 1900 && parsed <= 2100) {
      handleYearChange(parsed);
    } else {
      setYearInput(String(selectedYear));
    }
  };

  const handleYearInputKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.target.blur();
    }
  };

  const handleSelectOption = (quarterKey) => {
    setSelectedQuarter(quarterKey);
    notifyChange(selectedYear, quarterKey);
    setIsOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    setSelectedQuarter('');
    notifyChange(selectedYear, '');
  };

  // Calculate dynamic floating position anchored to trigger button
  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = Math.max(270, rect.width);
    const popoverHeight = 290;
    const spaceBelow = window.innerHeight - rect.bottom;
    const showAbove = spaceBelow < popoverHeight && rect.top > popoverHeight;

    const top = showAbove
      ? rect.top - popoverHeight - 4
      : rect.bottom + 4;

    const maxLeft = window.innerWidth - popoverWidth - 12;
    const left = Math.max(12, Math.min(rect.left, maxLeft));

    setPopoverPos({ top, left, width: popoverWidth, showAbove });
  }, []);

  const toggleOpen = () => {
    if (!isOpen) {
      updatePosition();
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  // Close when clicking outside or resizing/scrolling
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (e) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target) &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    const handleScrollOrResize = () => {
      updatePosition();
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  const nextYear = selectedYear + 1;

  // Format button label text
  const getDisplayLabel = () => {
    if (!selectedQuarter) {
      return 'All Dates / All Time';
    }
    if (selectedQuarter === 'all') {
      return `Tax Year ${selectedYear}–${nextYear} (All)`;
    }
    if (selectedQuarter === 'Q1') return `TY ${selectedYear} - Q1 (Apr-Jun)`;
    if (selectedQuarter === 'Q2') return `TY ${selectedYear} - Q2 (Jul-Sep)`;
    if (selectedQuarter === 'Q3') return `TY ${selectedYear} - Q3 (Oct-Dec)`;
    if (selectedQuarter === 'Q4') return `TY ${selectedYear} - Q4 (Jan-Mar ${nextYear})`;
    return `TY ${selectedYear} - ${selectedQuarter}`;
  };

  return (
    <div className={`w-full ${className}`}>
      {label && <label className="block text-[11px] font-semibold text-slate-500 mb-1">{label}</label>}

      {/* Trigger Button: Form Input appearance */}
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleOpen}
        className={`w-full flex items-center justify-between px-2.5 py-1.5 border rounded-lg text-xs bg-white transition-all text-left select-none ${
          selectedQuarter
            ? 'border-blue-500 text-blue-900 bg-blue-50/20 font-medium ring-1 ring-blue-500/20'
            : 'border-slate-200 text-slate-700 hover:border-slate-300'
        }`}
        title={getDisplayLabel()}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Calendar className={`w-3.5 h-3.5 shrink-0 ${selectedQuarter ? 'text-blue-600' : 'text-slate-400'}`} />
          <span className="truncate">{getDisplayLabel()}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-1.5">
          {selectedQuarter && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              className="p-0.5 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-colors"
              title="Clear tax year filter"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {/* Popover Menu Portaled to document.body: NEVER CLIPPED BY OVERFLOW! */}
      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: `${popoverPos.top}px`,
              left: `${popoverPos.left}px`,
              width: `${popoverPos.width}px`,
              zIndex: 99999,
            }}
            className="bg-white rounded-xl shadow-2xl border border-slate-200/90 p-2 text-xs font-sans animate-in fade-in zoom-in-95 duration-100"
          >
            {/* Header: SELECT TAX YEAR < 2026 > */}
            <div className="flex items-center justify-between px-1.5 py-1 mb-2 border-b border-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Select Tax Year
              </span>

              {/* Dynamic Year Picker */}
              <div className="flex items-center bg-slate-100/90 rounded-md border border-slate-200">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleYearChange(selectedYear - 1);
                  }}
                  className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/80 rounded-l transition-colors"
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
                  className="w-11 text-center font-bold text-xs text-slate-800 bg-transparent focus:outline-none focus:bg-white rounded py-0.5 cursor-text"
                  title="Click to type any year, or use arrows"
                />

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleYearChange(selectedYear + 1);
                  }}
                  className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/80 rounded-r transition-colors"
                  title="Next Tax Year"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quarters Options List for THAT Year */}
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => handleSelectOption('')}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  !selectedQuarter
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>All Dates / All Time</span>
                {!selectedQuarter && <Check className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => handleSelectOption('all')}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  selectedQuarter === 'all'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>All (Tax Year {selectedYear}–{nextYear})</span>
                {selectedQuarter === 'all' && <Check className="w-3.5 h-3.5" />}
              </button>

              <div className="my-1 border-t border-slate-100" />

              <button
                type="button"
                onClick={() => handleSelectOption('Q1')}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  selectedQuarter === 'Q1'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>Q1 - April, May, June</span>
                {selectedQuarter === 'Q1' && <Check className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => handleSelectOption('Q2')}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  selectedQuarter === 'Q2'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>Q2 - July, August, Sept</span>
                {selectedQuarter === 'Q2' && <Check className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => handleSelectOption('Q3')}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  selectedQuarter === 'Q3'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>Q3 - Oct, Nov, Dec</span>
                {selectedQuarter === 'Q3' && <Check className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => handleSelectOption('Q4')}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                  selectedQuarter === 'Q4'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>Q4 - Jan, Feb, March Year {nextYear}</span>
                {selectedQuarter === 'Q4' && <Check className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
