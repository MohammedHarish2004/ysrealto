/**
 * Financial and Date formatting utilities for Y's Realto Managing System
 * All financial amounts are handled in integer paise to avoid floating-point issues.
 */

// Convert integer paise to formatted Indian Rupees string (e.g. ₹10,000.00)
export const formatINR = (paise) => {
  if (paise === null || paise === undefined || isNaN(paise)) {
    return '₹0.00';
  }
  const rupees = Number(paise) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
};

// Convert rupees (user input) to integer paise for API payload
export const rupeesToPaise = (rupees) => {
  if (rupees === null || rupees === undefined || rupees === '') return 0;
  const num = typeof rupees === 'string' ? parseFloat(rupees.replace(/,/g, '')) : Number(rupees);
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
};

// Convert integer paise to simple rupees number
export const paiseToRupees = (paise) => {
  if (!paise) return 0;
  return Number(paise) / 100;
};

// Format date string to DD/MM/YYYY (Indian standard format)
export const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      // Assuming YYYY-MM-DD
      const [year, month, day] = parts;
      return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return dateStr;
  }
};

// Format billing month (e.g., '2026-10' to 'October 2026')
export const formatBillingMonth = (monthStr) => {
  if (!monthStr) return '—';
  try {
    const [year, month] = monthStr.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  } catch {
    return monthStr;
  }
};
