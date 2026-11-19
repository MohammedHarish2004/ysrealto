/**
 * API Service using native Fetch API
 * Connects to Express backend
 */

const API_BASE = '/api';

async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  };

  try {
    const response = await fetch(url, config);
    const contentType = response.headers.get('content-type');
    
    let data = null;
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    if (!response.ok) {
      const errorMessage = data?.message || data?.error || `Request failed with status ${response.status}`;
      throw new Error(errorMessage);
    }

    return data;
  } catch (error) {
    console.error(`Fetch API Error [${options.method || 'GET'} ${url}]:`, error);
    throw error;
  }
}

export const api = {
  get: (endpoint, options) => request(endpoint, { method: 'GET', ...options }),
  post: (endpoint, body, options) => request(endpoint, { method: 'POST', body: JSON.stringify(body), ...options }),
  put: (endpoint, body, options) => request(endpoint, { method: 'PUT', body: JSON.stringify(body), ...options }),
  patch: (endpoint, body, options) => request(endpoint, { method: 'PATCH', body: JSON.stringify(body), ...options }),
  delete: (endpoint, options) => request(endpoint, { method: 'DELETE', ...options }),
};

export const dashboardService = {
  getStats: () => api.get('/dashboard/stats'),
};

export const healthService = {
  check: () => api.get('/health'),
};

export const ownerService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.get(`/owners${query ? `?${query}` : ''}`);
  },
  getById: (id) => api.get(`/owners/${id}`),
  create: (data) => api.post('/owners', data),
  update: (id, data) => api.put(`/owners/${id}`, data),
  toggleStatus: (id) => api.patch(`/owners/${id}/status`),
  delete: (id) => api.delete(`/owners/${id}`),
};

export const lineItemService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.get(`/line-items${query ? `?${query}` : ''}`);
  },
  getById: (id) => api.get(`/line-items/${id}`),
  create: (data) => api.post('/line-items', data),
  update: (id, data) => api.put(`/line-items/${id}`, data),
  delete: (id) => api.delete(`/line-items/${id}`),
};

export const customerService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.get(`/customers${query ? `?${query}` : ''}`);
  },
  getById: (id) => api.get(`/customers/${id}`),
  create: (data) => api.post('/customers', data),
  update: (id, data) => api.put(`/customers/${id}`, data),
  toggleStatus: (id) => api.patch(`/customers/${id}/status`),
  delete: (id) => api.delete(`/customers/${id}`),
  previewDistribution: (lineItems) => api.post('/customers/distribution-preview', { line_items: lineItems }),
};

export const logsService = {
  getActivityLogs: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.get(`/logs/activity${query ? `?${query}` : ''}`);
  },
  getCustomerLogs: (customerId) => api.get(`/logs/customer/${customerId}`),
  deleteCustomerLog: (logId) => api.delete(`/logs/customer-log/${logId}`),
  clearCustomerLogs: (customerId) => api.delete(`/logs/customer/${customerId}/all`),
  deleteActivityLog: (id) => api.delete(`/logs/activity/${id}`),
  clearActivityLogs: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.delete(`/logs/activity/all${query ? `?${query}` : ''}`);
  },
};

export const invoiceService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.get(`/invoices${query ? `?${query}` : ''}`);
  },
  getById: (id) => api.get(`/invoices/${id}`),
  generateMonthly: (data) => api.post('/invoices/generate-monthly', data),
  createManual: (data) => api.post('/invoices/manual', data),
  batchSign: (data) => api.post('/invoices/batch-sign', data),
  getTokenStatus: () => api.get('/invoices/token-status'),
  getNextNumber: (ownerId) => api.get(`/invoices/next-number?owner_id=${ownerId}`),
  getMonthlyPreview: (billingMonth) => api.get(`/invoices/monthly-preview${billingMonth ? `?billing_month=${billingMonth}` : ''}`),
  regeneratePDF: (id, data = {}) => api.post(`/invoices/${id}/regenerate-pdf`, data),
  delete: (id) => api.delete(`/invoices/${id}`),
  bulkDelete: (ids) => api.post('/invoices/bulk-delete', { invoice_ids: ids }),
  getEmailPreview: (id) => api.get(`/invoices/${id}/email-preview`),
  sendEmail: (id, data) => api.post(`/invoices/${id}/send-email`, data),
  getBulkEmailPreview: (ids) => api.get(`/invoices/bulk-email-preview?invoice_ids=${ids.join(',')}`),
  bulkSendEmail: (data) => api.post('/invoices/bulk-send-email', data),
  getPDFUrl: (id) => `/api/invoices/${id}/pdf`,
};

export const settingsService = {
  get: () => api.get('/settings'),
  update: (data) => api.put('/settings', data),
  testSmtp: (data) => api.post('/settings/test-smtp', data),
};

export const receiptService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.get(`/receipts${query ? `?${query}` : ''}`);
  },
  getById: (id) => api.get(`/receipts/${id}`),
  create: (data) => api.post('/receipts', data),
  update: (id, data) => api.put(`/receipts/${id}`, data),
  linkInvoice: (id, data) => api.put(`/receipts/${id}/link-invoice`, data),
  delete: (id) => api.delete(`/receipts/${id}`),
  sendEmail: (id, data = {}) => api.post(`/receipts/${id}/send-email`, data),
  bulkSendEmail: (data) => api.post('/receipts/bulk-email', data),
  getPDFUrl: (id) => `/api/receipts/${id}/pdf`,
  getCredits: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.get(`/receipts/credits/all${query ? `?${query}` : ''}`);
  },
  getCustomerCredits: (customerId, ownerId = null) => {
    const query = ownerId ? `?owner_id=${ownerId}` : '';
    return api.get(`/receipts/credits/customer/${customerId}${query}`);
  },
};

export const tdsService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.get(`/tds${query ? `?${query}` : ''}`);
  },
  updateStatus: (id, status) => api.put(`/tds/${id}/status`, { status }),
  updateCertificate: (id, data) => api.put(`/tds/${id}/certificate`, data),
};

export const reportService = {
  getFinancial: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return api.get(`/reports/financial${query ? `?${query}` : ''}`);
  },
};
