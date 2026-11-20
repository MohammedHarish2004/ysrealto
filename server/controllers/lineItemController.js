import { get, all, run } from '../database/db.js';
import { logActivity } from '../utils/logger.js';

// GET /api/line-items - List line items with optional search
export const getLineItems = async (req, res) => {
  try {
    const { search = '', page, limit } = req.query;
    let sql = 'SELECT * FROM line_items WHERE 1=1';
    const params = [];

    if (search.trim()) {
      sql += ' AND (name LIKE ? OR description LIKE ?)';
      const s = `%${search.trim()}%`;
      params.push(s, s);
    }

    sql += ' ORDER BY name ASC';
    const items = await all(sql, params);

    // Check usage to inform frontend
    const itemsWithUsage = await Promise.all(
      items.map(async (item) => {
        const custCount = await get('SELECT COUNT(*) as count FROM customer_line_items WHERE line_item_id = ?', [item.id]);
        const invCount = await get('SELECT COUNT(*) as count FROM invoice_items WHERE line_item_id = ?', [item.id]);
        const inUse = (custCount?.count || 0) > 0 || (invCount?.count || 0) > 0;
        return {
          ...item,
          customer_usage_count: custCount?.count || 0,
          invoice_usage_count: invCount?.count || 0,
          can_delete: !inUse,
        };
      })
    );

    const total = itemsWithUsage.length;
    const isAll = String(limit).toLowerCase() === 'all' || (!page && !limit);
    const limitNum = isAll ? total : Math.max(1, parseInt(limit, 10) || 25);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const totalPages = isAll || total === 0 ? 1 : Math.ceil(total / limitNum);

    const startIndex = (pageNum - 1) * limitNum;
    const pagedItems = isAll ? itemsWithUsage : itemsWithUsage.slice(startIndex, startIndex + limitNum);

    res.json({
      success: true,
      data: pagedItems,
      pagination: {
        total,
        page: isAll ? 1 : pageNum,
        limit: limitNum,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Error fetching line items:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve line items', error: error.message });
  }
};

// GET /api/line-items/:id
export const getLineItemById = async (req, res) => {
  try {
    const { id } = req.params;
    const item = await get('SELECT * FROM line_items WHERE id = ?', [id]);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Line item not found' });
    }

    const custCount = await get('SELECT COUNT(*) as count FROM customer_line_items WHERE line_item_id = ?', [id]);
    const invCount = await get('SELECT COUNT(*) as count FROM invoice_items WHERE line_item_id = ?', [id]);
    item.can_delete = (custCount?.count || 0) === 0 && (invCount?.count || 0) === 0;

    res.json({ success: true, data: item });
  } catch (error) {
    console.error('Error fetching line item:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve line item', error: error.message });
  }
};

// POST /api/line-items - Create line item
export const createLineItem = async (req, res) => {
  try {
    const { name, description, is_active = 1 } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Line item name is required' });
    }

    // Check unique name
    const existing = await get('SELECT id FROM line_items WHERE LOWER(name) = ?', [name.trim().toLowerCase()]);
    if (existing) {
      return res.status(400).json({ success: false, message: `Line item "${name.trim()}" already exists` });
    }

    const result = await run(
      'INSERT INTO line_items (name, description, is_active) VALUES (?, ?, ?)',
      [name.trim(), description?.trim() || null, is_active ? 1 : 0]
    );

    await logActivity('Line Items', 'CREATE', result.lastID, { name: name.trim() });

    const newItem = await get('SELECT * FROM line_items WHERE id = ?', [result.lastID]);

    res.status(201).json({
      success: true,
      message: 'Line item created successfully',
      data: newItem,
    });
  } catch (error) {
    console.error('Error creating line item:', error);
    res.status(500).json({ success: false, message: 'Failed to create line item', error: error.message });
  }
};

// PUT /api/line-items/:id - Update line item
export const updateLineItem = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, is_active } = req.body;

    const existing = await get('SELECT * FROM line_items WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Line item not found' });
    }

    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Line item name is required' });
    }

    const conflict = await get('SELECT id FROM line_items WHERE LOWER(name) = ? AND id != ?', [name.trim().toLowerCase(), id]);
    if (conflict) {
      return res.status(400).json({ success: false, message: `Line item name "${name.trim()}" already in use` });
    }

    await run(
      'UPDATE line_items SET name = ?, description = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [
        name.trim(),
        description?.trim() || null,
        is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
        id,
      ]
    );

    await logActivity('Line Items', 'UPDATE', id, { name: name.trim(), previousName: existing.name });

    const updated = await get('SELECT * FROM line_items WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Line item updated successfully',
      data: updated,
    });
  } catch (error) {
    console.error('Error updating line item:', error);
    res.status(500).json({ success: false, message: 'Failed to update line item', error: error.message });
  }
};

// DELETE /api/line-items/:id
export const deleteLineItem = async (req, res) => {
  try {
    const { id } = req.params;
    const item = await get('SELECT * FROM line_items WHERE id = ?', [id]);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Line item not found' });
    }

    // Check customer recurring usage
    const custCount = await get('SELECT COUNT(*) as count FROM customer_line_items WHERE line_item_id = ?', [id]);
    if (custCount && custCount.count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete line item "${item.name}". It is assigned to ${custCount.count} customer recurring billing profile(s). Remove it from customer line items first.`,
      });
    }

    // Check historical invoice usage
    const invCount = await get('SELECT COUNT(*) as count FROM invoice_items WHERE line_item_id = ?', [id]);
    if (invCount && invCount.count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete line item "${item.name}". It appears on ${invCount.count} historical invoice item(s). To preserve accounting records, please deactivate it instead.`,
      });
    }

    await run('DELETE FROM line_items WHERE id = ?', [id]);

    await logActivity('Line Items', 'DELETE', id, { deletedName: item.name });

    res.json({
      success: true,
      message: `Line item "${item.name}" deleted successfully`,
    });
  } catch (error) {
    console.error('Error deleting line item:', error);
    res.status(500).json({ success: false, message: 'Failed to delete line item', error: error.message });
  }
};
