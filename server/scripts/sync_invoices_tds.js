import { all, get, run } from '../database/db.js';
import { generateNextTdsNumber } from '../controllers/receiptController.js';

async function syncTds() {
  try {
    const invoices = await all("SELECT * FROM invoices WHERE status != 'cancelled'");
    console.log('Total active invoices:', invoices.length);

    for (const inv of invoices) {
      const total = inv.total_amount_paise || 0;
      const tds = Math.round(total * 0.312);

      // Update invoice TDS columns if 0
      if (!inv.tds_amount_paise || inv.tds_amount_paise === 0) {
        await run('UPDATE invoices SET tds_amount_paise = ?, tds_outstanding_paise = ? WHERE id = ?', [tds, tds, inv.id]);
        console.log(`Updated TDS on invoice ${inv.invoice_number} to ${tds}`);
      }

      // Check if TDS record exists for this invoice
      const existingTds = await get('SELECT id FROM tds_records WHERE invoice_id = ?', [inv.id]);
      if (!existingTds && tds > 0) {
        const nextNum = await generateNextTdsNumber();
        await run(
          `INSERT INTO tds_records (invoice_id, customer_id, owner_id, tds_number, tds_amount_paise, outstanding_amount_paise, status) 
           VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
          [inv.id, inv.customer_id, inv.owner_id, nextNum, tds, tds]
        );
        console.log(`Created TDS record ${nextNum} for invoice ${inv.invoice_number} (₹${tds / 100})`);
      }
    }

    const tdsRecords = await all('SELECT id, tds_number, invoice_id, tds_amount_paise, status FROM tds_records');
    console.log('Current TDS records count:', tdsRecords.length);
    console.log(tdsRecords);
  } catch (err) {
    console.error('Error syncing TDS:', err);
  }
}

syncTds();
