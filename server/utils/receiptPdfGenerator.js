import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { paiseToRupees, formatINR, numberToWordsINR } from './currency.js';
import { config } from '../config/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const logoPath = path.resolve(__dirname, '..', 'assets', 'logo.jpg');

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
    }
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      return `${day}/${month}/${d.getFullYear()}`;
    }
    return dateStr;
  } catch {
    return dateStr;
  }
};

/**
 * Generates an official Payment Receipt PDF matching Y's Rialto design:
 * - Top Left: Y's Rialto Logo
 * - Top Right: Owner Details & Address
 * - Thin divider line
 * - Center: PAYMENT RECEIPT
 * - Left: Payment Date, Description, Payment Mode, Amount in Words
 * - Right: Green Amount Received Card
 * - Middle: Received From (Customer)
 * - Bottom: "Payment for" table (Invoice Number, Invoice Date, Invoice Amount, Withholding Tax, Payment Amount)
 * - Footer: THIS IS AN ELECTRONICALLY GENERATED RECEIPT
 */
export const generateReceiptPDF = async (receiptData) => {
  return new Promise((resolve, reject) => {
    try {
      const {
        id,
        receipt_number,
        payment_date,
        payment_mode = 'Bank Transfer',
        reference_number = '',
        description = '',
        total_settlement_paise = 0,
        amount_received_paise = 0,
        credit_applied_paise = 0,
        excess_amount_paise = 0,
        tds_amount_paise = 0,
        customer = {},
        owner = {},
        invoice = {},
      } = receiptData || {};

      // Output directory
      const storageDir = config.storageDir || path.resolve(__dirname, '..', 'storage');
      const receiptsDir = path.join(storageDir, 'receipts');
      if (!fs.existsSync(receiptsDir)) {
        fs.mkdirSync(receiptsDir, { recursive: true });
      }

      const safeReceiptNumber = String(receipt_number || id).replace(/[^a-zA-Z0-9_-]/g, '_');
      const ownerWords = (owner?.name || '').trim().split(/\s+/).filter(Boolean);
      const ownerFirstTwo = (ownerWords.length >= 2 ? `${ownerWords[0]} ${ownerWords[1]}` : (ownerWords[0] || 'Owner')).replace(/[\\/:*?"<>|]/g, '');

      const pDate = payment_date ? new Date(payment_date) : new Date();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const year = !isNaN(pDate.getFullYear()) ? pDate.getFullYear() : '2026';
      const shortMonthStr = !isNaN(pDate.getMonth()) ? monthNames[pDate.getMonth()] : 'Nov';

      const fileName = `${safeReceiptNumber}_${ownerFirstTwo}_${shortMonthStr}_${year}.pdf`;
      const filePath = path.join(receiptsDir, fileName);

      const doc = new PDFDocument({
        size: 'A4',
        margin: 36,
        autoFirstPage: true,
      });

      const writeStream = fs.createWriteStream(filePath);
      doc.pipe(writeStream);

      // Colors
      const primaryDark = '#1e293b';
      const textGray = '#64748b';
      const lightBorder = '#e2e8f0';
      const cardGreen = '#68a650';
      const tableHeaderBg = '#f8fafc';

      // Register Google Fonts (Roboto) bundled in assets for proper Unicode ₹ Rupee support
      const robotoRegular = path.resolve(__dirname, '..', 'assets', 'fonts', 'Roboto-Regular.woff');
      const robotoBold = path.resolve(__dirname, '..', 'assets', 'fonts', 'Roboto-Bold.woff');
      const hasRoboto = fs.existsSync(robotoRegular) && fs.existsSync(robotoBold);

      if (hasRoboto) {
        doc.registerFont('AppRegular', robotoRegular);
        doc.registerFont('AppBold', robotoBold);
      }

      const fontReg = hasRoboto ? 'AppRegular' : 'Helvetica';
      const fontBold = hasRoboto ? 'AppBold' : 'Helvetica-Bold';

      const pageLeft = 40;
      const pageWidth = 515;

      // 1. Header: Logo (left) and Owner info (right)
      let headerY = 40;
      if (fs.existsSync(logoPath)) {
        try {
          doc.image(logoPath, pageLeft, headerY, { width: 110 });
        } catch {
          doc.fontSize(22).font(fontBold).fillColor('#6a1a24').text("Y's", pageLeft, headerY);
          doc.fontSize(22).font(fontBold).text('Rialto', pageLeft, headerY + 22);
        }
      } else {
        doc.fontSize(22).font(fontBold).fillColor('#6a1a24').text("Y's", pageLeft, headerY);
        doc.fontSize(22).font(fontBold).text('Rialto', pageLeft, headerY + 22);
      }

      // Owner info (right aligned)
      const ownerRightX = pageLeft + 200;
      const ownerWidth = 315;
      doc.fontSize(11).font(fontBold).fillColor(primaryDark).text(owner.name || 'Owner', ownerRightX, headerY, { width: ownerWidth, align: 'right' });

      // Owner address / details
      let ownerAddrText = '';
      if (owner.address) {
        ownerAddrText = owner.address;
      } else if (owner.bank_details_text) {
        // First 2 lines of bank details if address not set
        const lines = owner.bank_details_text.split('\n').filter(l => l.trim()).slice(0, 2);
        ownerAddrText = lines.join('\n');
      } else {
        ownerAddrText = 'Keralam, India';
      }

      doc.fontSize(9.5).font(fontReg).fillColor(textGray).text(ownerAddrText, ownerRightX, headerY + 16, {
        width: ownerWidth,
        align: 'right',
        lineGap: 2.5,
      });

      // 2. Horizontal Divider
      const divY = 145;
      doc.moveTo(pageLeft, divY).lineTo(pageLeft + pageWidth, divY).strokeColor(lightBorder).lineWidth(0.75).stroke();

      // 3. Center Title: PAYMENT RECEIPT
      const titleY = divY + 16;
      doc.fontSize(15).font(fontBold).fillColor('#1e293b').text('PAYMENT RECEIPT', pageLeft, titleY, {
        width: pageWidth,
        align: 'center',
        characterSpacing: 1,
      });

      // 4. Details Section (Split Left & Right)
      const detailsY = titleY + 34;
      const leftColWidth = 330;
      const rightColX = pageLeft + leftColWidth + 15;
      const rightColWidth = pageWidth - leftColWidth - 15; // ~170px

      // Left Column Details
      let currentY = detailsY;
      const rowGap = 28;

      // Row A: Payment Date
      doc.fontSize(9.5).font(fontReg).fillColor(textGray).text('Payment Date', pageLeft, currentY);
      doc.fontSize(10).font(fontBold).fillColor(primaryDark).text(formatDate(payment_date), pageLeft + 125, currentY);
      doc.moveTo(pageLeft + 125, currentY + 14).lineTo(pageLeft + leftColWidth, currentY + 14).strokeColor('#f1f5f9').lineWidth(0.75).stroke();

      // Row B: Description
      currentY += rowGap;
      const formatMonthName = (monthStr) => {
        if (!monthStr) return '';
        if (/^\d{4}-\d{2}$/.test(monthStr)) {
          const [year, month] = monthStr.split('-');
          const date = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
          const monthName = date.toLocaleString('en-US', { month: 'long' });
          return `${monthName} ${year}`;
        }
        return monthStr;
      };

      let descText = description;
      const monthFormatted = invoice && invoice.billing_month ? formatMonthName(invoice.billing_month) : '';
      const invoiceItemsStr = (invoice && invoice.item_names_concat ? String(invoice.item_names_concat) : '').toLowerCase();
      const invoiceHasRent = invoiceItemsStr.includes('rent') || !invoiceItemsStr; // default to rent if unspecified
      const invoiceHasCam = invoiceItemsStr.includes('maintenance') || invoiceItemsStr.includes('cam') || invoiceItemsStr.includes('common area');

      if (!descText) {
        if (monthFormatted) {
          if (invoiceHasRent && invoiceHasCam) {
            descText = `Rent & CAM Charges for the Month of ${monthFormatted}`;
          } else if (invoiceHasCam && !invoiceHasRent) {
            descText = `Common Area Maintenance for the Month of ${monthFormatted}`;
          } else {
            descText = `Rent for the Month of ${monthFormatted}`;
          }
        } else {
          descText = 'Rental Payment Settlement';
        }
      } else {
        // Convert any ISO month pattern like 2026-11 into natural "November 2026"
        descText = descText.replace(/\b(\d{4})-(\d{2})\b/g, (match, y, m) => {
          const date = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
          return `${date.toLocaleString('en-US', { month: 'long' })} ${y}`;
        });

        // If description erroneously contains "Rent & CAM Charges" but invoice items only contain Rent (no CAM)
        if (invoice && invoice.item_names_concat && invoiceHasRent && !invoiceHasCam) {
          descText = descText.replace(/Rent & CAM Charges/gi, 'Rent').replace(/Rent & CAM/gi, 'Rent');
        }
      }

      doc.fontSize(9.5).font(fontReg).fillColor(textGray).text('Description', pageLeft, currentY);
      doc.fontSize(10).font(fontBold).fillColor(primaryDark).text(descText, pageLeft + 125, currentY, { width: leftColWidth - 125 });
      const descHeight = Math.max(16, doc.heightOfString(descText, { width: leftColWidth - 125 }));
      doc.moveTo(pageLeft + 125, currentY + descHeight + 1).lineTo(pageLeft + leftColWidth, currentY + descHeight + 1).strokeColor('#f1f5f9').lineWidth(0.75).stroke();

      // Row C: Payment Mode
      currentY += Math.max(rowGap, descHeight + 10);
      doc.fontSize(9.5).font(fontReg).fillColor(textGray).text('Payment Mode', pageLeft, currentY);
      doc.fontSize(10).font(fontBold).fillColor(primaryDark).text(payment_mode || 'Bank Transfer', pageLeft + 125, currentY);
      doc.moveTo(pageLeft + 125, currentY + 14).lineTo(pageLeft + leftColWidth, currentY + 14).strokeColor('#f1f5f9').lineWidth(0.75).stroke();

      // Row D: Amount in Words
      currentY += rowGap;
      const displayAmountPaise = amount_received_paise > 0 ? amount_received_paise : (total_settlement_paise || 0);
      const wordsText = numberToWordsINR(displayAmountPaise);
      doc.fontSize(9.5).font(fontReg).fillColor(textGray).text(amount_received_paise === 0 && credit_applied_paise > 0 ? 'Amount Settled In Words' : 'Amount Received In Words', pageLeft, currentY, { width: 120 });
      doc.fontSize(9.5).font(fontBold).fillColor(primaryDark).text(wordsText, pageLeft + 125, currentY, { width: leftColWidth - 125, lineGap: 2 });
      const wordsHeight = Math.max(16, doc.heightOfString(wordsText, { width: leftColWidth - 125 }));
      doc.moveTo(pageLeft + 125, currentY + wordsHeight + 2).lineTo(pageLeft + leftColWidth, currentY + wordsHeight + 2).strokeColor('#f1f5f9').lineWidth(0.75).stroke();

      // Right Column: Green Amount Card
      const cardHeight = 72;
      const cardY = detailsY;
      doc.roundedRect(rightColX, cardY, rightColWidth, cardHeight, 6).fillColor(cardGreen).fill();

      doc.fontSize(9.5).font(fontReg).fillColor('#ffffff').text(amount_received_paise === 0 && credit_applied_paise > 0 ? 'Amount Settled' : 'Amount Received', rightColX, cardY + 14, {
        width: rightColWidth,
        align: 'center',
      });

      const formattedReceived = formatINR(displayAmountPaise);
      doc.fontSize(19).font(fontBold).fillColor('#ffffff').text(formattedReceived, rightColX, cardY + 34, {
        width: rightColWidth,
        align: 'center',
      });

      // 5. Received From Section
      const receivedFromY = Math.max(currentY + wordsHeight + 26, cardY + cardHeight + 26);
      doc.fontSize(9.5).font(fontBold).fillColor(textGray).text('Received From', pageLeft, receivedFromY);

      const custName = customer.company_name || customer.contact_person || customer.customer_name || 'Tenant';
      doc.fontSize(11.5).font(fontBold).fillColor(primaryDark).text(custName, pageLeft, receivedFromY + 16);

      let custAddress = customer.address || '';
      if (!custAddress && customer.city) {
        custAddress = `${customer.city}, ${customer.state || 'Keralam'} ${customer.pincode || ''}`;
      }
      let custAddrHeight = 0;
      if (custAddress) {
        doc.fontSize(9.5).font(fontReg).fillColor(primaryDark).text(custAddress, pageLeft, receivedFromY + 32, {
          width: 320,
          lineGap: 2.5,
        });
        custAddrHeight = doc.heightOfString(custAddress, { width: 320, lineGap: 2.5 });
      }

      // 6. "Payment for" Table Section
      const tableSectionY = Math.max(receivedFromY + 80, receivedFromY + 36 + custAddrHeight + 14);
      doc.fontSize(12).font(fontBold).fillColor(primaryDark).text('Payment for', pageLeft, tableSectionY);

      // Table Header Strip - 5 columns
      const tableY = tableSectionY + 18;
      const headerHeight = 24;
      doc.rect(pageLeft, tableY, pageWidth, headerHeight).fillColor(tableHeaderBg).fill();
      doc.rect(pageLeft, tableY, pageWidth, headerHeight).strokeColor(lightBorder).lineWidth(0.5).stroke();

      const col1W = 105; // Invoice Number
      const col2W = 85;  // Invoice Date
      const col3W = 105; // Invoice Amount
      const col4W = 105; // Withholding Tax
      const col5W = pageWidth - col1W - col2W - col3W - col4W; // Payment Amount

      const col1X = pageLeft + 8;
      const col2X = pageLeft + col1W;
      const col3X = col2X + col2W;
      const col4X = col3X + col3W;
      const col5X = col4X + col4W;

      doc.fontSize(9).font(fontBold).fillColor(textGray);
      doc.text(invoice.invoice_number ? 'Invoice Number' : 'Payment Type', col1X, tableY + 7, { width: col1W - 8 });
      doc.text('Invoice Date', col2X, tableY + 7, { width: col2W });
      doc.text('Invoice Amount', col3X, tableY + 7, { width: col3W - 8, align: 'right' });
      doc.text('Withholding Tax', col4X, tableY + 7, { width: col4W - 8, align: 'right' });
      doc.text('Payment Amount', col5X, tableY + 7, { width: col5W - 8, align: 'right' });

      // Table Row
      const rowY = tableY + headerHeight;
      const rowHeight = 28;
      doc.rect(pageLeft, rowY, pageWidth, rowHeight).strokeColor(lightBorder).lineWidth(0.5).stroke();

      const invNumber = invoice.invoice_number || (reference_number ? `Advance Ref: ${reference_number}` : 'Advance Payment');
      const invDate = formatDate(invoice.invoice_date || payment_date);
      const invTotal = invoice.invoice_number ? formatINR(invoice.total_amount_paise || total_settlement_paise) : '\u2014';
      const invTds = invoice.invoice_number ? formatINR(invoice.tds_amount_paise || tds_amount_paise || 0) : '\u2014';
      const appliedToInv = excess_amount_paise > 0 ? (amount_received_paise - excess_amount_paise) : amount_received_paise;
      const invPaid = formatINR(appliedToInv);

      doc.fontSize(9.5).font(fontReg).fillColor(primaryDark);
      doc.text(invNumber, col1X, rowY + 8, { width: col1W - 8 });
      doc.text(invDate, col2X, rowY + 8, { width: col2W });
      doc.text(invTotal, col3X, rowY + 8, { width: col3W - 8, align: 'right' });
      doc.text(invTds, col4X, rowY + 8, { width: col4W - 8, align: 'right' });
      doc.font(fontBold).text(invPaid, col5X, rowY + 8, { width: col5W - 8, align: 'right' });

      // If excess payment exists, render excess notice box
      if (excess_amount_paise > 0) {
        const excessY = rowY + rowHeight + 10;
        doc.rect(pageLeft, excessY, pageWidth, 26).fillColor('#f0fdf4').strokeColor('#86efac').lineWidth(0.5).fillAndStroke();
        doc.fontSize(9).font(fontBold).fillColor('#166534').text(
          `Credit Recorded: ${formatINR(excess_amount_paise)} excess amount credited to tenant account`,
          pageLeft + 10,
          excessY + 8,
          { width: pageWidth - 20 }
        );
      }

      // 7. Footer
      // const footerY = 760;
      // doc.fontSize(7.5).font(fontReg).fillColor('#94a3b8').text('THIS IS AN ELECTRONICALLY GENERATED RECEIPT', pageLeft, footerY, {
      //   width: pageWidth,
      //   align: 'center',
      //   characterSpacing: 0.5,
      // });

      doc.end();

      writeStream.on('finish', () => {
        resolve({ filePath, fileName });
      });

      writeStream.on('error', (err) => {
        reject(err);
      });
    } catch (err) {
      reject(err);
    }
  });
};
