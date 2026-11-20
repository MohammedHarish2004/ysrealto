import { all, get, run } from '../database/db.js';

// GET /api/logs/activity - List master activity logs
export const getActivityLogs = async (req, res) => {
  try {
    const { module, page, limit } = req.query;
    let countSql = 'SELECT COUNT(*) as total FROM activity_logs WHERE 1=1';
    let sql = 'SELECT * FROM activity_logs WHERE 1=1';
    const params = [];

    if (module && module !== 'all') {
      countSql += ' AND module = ?';
      sql += ' AND module = ?';
      params.push(module);
    }

    const countRow = await get(countSql, params);
    const total = countRow?.total || 0;

    const isAll = String(limit).toLowerCase() === 'all';
    const limitNum = isAll ? (total || 100) : Math.max(1, parseInt(limit, 10) || 25);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const totalPages = isAll || total === 0 ? 1 : Math.ceil(total / limitNum);
    const offset = (pageNum - 1) * limitNum;

    sql += ' ORDER BY created_at DESC, id DESC';
    if (!isAll) {
      sql += ' LIMIT ? OFFSET ?';
      params.push(limitNum, offset);
    }

    const logs = await all(sql, params);

    res.json({
      success: true,
      data: logs,
      pagination: {
        total,
        page: isAll ? 1 : pageNum,
        limit: limitNum,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Error fetching activity logs:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve activity logs', error: error.message });
  }
};

// GET /api/logs/customer/:id - List customer activity logs
export const getCustomerLogs = async (req, res) => {
  try {
    const { id } = req.params;
    const logs = await all(
      'SELECT * FROM customer_activity_logs WHERE customer_id = ? ORDER BY created_at DESC, id DESC',
      [id]
    );

    res.json({
      success: true,
      data: logs,
    });
  } catch (error) {
    console.error('Error fetching customer logs:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve customer logs', error: error.message });
  }
};

// DELETE /api/logs/customer-log/:logId - Delete single customer activity log
export const deleteCustomerLog = async (req, res) => {
  try {
    const { logId } = req.params;
    const existing = await get('SELECT id FROM customer_activity_logs WHERE id = ?', [logId]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Log record not found' });
    }

    await run('DELETE FROM customer_activity_logs WHERE id = ?', [logId]);

    res.json({
      success: true,
      message: 'Log entry deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting customer log:', error);
    res.status(500).json({ success: false, message: 'Failed to delete log entry', error: error.message });
  }
};

// DELETE /api/logs/customer/:customerId/all - Clear all logs for a customer
export const clearCustomerLogs = async (req, res) => {
  try {
    const { customerId } = req.params;
    await run('DELETE FROM customer_activity_logs WHERE customer_id = ?', [customerId]);

    res.json({
      success: true,
      message: 'All customer activity logs cleared successfully',
    });
  } catch (error) {
    console.error('Error clearing customer logs:', error);
    res.status(500).json({ success: false, message: 'Failed to clear customer logs', error: error.message });
  }
};

// DELETE /api/logs/activity/all - Clear all master activity logs
export const clearActivityLogs = async (req, res) => {
  try {
    const { module } = req.query;
    if (module && module !== 'all') {
      await run('DELETE FROM activity_logs WHERE module = ?', [module]);
    } else {
      await run('DELETE FROM activity_logs');
    }

    res.json({
      success: true,
      message: 'Master activity logs cleared successfully',
    });
  } catch (error) {
    console.error('Error clearing activity logs:', error);
    res.status(500).json({ success: false, message: 'Failed to clear activity logs', error: error.message });
  }
};

// DELETE /api/logs/activity/:id - Delete single master activity log
export const deleteActivityLog = async (req, res) => {
  try {
    const { id } = req.params;
    await run('DELETE FROM activity_logs WHERE id = ?', [id]);
    res.json({ success: true, message: 'Activity log deleted successfully' });
  } catch (error) {
    console.error('Error deleting activity log:', error);
    res.status(500).json({ success: false, message: 'Failed to delete activity log', error: error.message });
  }
};
