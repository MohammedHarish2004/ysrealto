/**
 * Currency utilities for Y's rialto Managing System
 * Indian Rupees (INR - ₹) with integer paise precision
 */

export const paiseToRupees = (paise) => {
  if (paise === null || paise === undefined) return 0;
  return Number(paise) / 100;
};

export const rupeesToPaise = (rupees) => {
  if (rupees === null || rupees === undefined) return 0;
  return Math.round(Number(rupees) * 100);
};

export const formatINR = (paise) => {
  const rupees = paiseToRupees(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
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
