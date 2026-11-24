import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { paiseToRupees, formatINR, numberToWordsINR } from './currency.js';
import { get } from '../database/db.js';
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
 * Generate Invoice PDF matching Y's Rialto format exactly
 */
export const generateInvoicePDF = async (invoiceData, dscSettings = {}) => {
  return new Promise(async (resolve, reject) => {
    try {
      const {
        invoice_number,
        invoice_date,
        due_date,
        period_from,
        period_to,
        billing_month,
        total_amount_paise,
        tds_amount_paise = 0,
        customer_snapshot,
        owner_snapshot,
        items = [],
      } = invoiceData;

      // Fetch TDS rate dynamically from settings
      let tdsRatePct = 31.2;
      try {
        const tdsRateSetting = await get("SELECT value FROM settings WHERE key = 'default_tds_rate'");
        tdsRatePct = parseFloat(tdsRateSetting?.value || '31.2');
      } catch (e) { /* fallback to 31.2 */ }

      const year = billing_month ? billing_month.split('-')[0] : '2026';
      const month = billing_month ? billing_month.split('-')[1] : '10';
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const fullMonthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const monthIdx = parseInt(month, 10) - 1;
      const shortMonthStr = (monthIdx >= 0 && monthIdx < 12) ? monthNames[monthIdx] : month;
      const fullMonthName = (monthIdx >= 0 && monthIdx < 12) ? fullMonthNames[monthIdx] : shortMonthStr;

      const dirPath = path.resolve(config.storageDir, 'invoices');
      fs.mkdirSync(dirPath, { recursive: true });

      const ownerWords = (owner_snapshot?.name || '').trim().split(/\s+/).filter(Boolean);
      const ownerFirstTwo = (ownerWords.length >= 2 ? `${ownerWords[0]} ${ownerWords[1]}` : (ownerWords[0] || 'Owner')).replace(/[\\/:*?"<>|]/g, '');
      const safeInvoiceNum = String(invoice_number).replace(/[^a-zA-Z0-9_-]/g, '_');
      const pdfFilename = `${safeInvoiceNum}_${ownerFirstTwo}_${shortMonthStr}_${year}.pdf`;
      const filePath = path.resolve(dirPath, pdfFilename);
      const writeStream = fs.createWriteStream(filePath);

      const doc = new PDFDocument({
        size: 'A4', // 595.28 x 841.89
        margin: 36,
        bufferPages: true,
      });

      doc.pipe(writeStream);

      // Register Google Fonts (Roboto) bundled directly in assets for cross-platform portability
      const robotoRegular = path.resolve(__dirname, '..', 'assets', 'fonts', 'Roboto-Regular.woff');
      const robotoBold = path.resolve(__dirname, '..', 'assets', 'fonts', 'Roboto-Bold.woff');
      const hasRoboto = fs.existsSync(robotoRegular) && fs.existsSync(robotoBold);

      if (hasRoboto) {
        doc.registerFont('AppRegular', robotoRegular);
        doc.registerFont('AppBold', robotoBold);
      }

      const fontReg = hasRoboto ? 'AppRegular' : 'Helvetica';
      const fontBold = hasRoboto ? 'AppBold' : 'Helvetica-Bold';
      const fontItalic = hasRoboto ? 'AppRegular' : 'Helvetica-Oblique';

      // Colors
      const black = '#111827';
      const gray = '#4b5563';
      const lightGray = '#9ca3af';
      const borderColor = '#b0b7c3';
      const tableHeaderBg = '#f4f5f7';

      const pageLeft = 36;
      const pageWidth = 523;
      const pageTop = 36;
      const pageHeight = 770;

      // 1. Full page outer border
      doc.rect(pageLeft, pageTop, pageWidth, pageHeight).lineWidth(0.8).strokeColor(borderColor).stroke();

      // 2. Top Header: Logo (Left) & Owner Info (Center/Right)
      let currentY = pageTop + 14;

      if (fs.existsSync(logoPath)) {
        doc.image(logoPath, pageLeft + 14, currentY, { width: 105 });
      } else {
        doc.fontSize(18).font(fontBold).fillColor(black).text("Y's Rialto", pageLeft + 14, currentY);
      }

      // Owner details block
      const ownerX = pageLeft + 140;
      const ownerTextWidth = 240;

      doc.fontSize(11).font(fontBold).fillColor(black);
      const nameText = owner_snapshot.name || '';
      doc.text(nameText, ownerX, currentY, { width: ownerTextWidth });
      const nameH = doc.heightOfString(nameText, { width: ownerTextWidth });
      let ownerLineY = currentY + Math.max(15, nameH + 3);

      doc.fontSize(9.5).font(fontReg).fillColor(gray);
      if (owner_snapshot.pan) {
        const panText = `PAN NUMBER: ${owner_snapshot.pan}`;
        doc.text(panText, ownerX, ownerLineY, { width: ownerTextWidth });
        const panH = doc.heightOfString(panText, { width: ownerTextWidth });
        ownerLineY += Math.max(13, panH + 2);
      }
      if (owner_snapshot.address) {
        const addressLines = owner_snapshot.address.split('\n');
        for (const line of addressLines) {
          const trimmed = line.trim();
          if (trimmed) {
            doc.text(trimmed, ownerX, ownerLineY, { width: ownerTextWidth, lineGap: 1.5 });
            const addrH = doc.heightOfString(trimmed, { width: ownerTextWidth, lineGap: 1.5 });
            ownerLineY += Math.max(14, Math.ceil(addrH) + 3);
          }
        }
      }
      if (owner_snapshot.mobile) {
        const mobText = String(owner_snapshot.mobile);
        doc.text(mobText, ownerX, ownerLineY, { width: ownerTextWidth });
        const mobH = doc.heightOfString(mobText, { width: ownerTextWidth });
        ownerLineY += Math.max(14, Math.ceil(mobH) + 3);
      }
      if (owner_snapshot.email) {
        const emailText = String(owner_snapshot.email);
        doc.text(emailText, ownerX, ownerLineY, { width: ownerTextWidth });
        const emailH = doc.heightOfString(emailText, { width: ownerTextWidth });
        ownerLineY += Math.max(14, Math.ceil(emailH) + 3);
      }

      // "INVOICE" Title on far right
      doc.fontSize(24).font(fontBold).fillColor(black);
      doc.text('INVOICE', pageLeft + 350, currentY + 60, { width: 160, align: 'right' });

      // 3. Invoice Metadata Box
      const metaY = Math.max(ownerLineY + 12, currentY + 105);
      const metaHeight = 62;
      doc.rect(pageLeft, metaY, pageWidth, metaHeight).lineWidth(0.6).strokeColor(borderColor).stroke();

      // Vertical line splitting left and right
      const splitX = pageLeft + 261;
      doc.moveTo(splitX, metaY).lineTo(splitX, metaY + metaHeight).strokeColor(borderColor).stroke();

      // Left column: Invoice#, Date, Due Date
      doc.fontSize(9.5).font(fontReg).fillColor(gray);
      doc.text('Invoice#', pageLeft + 12, metaY + 8);
      doc.font(fontBold).fillColor(black).text(`: ${invoice_number}`, pageLeft + 90, metaY + 8);

      doc.font(fontReg).fillColor(gray).text('Invoice Date', pageLeft + 12, metaY + 26);
      doc.font(fontBold).fillColor(black).text(`: ${formatDate(invoice_date)}`, pageLeft + 90, metaY + 26);

      doc.font(fontReg).fillColor(gray).text('Due Date', pageLeft + 12, metaY + 44);
      doc.font(fontBold).fillColor(black).text(`: ${formatDate(due_date)}`, pageLeft + 90, metaY + 44);

      // Right column: Period From, Period To
      doc.font(fontReg).fillColor(gray).text('Period From', splitX + 12, metaY + 8);
      doc.font(fontBold).fillColor(black).text(`: ${formatDate(period_from)}`, splitX + 95, metaY + 8);

      doc.font(fontReg).fillColor(gray).text('Period To', splitX + 12, metaY + 26);
      doc.font(fontBold).fillColor(black).text(`: ${formatDate(period_to)}`, splitX + 95, metaY + 26);

      // 4. Bill To Section
      const billToY = metaY + metaHeight;
      let custAddrHeight = 0;
      if (customer_snapshot.address) {
        custAddrHeight = doc.heightOfString(customer_snapshot.address, { width: 480, lineGap: 2 });
      }
      const billToHeight = Math.max(78, 41 + custAddrHeight + 10);

      // Bill To Header Strip
      doc.rect(pageLeft, billToY, pageWidth, 18).fillColor(tableHeaderBg).fill();
      doc.rect(pageLeft, billToY, pageWidth, 18).strokeColor(borderColor).stroke();
      doc.fontSize(9).font(fontBold).fillColor(black).text('Bill To', pageLeft + 12, billToY + 4);

      // Bill To Content Box
      doc.rect(pageLeft, billToY + 18, pageWidth, billToHeight - 18).strokeColor(borderColor).stroke();
      doc.fontSize(11).font(fontBold).fillColor(black).text(customer_snapshot.company_name || '', pageLeft + 12, billToY + 25);
      doc.fontSize(9.5).font(fontReg).fillColor(gray);
      if (customer_snapshot.address) {
        doc.text(customer_snapshot.address, pageLeft + 12, billToY + 41, { width: 480, lineGap: 2 });
      }

      // 5. Line Items Table
      const tableY = billToY + billToHeight;
      const colHash = 32;
      const colRate = 85;
      const colAmount = 90;
      const colDesc = pageWidth - colHash - colRate - colAmount; // 523 - 32 - 85 - 90 = 316

      // Table Header Row
      const headerHeight = 22;
      doc.rect(pageLeft, tableY, pageWidth, headerHeight).fillColor(tableHeaderBg).fill();
      doc.rect(pageLeft, tableY, pageWidth, headerHeight).strokeColor(borderColor).stroke();

      doc.fontSize(9.5).font(fontBold).fillColor(black);
      doc.text('#', pageLeft + 4, tableY + 6, { width: colHash - 4, align: 'center' });
      doc.text('Item & Description', pageLeft + colHash + 10, tableY + 6, { width: colDesc });
      doc.text('Rate', pageLeft + colHash + colDesc, tableY + 6, { width: colRate - 8, align: 'right' });
      doc.text('Amount', pageLeft + colHash + colDesc + colRate, tableY + 6, { width: colAmount - 10, align: 'right' });

      // Vertical lines in table header
      doc.moveTo(pageLeft + colHash, tableY).lineTo(pageLeft + colHash, tableY + headerHeight).strokeColor(borderColor).stroke();
      doc.moveTo(pageLeft + colHash + colDesc, tableY).lineTo(pageLeft + colHash + colDesc, tableY + headerHeight).strokeColor(borderColor).stroke();
      doc.moveTo(pageLeft + colHash + colDesc + colRate, tableY).lineTo(pageLeft + colHash + colDesc + colRate, tableY + headerHeight).strokeColor(borderColor).stroke();

      // Table Data Rows
      let rowY = tableY + headerHeight;

      items.forEach((item, index) => {
        const itemRupees = paiseToRupees(item.allocated_amount_paise || 0);
        const formattedAmount = itemRupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        const rowHeight = 38;

        // Row border
        doc.rect(pageLeft, rowY, pageWidth, rowHeight).strokeColor(borderColor).stroke();

        // Vertical column lines
        doc.moveTo(pageLeft + colHash, rowY).lineTo(pageLeft + colHash, rowY + rowHeight).strokeColor(borderColor).stroke();
        doc.moveTo(pageLeft + colHash + colDesc, rowY).lineTo(pageLeft + colHash + colDesc, rowY + rowHeight).strokeColor(borderColor).stroke();
        doc.moveTo(pageLeft + colHash + colDesc + colRate, rowY).lineTo(pageLeft + colHash + colDesc + colRate, rowY + rowHeight).strokeColor(borderColor).stroke();

        // Col 1: Index
        doc.fontSize(9.5).font(fontReg).fillColor(gray).text(String(index + 1), pageLeft + 4, rowY + 11, { width: colHash - 4, align: 'center' });

        // Col 2: Title and below it Description
        const titleX = pageLeft + colHash + 10;
        let displayTitle = item.item_name || 'Line Item';
        const hasMonth = displayTitle.toLowerCase().includes(shortMonthStr.toLowerCase()) || displayTitle.toLowerCase().includes(fullMonthName.toLowerCase());
        if (!hasMonth && billing_month) {
          displayTitle = `${displayTitle} of ${fullMonthName} ${year}`;
        }
        doc.fontSize(10).font(fontBold).fillColor(black).text(displayTitle, titleX, rowY + 7, { width: colDesc - 16 });

        const rawDesc = item.description || item.item_description || '';
        if (rawDesc) {
          const itemDesc = (rawDesc.startsWith('(') && rawDesc.endsWith(')')) ? rawDesc : `(${rawDesc})`;
          doc.fontSize(9).font(fontReg).fillColor(gray).text(itemDesc, titleX, rowY + 22, { width: colDesc - 16 });
        }

        // Col 3: Rate
        doc.fontSize(9.5).font(fontReg).fillColor(black).text(formattedAmount, pageLeft + colHash + colDesc, rowY + 11, { width: colRate - 8, align: 'right' });

        // Col 4: Amount
        doc.fontSize(10).font(fontBold).fillColor(black).text(formattedAmount, pageLeft + colHash + colDesc + colRate, rowY + 11, { width: colAmount - 10, align: 'right' });

        rowY += rowHeight;
      });

      // Calculations for totals and TDS
      const totalRupees = paiseToRupees(total_amount_paise || 0);
      const effectiveTdsPaise = tds_amount_paise > 0 ? tds_amount_paise : Math.round((total_amount_paise || 0) * (tdsRatePct / 100));
      const tdsRupees = paiseToRupees(effectiveTdsPaise);
      const netPayablePaise = Math.max(0, (total_amount_paise || 0) - effectiveTdsPaise);
      const netPayableRupees = paiseToRupees(netPayablePaise);

      const formattedTotal = totalRupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const formattedTds = tdsRupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const formattedNet = netPayableRupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

      // 6. Bottom Totals & Signature Block
      const bottomStartY = rowY + 16;
      const rightBoxWidth = 210;
      const rightBoxX = pageLeft + pageWidth - rightBoxWidth;
      const leftBoxWidth = pageWidth - rightBoxWidth;

      let currentRightY = bottomStartY;
      const rowH = 22;

      // Sub Total row
      doc.rect(rightBoxX, currentRightY, rightBoxWidth, rowH).strokeColor(borderColor).stroke();
      doc.fontSize(9.5).font(fontReg).fillColor(black).text('Sub Total', rightBoxX + 12, currentRightY + 6);
      doc.font(fontBold).text(formattedTotal, rightBoxX + 70, currentRightY + 6, { width: rightBoxWidth - 82, align: 'right' });
      currentRightY += rowH;

      // Total row
      const totalRowH = 24;
      doc.rect(rightBoxX, currentRightY, rightBoxWidth, totalRowH).strokeColor(borderColor).stroke();
      doc.fontSize(11).font(fontBold).fillColor(black).text('Total', rightBoxX + 12, currentRightY + 6);
      doc.text(`₹ ${formattedTotal}`, rightBoxX + 70, currentRightY + 6, { width: rightBoxWidth - 82, align: 'right' });
      currentRightY += totalRowH;

      // Authorized Signature Box (Below Total)
      const sigBoxY = currentRightY + 6;
      const sigBoxHeight = 84;
      doc.rect(rightBoxX, sigBoxY, rightBoxWidth, sigBoxHeight).strokeColor(borderColor).stroke();

      const isSigned = invoiceData.signature_status === 'signed' || dscSettings.is_signed === true;
      const signerName = dscSettings.dsc_signer_name || 'MOHAMMED MAAZIN YASER';

      if (isSigned) {
        const signTextX = rightBoxX + 12;
        doc.fontSize(8.5).font(fontReg).fillColor(gray).text('Digitally signed by', signTextX, sigBoxY + 12);
        doc.fontSize(10).font(fontBold).fillColor(black).text(signerName, signTextX, sigBoxY + 24, { width: rightBoxWidth - 24 });

        const signedDate = invoiceData.signed_at ? new Date(invoiceData.signed_at) : new Date();
        const dateStr = formatDate(signedDate.toISOString().split('T')[0]);
        const timeStr = signedDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
        doc.fontSize(8.5).font(fontReg).fillColor(gray).text(`Date: ${dateStr} ${timeStr}`, signTextX, sigBoxY + 38);
      }

      // "Authorized Signature" at bottom right inside the box
      doc.fontSize(9.5).font(fontReg).fillColor(black);
      doc.text('Authorized Signature', rightBoxX + 10, sigBoxY + sigBoxHeight - 18, { width: rightBoxWidth - 20, align: 'right' });

      // Left Box: Total in Words, Bank Details, Terms & Conditions
      const leftPadX = pageLeft + 12;
      const leftContentWidth = leftBoxWidth - 24;
      let leftY = bottomStartY + 4;

      doc.fontSize(9.5).font(fontReg).fillColor(gray).text('Net Payable In Words', leftPadX, leftY);
      leftY += 15;

      doc.fontSize(10).font(fontBold).fillColor(black);
      const wordsStr = numberToWordsINR(total_amount_paise || 0);
      doc.text(wordsStr, leftPadX, leftY, { width: leftContentWidth, lineGap: 2 });
      const wordsH = doc.heightOfString(wordsStr, { width: leftContentWidth, lineGap: 2 });
      leftY += Math.ceil(wordsH) + 12;

      // Bank Details
      if (owner_snapshot.bank_details) {
        const bankLines = owner_snapshot.bank_details.split('\n');
        doc.fontSize(9).font(fontReg).fillColor(black);
        for (const line of bankLines) {
          const trimmed = line.trim();
          if (trimmed) {
            doc.text(trimmed, leftPadX, leftY, { width: leftContentWidth, lineGap: 1.5 });
            const lineH = doc.heightOfString(trimmed, { width: leftContentWidth, lineGap: 1.5 });
            leftY += Math.max(13, Math.ceil(lineH) + 2);
          }
        }
      }

      leftY += 10;

      // Terms & Conditions
      doc.fontSize(9.5).font(fontBold).fillColor(black).text('Terms & Conditions', leftPadX, leftY);
      leftY += 14;
      doc.fontSize(8.5).font(fontReg).fillColor(gray);
      doc.text(
        '1. Rent shall be paid through A/C payee cheque/ Bank Transfer in the name of account details shown as above.\n2. Subject to Kannur jurisdiction.',
        leftPadX,
        leftY,
        { width: leftContentWidth, lineGap: 2.5 }
      );

      const pdfHeight = 841.89;
      const widgetRect = [
        Math.round(rightBoxX),
        Math.round(pdfHeight - (sigBoxY + sigBoxHeight)),
        Math.round(rightBoxX + rightBoxWidth),
        Math.round(pdfHeight - sigBoxY),
      ];

      doc.end();

      writeStream.on('finish', () => {
        resolve({
          filePath: String(filePath),
          widgetRect,
          toString() {
            return String(filePath);
          },
        });
      });

      writeStream.on('error', (err) => {
        reject(err);
      });
    } catch (err) {
      reject(err);
    }
  });
};
