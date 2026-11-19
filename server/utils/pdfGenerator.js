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

      const dirPath = path.resolve(config.storageDir, 'invoices', year, month);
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
      doc.fontSize(8.5).font(fontBold).fillColor(black);
      doc.text(owner_snapshot.name || '', ownerX, currentY);

      doc.fontSize(7.5).font(fontReg).fillColor(gray);
      let ownerLineY = currentY + 12;
      if (owner_snapshot.pan) {
        doc.text(`PAN NUMBER: ${owner_snapshot.pan}`, ownerX, ownerLineY);
        ownerLineY += 10;
      }
      if (owner_snapshot.address) {
        const addressLines = owner_snapshot.address.split('\n');
        for (const line of addressLines) {
          doc.text(line.trim(), ownerX, ownerLineY, { width: 230 });
          ownerLineY += 10;
        }
      }
      if (owner_snapshot.mobile) {
        doc.text(owner_snapshot.mobile, ownerX, ownerLineY);
        ownerLineY += 10;
      }
      if (owner_snapshot.email) {
        doc.text(owner_snapshot.email, ownerX, ownerLineY);
        ownerLineY += 10;
      }

      // "INVOICE" Title on far right
      doc.fontSize(22).font(fontBold).fillColor(black);
      doc.text('INVOICE', pageLeft + 350, currentY + 65, { width: 160, align: 'right' });

      // 3. Invoice Metadata Box
      const metaY = Math.max(ownerLineY + 10, currentY + 100);
      const metaHeight = 52;
      doc.rect(pageLeft, metaY, pageWidth, metaHeight).lineWidth(0.6).strokeColor(borderColor).stroke();

      // Vertical line splitting left and right
      const splitX = pageLeft + 261;
      doc.moveTo(splitX, metaY).lineTo(splitX, metaY + metaHeight).strokeColor(borderColor).stroke();

      // Left column: Invoice#, Date, Due Date
      doc.fontSize(8).font(fontReg).fillColor(gray);
      doc.text('Invoice#', pageLeft + 10, metaY + 8);
      doc.font(fontBold).fillColor(black).text(`: ${invoice_number}`, pageLeft + 80, metaY + 8);

      doc.font(fontReg).fillColor(gray).text('Invoice Date', pageLeft + 10, metaY + 22);
      doc.font(fontBold).fillColor(black).text(`: ${formatDate(invoice_date)}`, pageLeft + 80, metaY + 22);

      doc.font(fontReg).fillColor(gray).text('Due Date', pageLeft + 10, metaY + 36);
      doc.font(fontBold).fillColor(black).text(`: ${formatDate(due_date)}`, pageLeft + 80, metaY + 36);

      // Right column: Period From, Period To
      doc.font(fontReg).fillColor(gray).text('Period From', splitX + 10, metaY + 8);
      doc.font(fontBold).fillColor(black).text(`: ${formatDate(period_from)}`, splitX + 85, metaY + 8);

      doc.font(fontReg).fillColor(gray).text('Period To', splitX + 10, metaY + 22);
      doc.font(fontBold).fillColor(black).text(`: ${formatDate(period_to)}`, splitX + 85, metaY + 22);

      // 4. Bill To Section
      const billToY = metaY + metaHeight;
      const billToHeight = 68;

      // Bill To Header Strip
      doc.rect(pageLeft, billToY, pageWidth, 16).fillColor(tableHeaderBg).fill();
      doc.rect(pageLeft, billToY, pageWidth, 16).strokeColor(borderColor).stroke();
      doc.fontSize(7.5).font(fontBold).fillColor(black).text('Bill To', pageLeft + 10, billToY + 4);

      // Bill To Content Box
      doc.rect(pageLeft, billToY + 16, pageWidth, billToHeight - 16).strokeColor(borderColor).stroke();
      doc.fontSize(8.5).font(fontBold).fillColor(black).text(customer_snapshot.company_name || '', pageLeft + 10, billToY + 22);
      doc.fontSize(8).font(fontReg).fillColor(gray);
      if (customer_snapshot.address) {
        doc.text(customer_snapshot.address, pageLeft + 10, billToY + 34, { width: 450, lineGap: 1.5 });
      }

      // 5. Line Items Table
      const tableY = billToY + billToHeight;
      const colHash = 30;
      const colRate = 80;
      const colAmount = 85;
      const colDesc = pageWidth - colHash - colRate - colAmount; // 523 - 30 - 80 - 85 = 328

      // Table Header Row
      const headerHeight = 18;
      doc.rect(pageLeft, tableY, pageWidth, headerHeight).fillColor(tableHeaderBg).fill();
      doc.rect(pageLeft, tableY, pageWidth, headerHeight).strokeColor(borderColor).stroke();

      doc.fontSize(8).font(fontBold).fillColor(black);
      doc.text('#', pageLeft + 6, tableY + 5, { width: colHash - 6, align: 'center' });
      doc.text('Item & Description', pageLeft + colHash + 8, tableY + 5, { width: colDesc });
      doc.text('Rate', pageLeft + colHash + colDesc, tableY + 5, { width: colRate - 8, align: 'right' });
      doc.text('Amount', pageLeft + colHash + colDesc + colRate, tableY + 5, { width: colAmount - 10, align: 'right' });

      // Vertical lines in table header
      doc.moveTo(pageLeft + colHash, tableY).lineTo(pageLeft + colHash, tableY + headerHeight).strokeColor(borderColor).stroke();
      doc.moveTo(pageLeft + colHash + colDesc, tableY).lineTo(pageLeft + colHash + colDesc, tableY + headerHeight).strokeColor(borderColor).stroke();
      doc.moveTo(pageLeft + colHash + colDesc + colRate, tableY).lineTo(pageLeft + colHash + colDesc + colRate, tableY + headerHeight).strokeColor(borderColor).stroke();

      // Table Data Rows
      let rowY = tableY + headerHeight;

      items.forEach((item, index) => {
        const itemRupees = paiseToRupees(item.allocated_amount_paise || 0);
        const formattedAmount = itemRupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        const rowHeight = 32;

        // Row border
        doc.rect(pageLeft, rowY, pageWidth, rowHeight).strokeColor(borderColor).stroke();

        // Vertical column lines
        doc.moveTo(pageLeft + colHash, rowY).lineTo(pageLeft + colHash, rowY + rowHeight).strokeColor(borderColor).stroke();
        doc.moveTo(pageLeft + colHash + colDesc, rowY).lineTo(pageLeft + colHash + colDesc, rowY + rowHeight).strokeColor(borderColor).stroke();
        doc.moveTo(pageLeft + colHash + colDesc + colRate, rowY).lineTo(pageLeft + colHash + colDesc + colRate, rowY + rowHeight).strokeColor(borderColor).stroke();

        // Col 1: Index
        doc.fontSize(8).font(fontReg).fillColor(gray).text(String(index + 1), pageLeft + 6, rowY + 8, { width: colHash - 6, align: 'center' });

        // Col 2: Title and below it Description
        const titleX = pageLeft + colHash + 8;
        let displayTitle = item.item_name || 'Line Item';
        const hasMonth = displayTitle.toLowerCase().includes(shortMonthStr.toLowerCase()) || displayTitle.toLowerCase().includes(fullMonthName.toLowerCase());
        if (!hasMonth && billing_month) {
          displayTitle = `${displayTitle} of ${fullMonthName} ${year}`;
        }
        doc.fontSize(8).font(fontBold).fillColor(black).text(displayTitle, titleX, rowY + 6, { width: colDesc - 16 });

        const rawDesc = item.description || item.item_description || '';
        if (rawDesc) {
          const itemDesc = (rawDesc.startsWith('(') && rawDesc.endsWith(')')) ? rawDesc : `(${rawDesc})`;
          doc.fontSize(7.5).font(fontReg).fillColor(gray).text(itemDesc, titleX, rowY + 18, { width: colDesc - 16 });
        }

        // Col 3: Rate
        doc.fontSize(8).font(fontReg).fillColor(black).text(formattedAmount, pageLeft + colHash + colDesc, rowY + 8, { width: colRate - 8, align: 'right' });

        // Col 4: Amount
        doc.fontSize(8).font(fontBold).fillColor(black).text(formattedAmount, pageLeft + colHash + colDesc + colRate, rowY + 8, { width: colAmount - 10, align: 'right' });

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
      const bottomStartY = rowY + 14;
      const rightBoxWidth = 200;
      const rightBoxX = pageLeft + pageWidth - rightBoxWidth;
      const leftBoxWidth = pageWidth - rightBoxWidth;

      let currentRightY = bottomStartY;
      const rowH = 18;

      // Sub Total row
      doc.rect(rightBoxX, currentRightY, rightBoxWidth, rowH).strokeColor(borderColor).stroke();
      doc.fontSize(8).font(fontReg).fillColor(black).text('Sub Total', rightBoxX + 10, currentRightY + 5);
      doc.text(formattedTotal, rightBoxX + 70, currentRightY + 5, { width: rightBoxWidth - 80, align: 'right' });
      currentRightY += rowH;

      // Total row
      doc.rect(rightBoxX, currentRightY, rightBoxWidth, rowH).strokeColor(borderColor).stroke();
      doc.fontSize(8.5).font(fontBold).fillColor(black).text('Total', rightBoxX + 10, currentRightY + 5);
      doc.text(`₹ ${formattedTotal}`, rightBoxX + 70, currentRightY + 5, { width: rightBoxWidth - 80, align: 'right' });
      currentRightY += rowH;

      // Authorized Signature Box (Below Total)
      const sigBoxY = currentRightY + 4;
      const sigBoxHeight = 78;
      doc.rect(rightBoxX, sigBoxY, rightBoxWidth, sigBoxHeight).strokeColor(borderColor).stroke();

      const isSigned = invoiceData.signature_status === 'signed' || dscSettings.is_signed === true;
      const signerName = dscSettings.dsc_signer_name || 'MOHAMMED MAAZIN YASER';

      if (isSigned) {
        const signTextX = rightBoxX + 12;
        doc.fontSize(7).font(fontReg).fillColor(gray).text('Digitally signed by', signTextX, sigBoxY + 12);
        doc.fontSize(8).font(fontBold).fillColor(black).text(signerName, signTextX, sigBoxY + 22, { width: rightBoxWidth - 24 });

        const signedDate = invoiceData.signed_at ? new Date(invoiceData.signed_at) : new Date();
        const dateStr = formatDate(signedDate.toISOString().split('T')[0]);
        const timeStr = signedDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
        doc.fontSize(7).font(fontReg).fillColor(gray).text(`Date: ${dateStr} ${timeStr}`, signTextX, sigBoxY + 34);
      }

      // "Authorized Signature" at bottom right inside the box
      doc.fontSize(8).font(fontReg).fillColor(black);
      doc.text('Authorized Signature', rightBoxX + 10, sigBoxY + sigBoxHeight - 16, { width: rightBoxWidth - 20, align: 'right' });

      // Left Box: Total in Words, Bank Details, Terms & Conditions
      const leftPadX = pageLeft + 12;
      let leftY = bottomStartY + 8;

      doc.fontSize(8).font(fontReg).fillColor(gray).text('Net Payable In Words', leftPadX, leftY);
      leftY += 11;
      doc.fontSize(8).font(fontBold).fillColor(black).text(numberToWordsINR(netPayablePaise), leftPadX, leftY, { width: leftBoxWidth - 24 });
      leftY += 18;

      // Bank Details
      if (owner_snapshot.bank_details) {
        const bankLines = owner_snapshot.bank_details.split('\n');
        doc.fontSize(7.5).font(fontReg).fillColor(black);
        for (const line of bankLines) {
          doc.text(line.trim(), leftPadX, leftY, { width: leftBoxWidth - 24 });
          leftY += 10;
        }
      }

      leftY += 8;

      // Terms & Conditions
      doc.fontSize(8).font(fontBold).fillColor(black).text('Terms & Conditions', leftPadX, leftY);
      leftY += 11;
      doc.fontSize(7.5).font(fontReg).fillColor(gray);
      doc.text(
        '1. Rent shall be paid through A/C payee cheque/ Bank Transfer in the name of account details shown as above.\n2. Subject to Kannur jurisdiction.',
        leftPadX,
        leftY,
        { width: leftBoxWidth - 24, lineGap: 2 }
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
