import { run } from '../database/db.js';

export const logActivity = async (module, action, entityId, details) => {
  try {
    const detailsStr = typeof details === 'object' ? JSON.stringify(details) : String(details || '');
    await run(
      'INSERT INTO activity_logs (module, action, entity_id, details) VALUES (?, ?, ?, ?)',
      [module, action, String(entityId || ''), detailsStr]
    );
  } catch (error) {
    console.error('Failed to write activity log:', error.message);
  }
};

export const logCustomerActivity = async (customerId, action, details) => {
  try {
    const detailsStr = typeof details === 'object' ? JSON.stringify(details) : String(details || '');
    await run(
      'INSERT INTO customer_activity_logs (customer_id, action, details) VALUES (?, ?, ?)',
      [customerId, action, detailsStr]
    );
  } catch (error) {
    console.error('Failed to write customer activity log:', error.message);
  }
};
