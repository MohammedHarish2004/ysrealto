import { get, all, run } from '../database/db.js';
import { logActivity } from '../utils/logger.js';

// GET /api/owners - List all owners with optional search and active filter
export const getOwners = async (req, res) => {
  try {
    const { search = '', status, page, limit } = req.query;
    let sql = 'SELECT * FROM owners WHERE 1=1';
    const params = [];

    if (search.trim()) {
      sql += ' AND (name LIKE ? OR pan LIKE ? OR email LIKE ? OR mobile LIKE ? OR invoice_suffix LIKE ?)';
      const s = `%${search.trim()}%`;
      params.push(s, s, s, s, s);
    }

    if (status === 'active') {
      sql += ' AND is_active = 1';
    } else if (status === 'inactive') {
      sql += ' AND is_active = 0';
    }

    sql += ' ORDER BY name ASC';

    const owners = await all(sql, params);

    // Also get invoice count per owner to inform frontend if deletion is permitted
    const ownerList = await Promise.all(
      owners.map(async (owner) => {
        const invCheck = await get('SELECT COUNT(*) as count FROM invoices WHERE owner_id = ?', [owner.id]);
        return {
          ...owner,
          invoice_count: invCheck?.count || 0,
          can_delete: (invCheck?.count || 0) === 0,
        };
      })
    );

    const total = ownerList.length;
    const isAll = String(limit).toLowerCase() === 'all' || (!page && !limit);
    const limitNum = isAll ? total : Math.max(1, parseInt(limit, 10) || 25);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const totalPages = isAll || total === 0 ? 1 : Math.ceil(total / limitNum);

    const startIndex = (pageNum - 1) * limitNum;
    const pagedOwners = isAll ? ownerList : ownerList.slice(startIndex, startIndex + limitNum);

    res.json({
      success: true,
      data: pagedOwners,
      pagination: {
        total,
        page: isAll ? 1 : pageNum,
        limit: limitNum,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Error fetching owners:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve owners', error: error.message });
  }
};

// GET /api/owners/:id - Get owner by ID
export const getOwnerById = async (req, res) => {
  try {
    const { id } = req.params;
    const owner = await get('SELECT * FROM owners WHERE id = ?', [id]);
    if (!owner) {
      return res.status(404).json({ success: false, message: 'Owner not found' });
    }

    const invCheck = await get('SELECT COUNT(*) as count FROM invoices WHERE owner_id = ?', [id]);
    owner.invoice_count = invCheck?.count || 0;
    owner.can_delete = (invCheck?.count || 0) === 0;

    res.json({
      success: true,
      data: owner,
    });
  } catch (error) {
    console.error('Error fetching owner:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve owner', error: error.message });
  }
};

// POST /api/owners - Create a new owner
export const createOwner = async (req, res) => {
  try {
    const { name, pan, mobile, email, address, bank_details, invoice_suffix, is_active = 1 } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Owner name is required' });
    }
    if (!invoice_suffix?.trim()) {
      return res.status(400).json({ success: false, message: 'Invoice suffix is required' });
    }

    const suffixUpper = invoice_suffix.trim().toUpperCase();

    // Check unique suffix
    const existing = await get('SELECT id FROM owners WHERE UPPER(invoice_suffix) = ?', [suffixUpper]);
    if (existing) {
      return res.status(400).json({ success: false, message: `Invoice suffix '${suffixUpper}' is already in use by another owner` });
    }

    const result = await run(
      `INSERT INTO owners (name, pan, mobile, email, address, bank_details, invoice_suffix, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name.trim(),
        pan?.trim() || null,
        mobile?.trim() || null,
        email?.trim() || null,
        address?.trim() || null,
        bank_details?.trim() || null,
        suffixUpper,
        is_active ? 1 : 0,
      ]
    );

    await logActivity('Owners', 'CREATE', result.lastID, {
      name: name.trim(),
      invoice_suffix: suffixUpper,
      pan: pan?.trim(),
    });

    const newOwner = await get('SELECT * FROM owners WHERE id = ?', [result.lastID]);

    res.status(201).json({
      success: true,
      message: 'Owner created successfully',
      data: newOwner,
    });
  } catch (error) {
    console.error('Error creating owner:', error);
    res.status(500).json({ success: false, message: 'Failed to create owner', error: error.message });
  }
};

// PUT /api/owners/:id - Update owner details
export const updateOwner = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, pan, mobile, email, address, bank_details, invoice_suffix, is_active } = req.body;

    const existing = await get('SELECT * FROM owners WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Owner not found' });
    }

    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Owner name is required' });
    }
    if (!invoice_suffix?.trim()) {
      return res.status(400).json({ success: false, message: 'Invoice suffix is required' });
    }

    const suffixUpper = invoice_suffix.trim().toUpperCase();

    // Check unique suffix conflict
    const conflict = await get('SELECT id FROM owners WHERE UPPER(invoice_suffix) = ? AND id != ?', [suffixUpper, id]);
    if (conflict) {
      return res.status(400).json({ success: false, message: `Invoice suffix '${suffixUpper}' is already in use by another owner` });
    }

    await run(
      `UPDATE owners
       SET name = ?, pan = ?, mobile = ?, email = ?, address = ?, bank_details = ?,
           invoice_suffix = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        name.trim(),
        pan?.trim() || null,
        mobile?.trim() || null,
        email?.trim() || null,
        address?.trim() || null,
        bank_details?.trim() || null,
        suffixUpper,
        is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
        id,
      ]
    );

    await logActivity('Owners', 'UPDATE', id, {
      name: name.trim(),
      invoice_suffix: suffixUpper,
      previous_suffix: existing.invoice_suffix,
    });

    const updated = await get('SELECT * FROM owners WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Owner updated successfully',
      data: updated,
    });
  } catch (error) {
    console.error('Error updating owner:', error);
    res.status(500).json({ success: false, message: 'Failed to update owner', error: error.message });
  }
};

// PATCH /api/owners/:id/status - Toggle activate/deactivate
export const toggleOwnerStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const owner = await get('SELECT * FROM owners WHERE id = ?', [id]);
    if (!owner) {
      return res.status(404).json({ success: false, message: 'Owner not found' });
    }

    const newStatus = owner.is_active === 1 ? 0 : 1;
    await run('UPDATE owners SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [newStatus, id]);

    await logActivity('Owners', newStatus === 1 ? 'ACTIVATE' : 'DEACTIVATE', id, {
      ownerName: owner.name,
      newStatus: newStatus === 1 ? 'Active' : 'Inactive',
    });

    res.json({
      success: true,
      message: `Owner ${owner.name} ${newStatus === 1 ? 'activated' : 'deactivated'} successfully`,
      data: { id: Number(id), is_active: newStatus },
    });
  } catch (error) {
    console.error('Error toggling owner status:', error);
    res.status(500).json({ success: false, message: 'Failed to change owner status', error: error.message });
  }
};

// DELETE /api/owners/:id - Delete owner with strict historical invoice protection
export const deleteOwner = async (req, res) => {
  try {
    const { id } = req.params;
    const owner = await get('SELECT * FROM owners WHERE id = ?', [id]);
    if (!owner) {
      return res.status(404).json({ success: false, message: 'Owner not found' });
    }

    // CRITICAL: Prevent deletion if historical invoices exist
    const invCheck = await get('SELECT COUNT(*) as count FROM invoices WHERE owner_id = ?', [id]);
    if (invCheck && invCheck.count > 0) {
      await logActivity('Owners', 'DELETE_REJECTED', id, {
        reason: 'Historical invoices exist',
        invoiceCount: invCheck.count,
      });

      return res.status(400).json({
        success: false,
        message: `Cannot delete owner "${owner.name}". This owner has ${invCheck.count} historical invoice(s) associated with them. To preserve accounting integrity, please deactivate the owner instead.`,
      });
    }

    await run('DELETE FROM owners WHERE id = ?', [id]);

    await logActivity('Owners', 'DELETE', id, {
      deletedOwnerName: owner.name,
      invoice_suffix: owner.invoice_suffix,
    });

    res.json({
      success: true,
      message: `Owner "${owner.name}" deleted successfully`,
    });
  } catch (error) {
    console.error('Error deleting owner:', error);
    res.status(500).json({ success: false, message: 'Failed to delete owner', error: error.message });
  }
};
