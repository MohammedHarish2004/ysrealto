import { run, all } from '../database/db.js';

async function updateDb() {
  console.log('Fixing invoice_items descriptions in DB...');
  await run(`
    UPDATE invoice_items 
    SET description = (SELECT description FROM line_items WHERE line_items.id = invoice_items.line_item_id)
    WHERE (description IS NULL OR description = '') AND line_item_id IS NOT NULL
  `);

  await run(`
    UPDATE invoice_items 
    SET description = 'HSN/SAC: 997212' 
    WHERE (description IS NULL OR description = '') AND lower(item_name) LIKE '%rent%'
  `);

  await run(`
    UPDATE invoice_items 
    SET description = 'HSN/SAC: 998729' 
    WHERE (description IS NULL OR description = '') AND (lower(item_name) LIKE '%maintenance%' OR lower(item_name) LIKE '%cam%')
  `);

  console.log('Fixing invoice numbers (removing underscores, e.g. 301_M -> 301M)...');
  await run(`
    UPDATE invoices 
    SET invoice_number = replace(invoice_number, '_', '') 
    WHERE invoice_number LIKE '%_%'
  `);

  const updatedInvoices = await all('SELECT id, invoice_number FROM invoices LIMIT 5');
  console.log('Sample updated invoice numbers:', updatedInvoices);

  const sampleItems = await all('SELECT id, invoice_id, item_name, description FROM invoice_items LIMIT 5');
  console.log('Sample updated items:', sampleItems);
}

updateDb().catch(console.error);
