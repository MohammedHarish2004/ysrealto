import { get, all, run, transaction } from '../database/db.js';
import { logActivity, logCustomerActivity } from '../utils/logger.js';
import { calculateDistribution } from '../utils/distribution.js';
import { formatINR } from '../utils/currency.js';

// Helper to fetch customer line items with catalog details
const fetchCustomerLineItems = async (customerId) => {
  return await all(
    `SELECT cli.id, cli.customer_id, cli.line_item_id, cli.amount_paise,
            li.name as item_name, li.description as default_description
     FROM customer_line_items cli
     JOIN line_items li ON cli.line_item_id = li.id
     WHERE cli.customer_id = ?
     ORDER BY cli.id ASC`,
    [customerId]
  );
};

// GET /api/customers - List all customers with monthly total amount & line items
export const getCustomers = async (req, res) => {
  try {
    const { search = '', status, page, limit } = req.query;
    let sql = 'SELECT * FROM customers WHERE 1=1';
    const params = [];

    if (search.trim()) {
      sql += ' AND (company_name LIKE ? OR trade_name LIKE ? OR email LIKE ? OR mobile LIKE ?)';
      const s = `%${search.trim()}%`;
      params.push(s, s, s, s);
    }

    if (status === 'active') {
      sql += ' AND is_active = 1';
    } else if (status === 'inactive') {
      sql += ' AND is_active = 0';
    }

    sql += ' ORDER BY company_name ASC';
    const customers = await all(sql, params);

    // Fetch line items, base invoice number, and invoice count for each customer
    const detailedCustomers = await Promise.all(
      customers.map(async (cust) => {
        const lineItems = await fetchCustomerLineItems(cust.id);
        const monthlyTotalPaise = lineItems.reduce((sum, item) => sum + (Number(item.amount_paise) || 0), 0);
        
        const baseNumRow = await get('SELECT base_number FROM customer_invoice_numbers WHERE customer_id = ?', [cust.id]);
        const invCheck = await get('SELECT COUNT(*) as count FROM invoices WHERE customer_id = ?', [cust.id]);

        return {
          ...cust,
          base_invoice_number: baseNumRow?.base_number || null,
          line_items: lineItems,
          monthly_total_paise: monthlyTotalPaise,
          invoice_count: invCheck?.count || 0,
          can_delete: (invCheck?.count || 0) === 0,
        };
      })
    );

    const total = detailedCustomers.length;
    const isAll = String(limit).toLowerCase() === 'all' || (!page && !limit);
    const limitNum = isAll ? total : Math.max(1, parseInt(limit, 10) || 25);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const totalPages = isAll || total === 0 ? 1 : Math.ceil(total / limitNum);

    const startIndex = (pageNum - 1) * limitNum;
    const pagedCustomers = isAll ? detailedCustomers : detailedCustomers.slice(startIndex, startIndex + limitNum);

    res.json({
      success: true,
      data: pagedCustomers,
      pagination: {
        total,
        page: isAll ? 1 : pageNum,
        limit: limitNum,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Error fetching customers:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve customers', error: error.message });
  }
};

// GET /api/customers/:id - Get single customer with items and live distribution
export const getCustomerById = async (req, res) => {
  try {
    const { id } = req.params;
    const customer = await get('SELECT * FROM customers WHERE id = ?', [id]);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    const lineItems = await fetchCustomerLineItems(id);
    const monthlyTotalPaise = lineItems.reduce((sum, item) => sum + (Number(item.amount_paise) || 0), 0);
    const baseNumRow = await get('SELECT base_number FROM customer_invoice_numbers WHERE customer_id = ?', [id]);
    const invCheck = await get('SELECT COUNT(*) as count FROM invoices WHERE customer_id = ?', [id]);

    // Fetch active owners for distribution calculation
    const activeOwners = await all('SELECT id, name, invoice_suffix FROM owners WHERE is_active = 1 ORDER BY invoice_suffix ASC');
    const distribution = calculateDistribution(lineItems, activeOwners);

    // Fetch activity logs for this customer
    const activityLogs = await all(
      'SELECT * FROM customer_activity_logs WHERE customer_id = ? ORDER BY created_at DESC, id DESC LIMIT 50',
      [id]
    );

    res.json({
      success: true,
      data: {
        ...customer,
        base_invoice_number: baseNumRow?.base_number || null,
        line_items: lineItems,
        monthly_total_paise: monthlyTotalPaise,
        invoice_count: invCheck?.count || 0,
        can_delete: (invCheck?.count || 0) === 0,
        distribution,
        activity_logs: activityLogs,
      },
    });
  } catch (error) {
    console.error('Error fetching customer by id:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve customer', error: error.message });
  }
};

// POST /api/customers - Create customer with line items and auto-assign base invoice number
export const createCustomer = async (req, res) => {
  try {
    const { company_name, trade_name, address, email, mobile, is_active = 1, line_items = [] } = req.body;

    if (!company_name?.trim()) {
      return res.status(400).json({ success: false, message: 'Company name is required' });
    }
    if (!address?.trim()) {
      return res.status(400).json({ success: false, message: 'Address is required' });
    }

    // Execute in a database transaction
    const result = await transaction(async ({ get, run }) => {
      // 1. Insert customer
      const custInsert = await run(
        `INSERT INTO customers (company_name, trade_name, address, email, mobile, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          company_name.trim(),
          trade_name?.trim() || null,
          address.trim(),
          email.trim(),
          mobile.trim(),
          is_active ? 1 : 0,
        ]
      );
      const customerId = custInsert.lastID;

      // 2. Assign permanent customer invoice base number
      // Check sequence or assign next
      const seqRow = await get('SELECT current_value FROM invoice_sequences WHERE sequence_key = "invoice_number"');
      const nextBaseNum = (seqRow?.current_value || 300) + 1;
      await run('UPDATE invoice_sequences SET current_value = ?, updated_at = CURRENT_TIMESTAMP WHERE sequence_key = "invoice_number"', [nextBaseNum]);
      await run('INSERT INTO customer_invoice_numbers (customer_id, base_number) VALUES (?, ?)', [customerId, nextBaseNum]);

      // 3. Insert customer line items
      let totalPaise = 0;
      if (Array.isArray(line_items) && line_items.length > 0) {
        for (const item of line_items) {
          if (!item.line_item_id) continue;
          const amountPaise = Number(item.amount_paise) || 0;
          totalPaise += amountPaise;
          await run(
            'INSERT INTO customer_line_items (customer_id, line_item_id, amount_paise) VALUES (?, ?, ?)',
            [customerId, item.line_item_id, amountPaise]
          );
        }
      }

      return { customerId, nextBaseNum, totalPaise };
    });

    const { customerId, nextBaseNum, totalPaise } = result;

    // Fetch line item catalog to display item names in log
    const catalog = await all('SELECT id, name FROM line_items');
    const catalogMap = new Map(catalog.map((c) => [c.id, c.name]));
    const itemDetails = (line_items || []).map((it) => {
      const name = catalogMap.get(Number(it.line_item_id)) || 'Line Item';
      return `${name}: ${formatINR(it.amount_paise)}`;
    });

    const createMsg = itemDetails.length > 0
      ? `Customer registered • ${itemDetails.join(' • ')}`
      : 'Customer profile registered';

    // Log activities
    await logActivity('Customers', 'CREATE', customerId, {
      company_name: company_name.trim(),
      message: createMsg,
    });

    await logCustomerActivity(customerId, 'CREATED', {
      message: createMsg,
    });

    const createdCustomer = await get('SELECT * FROM customers WHERE id = ?', [customerId]);
    const items = await fetchCustomerLineItems(customerId);

    res.status(201).json({
      success: true,
      message: 'Customer registered successfully',
      data: {
        ...createdCustomer,
        base_invoice_number: nextBaseNum,
        line_items: items,
        monthly_total_paise: totalPaise,
      },
    });
  } catch (error) {
    console.error('Error creating customer:', error);
    res.status(500).json({ success: false, message: 'Failed to create customer', error: error.message });
  }
};

// PUT /api/customers/:id - Update customer details and line items
export const updateCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const { company_name, trade_name, address, email, mobile, is_active, line_items } = req.body;

    const existing = await get('SELECT * FROM customers WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    if (!company_name?.trim()) {
      return res.status(400).json({ success: false, message: 'Company name is required' });
    }
    if (!address?.trim()) {
      return res.status(400).json({ success: false, message: 'Address is required' });
    }

    // Fetch previous line items to detect financial and line item changes
    const prevItems = await fetchCustomerLineItems(id);
    const prevTotalPaise = prevItems.reduce((sum, item) => sum + (Number(item.amount_paise) || 0), 0);

    // Update in database transaction
    const totalPaise = await transaction(async ({ run }) => {
      // 1. Update customer profile
      await run(
        `UPDATE customers
         SET company_name = ?, trade_name = ?, address = ?, email = ?, mobile = ?,
             is_active = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          company_name.trim(),
          trade_name?.trim() || null,
          address.trim(),
          email.trim(),
          mobile.trim(),
          is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
          id,
        ]
      );

      // 2. Replace line items if provided
      let sumPaise = 0;
      if (Array.isArray(line_items)) {
        await run('DELETE FROM customer_line_items WHERE customer_id = ?', [id]);
        for (const item of line_items) {
          if (!item.line_item_id) continue;
          const amt = Number(item.amount_paise) || 0;
          sumPaise += amt;
          await run(
            'INSERT INTO customer_line_items (customer_id, line_item_id, amount_paise) VALUES (?, ?, ?)',
            [id, item.line_item_id, amt]
          );
        }
      }
      return sumPaise;
    });

    // Fetch line item catalog for names
    const catalog = await all('SELECT id, name FROM line_items');
    const catalogMap = new Map(catalog.map((c) => [c.id, c.name]));

    // Map previous items by line_item_id
    const prevMap = new Map();
    for (const item of prevItems) {
      prevMap.set(Number(item.line_item_id), {
        name: item.item_name || catalogMap.get(Number(item.line_item_id)) || 'Line Item',
        amount_paise: Number(item.amount_paise) || 0,
      });
    }

    // Detect exact per-line-item amount changes
    const itemChanges = [];
    if (Array.isArray(line_items)) {
      for (const item of line_items) {
        if (!item.line_item_id) continue;
        const lineId = Number(item.line_item_id);
        const newAmt = Number(item.amount_paise) || 0;
        const name = catalogMap.get(lineId) || 'Line Item';

        if (prevMap.has(lineId)) {
          const prevAmt = prevMap.get(lineId).amount_paise;
          if (prevAmt !== newAmt) {
            const diff = newAmt - prevAmt;
            const sign = diff > 0 ? '+' : '';
            itemChanges.push(`${name}: ${formatINR(prevAmt)} ➔ ${formatINR(newAmt)} (${sign}${formatINR(diff)})`);
          } else {
            itemChanges.push(`${name}: ${formatINR(newAmt)}`);
          }
          prevMap.delete(lineId);
        } else {
          itemChanges.push(`Added ${name}: ${formatINR(newAmt)}`);
        }
      }

      // Any remaining in prevMap were removed
      for (const [, remData] of prevMap.entries()) {
        itemChanges.push(`Removed ${remData.name} (${formatINR(remData.amount_paise)})`);
      }
    }

    // Profile field changes (only if actually changed)
    const fieldChanges = [];
    if (existing.company_name !== company_name.trim()) {
      fieldChanges.push(`Company: "${existing.company_name}" ➔ "${company_name.trim()}"`);
    }
    if (existing.email !== email.trim()) {
      fieldChanges.push(`Email: ${email.trim()}`);
    }
    if (existing.mobile !== mobile.trim()) {
      fieldChanges.push(`Mobile: ${mobile.trim()}`);
    }
    if (existing.address !== address.trim()) {
      fieldChanges.push(`Address updated`);
    }

    const allChanges = [...itemChanges, ...fieldChanges];
    const logMessage = allChanges.length > 0 
      ? allChanges.join(' • ') 
      : 'Customer details updated';

    await logActivity('Customers', 'UPDATE', id, {
      company_name: company_name.trim(),
      message: logMessage,
    });

    await logCustomerActivity(id, 'UPDATED', {
      message: logMessage,
    });

    const updatedCustomer = await get('SELECT * FROM customers WHERE id = ?', [id]);
    const items = await fetchCustomerLineItems(id);
    const baseNumRow = await get('SELECT base_number FROM customer_invoice_numbers WHERE customer_id = ?', [id]);

    res.json({
      success: true,
      message: 'Customer updated successfully',
      data: {
        ...updatedCustomer,
        base_invoice_number: baseNumRow?.base_number || null,
        line_items: items,
        monthly_total_paise: totalPaise,
      },
    });
  } catch (error) {
    console.error('Error updating customer:', error);
    res.status(500).json({ success: false, message: 'Failed to update customer', error: error.message });
  }
};

// PATCH /api/customers/:id/status - Toggle activate/deactivate
export const toggleCustomerStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const customer = await get('SELECT * FROM customers WHERE id = ?', [id]);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    const newStatus = customer.is_active === 1 ? 0 : 1;
    await run('UPDATE customers SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [newStatus, id]);

    await logActivity('Customers', newStatus === 1 ? 'ACTIVATE' : 'DEACTIVATE', id, {
      company_name: customer.company_name,
    });

    await logCustomerActivity(id, newStatus === 1 ? 'ACTIVATED' : 'DEACTIVATED', {
      message: `Customer account was marked as ${newStatus === 1 ? 'Active' : 'Inactive'}`,
    });

    res.json({
      success: true,
      message: `Customer ${customer.company_name} marked as ${newStatus === 1 ? 'active' : 'inactive'}`,
      data: { id: Number(id), is_active: newStatus },
    });
  } catch (error) {
    console.error('Error toggling customer status:', error);
    res.status(500).json({ success: false, message: 'Failed to change customer status', error: error.message });
  }
};

// DELETE /api/customers/:id - Delete customer with historical invoice check
export const deleteCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const customer = await get('SELECT * FROM customers WHERE id = ?', [id]);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    // Check if invoices exist
    const invCheck = await get('SELECT COUNT(*) as count FROM invoices WHERE customer_id = ?', [id]);
    if (invCheck && invCheck.count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete customer "${customer.company_name}". They have ${invCheck.count} historical invoice(s) on record. Please deactivate the customer to preserve ledger integrity.`,
      });
    }

    await transaction(async ({ run }) => {
      await run('DELETE FROM customer_line_items WHERE customer_id = ?', [id]);
      await run('DELETE FROM customer_invoice_numbers WHERE customer_id = ?', [id]);
      await run('DELETE FROM customer_activity_logs WHERE customer_id = ?', [id]);
      await run('DELETE FROM customers WHERE id = ?', [id]);
    });

    await logActivity('Customers', 'DELETE', id, { deletedCompany: customer.company_name });

    res.json({
      success: true,
      message: `Customer "${customer.company_name}" and associated configuration deleted successfully`,
    });
  } catch (error) {
    console.error('Error deleting customer:', error);
    res.status(500).json({ success: false, message: 'Failed to delete customer', error: error.message });
  }
};

// POST /api/customers/distribution-preview - Calculate live distribution from candidate line items
export const previewDistribution = async (req, res) => {
  try {
    const { line_items = [] } = req.body;

    // Fetch catalog names for line items if needed
    const enrichedItems = await Promise.all(
      line_items.map(async (item) => {
        let name = item.item_name;
        if (!name && item.line_item_id) {
          const li = await get('SELECT name FROM line_items WHERE id = ?', [item.line_item_id]);
          name = li?.name || 'Line Item';
        }
        return {
          line_item_id: item.line_item_id,
          item_name: name || 'Line Item',
          amount_paise: Number(item.amount_paise) || 0,
        };
      })
    );

    const activeOwners = await all('SELECT id, name, invoice_suffix FROM owners WHERE is_active = 1 ORDER BY invoice_suffix ASC');
    const distribution = calculateDistribution(enrichedItems, activeOwners);

    res.json({
      success: true,
      data: distribution,
    });
  } catch (error) {
    console.error('Error calculating distribution preview:', error);
    res.status(500).json({ success: false, message: 'Failed to calculate distribution preview', error: error.message });
  }
};
