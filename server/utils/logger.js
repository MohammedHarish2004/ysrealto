import { run } from '../database/db.js';

export const logActivity = async (moduleOrObj, action, entityId, details) => {
  try {
    let mod = moduleOrObj;
    let act = action;
    let entId = entityId;
    let det = details;

    if (typeof moduleOrObj === 'object' && moduleOrObj !== null) {
      mod = moduleOrObj.module;
      act = moduleOrObj.action;
      entId = moduleOrObj.entityId;
      det = moduleOrObj.details;
    }

    const detailsStr = typeof det === 'object' ? JSON.stringify(det) : String(det || '');
    await run(
      'INSERT INTO activity_logs (module, action, entity_id, details) VALUES (?, ?, ?, ?)',
      [mod, act, String(entId || ''), detailsStr]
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
