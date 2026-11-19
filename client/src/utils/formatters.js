/**
 * General Utilities & Formatters for Y's Rialto Managing System
 * Covers financial paise conversions, Indian numbering, dates, billing periods, and Zoho status tracking.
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

// Format dynamic receipt description according to actual invoice line items (Rent, CAM, or both)
export const formatReceiptDescription = (itemNamesConcat, billingMonth) => {
  let monthText = '';
  if (billingMonth && /^\d{4}-\d{2}$/.test(billingMonth)) {
    const [y, m] = billingMonth.split('-');
    const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
    const monthName = d.toLocaleString('en-US', { month: 'long' });
    monthText = ` for the Month of ${monthName} ${y}`;
  }

  if (!itemNamesConcat) {
    return monthText ? `Rent${monthText}` : 'Rental Payment Settlement';
  }

  const str = String(itemNamesConcat).toLowerCase();
  const hasRent = str.includes('rent');
  const hasCam = str.includes('maintenance') || str.includes('cam') || str.includes('common area');

  if (hasRent && hasCam) {
    return `Rent & CAM Charges${monthText}`;
  } else if (hasRent) {
    return `Rent${monthText}`;
  } else if (hasCam) {
    return `Common Area Maintenance${monthText}`;
  } else {
    const firstItem = itemNamesConcat.split(';;')[0].replace(/ of \w+ \d{4}/i, '').replace(/ for the Month of \w+ \d{4}/i, '').trim();
    return `${firstItem || 'Rent'}${monthText}`;
  }
};

// Calculate default due date as 10th of next month following billing month
export const getDefaultDueDateForMonth = (monthStr) => {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) {
    const d = new Date();
    const nextMonth = new Date(d.getFullYear(), d.getMonth() + 1, 10);
    const y = nextMonth.getFullYear();
    const m = String(nextMonth.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-10`;
  }
  const [yStr, mStr] = monthStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  // In JS Date, m (1-12) used as 0-indexed month parameter automatically evaluates to the next month!
  const nextMonthDate = new Date(y, m, 10);
  const nextY = nextMonthDate.getFullYear();
  const nextM = String(nextMonthDate.getMonth() + 1).padStart(2, '0');
  return `${nextY}-${nextM}-10`;
};

// Calculate standard billing period (1st to last day 30/31 of month)
export const getPeriodDatesForMonth = (monthStr) => {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) {
    return { from: '', to: '' };
  }
  const [yStr, mStr] = monthStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const from = `${monthStr}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const to = `${monthStr}-${String(lastDay).padStart(2, '0')}`;
  return { from, to };
};

const ones = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];

const tens = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
];

const convertTwoDigits = (num) => {
  if (num === 0) return '';
  if (num < 20) return ones[num];
  const t = tens[Math.floor(num / 10)];
  const o = ones[num % 10];
  return o ? `${t}-${o}` : t;
};

const convertThreeDigits = (num) => {
  let str = '';
  if (num >= 100) {
    str += `${ones[Math.floor(num / 100)]} Hundred `;
    num %= 100;
  }
  if (num > 0) {
    str += convertTwoDigits(num);
  }
  return str.trim();
};

export const numberToWordsINR = (paise) => {
  const totalRupees = Math.floor(Math.abs(Number(paise || 0)) / 100);
  const remainingPaise = Math.round(Math.abs(Number(paise || 0)) % 100);

  if (totalRupees === 0 && remainingPaise === 0) {
    return 'Indian Rupee Zero Only';
  }

  let crore = Math.floor(totalRupees / 10000000);
  let rem = totalRupees % 10000000;
  let lakh = Math.floor(rem / 100000);
  rem %= 100000;
  let thousand = Math.floor(rem / 1000);
  let hundred = rem % 1000;

  let words = '';
  if (crore > 0) words += `${convertTwoDigits(crore)} Crore `;
  if (lakh > 0) words += `${convertTwoDigits(lakh)} Lakh `;
  if (thousand > 0) words += `${convertTwoDigits(thousand)} Thousand `;
  if (hundred > 0) words += `${convertThreeDigits(hundred)} `;

  words = words.trim();
  let result = words ? `Indian Rupee ${words}` : 'Indian Rupee Zero';

  if (remainingPaise > 0) {
    result += ` and ${convertTwoDigits(remainingPaise)} Paise`;
  }

  return `${result} Only`;
};

/**
 * Calculates Zoho Books style status and countdown tracking for invoices:
 * - Paid: 'Paid'
 * - Unsent / Draft: 'Draft' (Not Sent)
 * - Sent & Pending:
 *     - If due in future: 'Overdue in X days'
 *     - If due today: 'Due Today'
 *     - If overdue: 'Overdue by X days'
 */
export const getInvoiceZohoStatus = (invoice) => {
  if (!invoice) return { label: 'Pending', variant: 'default', isEmailed: false };

  if (invoice.status === 'paid' || (invoice.outstanding_amount_paise === 0 && invoice.paid_amount_paise > 0)) {
    return { label: 'Paid', variant: 'paid', isEmailed: invoice.email_status === 'sent' };
  }

  if (
    invoice.status === 'partially_paid' ||
    invoice.status === 'partial' ||
    (invoice.paid_amount_paise > 0 && invoice.outstanding_amount_paise > 0)
  ) {
    return { label: 'Partially Paid', variant: 'partially_paid', isEmailed: invoice.email_status === 'sent' };
  }

  const isEmailed = invoice.email_status === 'sent';

  if (!isEmailed) {
    return {
      label: 'Pending',
      sublabel: 'Not Sent',
      variant: 'default',
      isEmailed: false,
    };
  }

  // Invoice was sent via email, calculate Zoho Books style countdown based on due_date
  if (!invoice.due_date) {
    return { label: 'Sent', variant: 'info', isEmailed: true };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [y, m, d] = invoice.due_date.split('-').map(Number);
  const dueDate = new Date(y, m - 1, d);
  dueDate.setHours(0, 0, 0, 0);

  const diffTime = dueDate.getTime() - today.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays > 0) {
    return {
      label: `Overdue in ${diffDays} day${diffDays === 1 ? '' : 's'}`,
      sublabel: 'Sent',
      variant: 'pending',
      days: diffDays,
      isOverdue: false,
      isEmailed: true,
    };
  } else if (diffDays === 0) {
    return {
      label: 'Due Today',
      sublabel: 'Sent',
      variant: 'warning',
      days: 0,
      isOverdue: false,
      isEmailed: true,
    };
  } else {
    const pastDays = Math.abs(diffDays);
    return {
      label: `Overdue by ${pastDays} day${pastDays === 1 ? '' : 's'}`,
      sublabel: 'Sent',
      variant: 'overdue',
      days: pastDays,
      isOverdue: true,
      isEmailed: true,
    };
  }
};
