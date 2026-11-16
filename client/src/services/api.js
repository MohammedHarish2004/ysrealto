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
