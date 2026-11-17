import React, { useState, useEffect, useCallback } from 'react';
import { X, Plus, Trash2, Building2, Calculator, Layers, AlertCircle } from 'lucide-react';
import Button from '../../components/Button';
import { DistributionPreviewBox } from './DistributionPreviewBox';
import { lineItemService, customerService } from '../../services/api';
import { paiseToRupees, rupeesToPaise, formatINR } from '../../utils/formatters';

export const CustomerFormModal = ({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  isLoading = false,
}) => {
  const [formData, setFormData] = useState({
    company_name: '',
    trade_name: '',
    address: '',
    email: '',
    mobile: '',
    is_active: 1,
  });

  const [lineItems, setLineItems] = useState([]);
  const [catalogItems, setCatalogItems] = useState([]);
  const [distribution, setDistribution] = useState(null);
  const [distLoading, setDistLoading] = useState(false);
  const [errors, setErrors] = useState({});

  // Fetch catalog line items on open
  useEffect(() => {
    if (!isOpen) return;
    const fetchCatalog = async () => {
      try {
        const res = await lineItemService.getAll();
        if (res && res.success) {
          setCatalogItems(res.data || []);
        }
      } catch (err) {
        console.error('Error fetching catalog items:', err);
      }
    };
    fetchCatalog();
  }, [isOpen]);

  // Set form data on initialData change
  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      setFormData({
        company_name: initialData.company_name || '',
        trade_name: initialData.trade_name || '',
        address: initialData.address || '',
        email: initialData.email || '',
        mobile: initialData.mobile || '',
        is_active: initialData.is_active ?? 1,
      });

      if (Array.isArray(initialData.line_items) && initialData.line_items.length > 0) {
        setLineItems(
          initialData.line_items.map((it) => ({
            line_item_id: it.line_item_id,
            item_name: it.item_name || '',
            amount_rupees: paiseToRupees(it.amount_paise),
            amount_paise: Number(it.amount_paise) || 0,
          }))
        );
      } else {
        setLineItems([]);
      }
    } else {
      setFormData({
        company_name: '',
        trade_name: '',
        address: '',
        email: '',
        mobile: '',
        is_active: 1,
      });
      // Default to empty or prepopulate first catalog item if available
      setLineItems([]);
    }
    setErrors({});
  }, [initialData, isOpen]);

  // Recalculate live distribution preview whenever line items change
  const updateDistribution = useCallback(async (currentItems) => {
    try {
      setDistLoading(true);
      const itemsPayload = currentItems.map((item) => ({
        line_item_id: item.line_item_id,
        item_name: item.item_name,
        amount_paise: item.amount_paise,
      }));

      const res = await customerService.previewDistribution(itemsPayload);
      if (res && res.success) {
        setDistribution(res.data);
      }
    } catch (err) {
      console.error('Distribution calculation error:', err);
    } finally {
      setDistLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      updateDistribution(lineItems);
    }
  }, [lineItems, isOpen, updateDistribution]);

  if (!isOpen) return null;

  // Add line item row
  const handleAddLineItem = () => {
    const available = catalogItems.find(
      (cat) => !lineItems.some((li) => li.line_item_id === cat.id)
    ) || catalogItems[0];

    if (!available) return;

    const newItems = [
      ...lineItems,
      {
        line_item_id: available.id,
        item_name: available.name,
        amount_rupees: '',
        amount_paise: 0,
      },
    ];
    setLineItems(newItems);
  };

  // Change line item selection
  const handleItemSelectChange = (index, selectedId) => {
    const cat = catalogItems.find((c) => c.id === Number(selectedId));
    const newItems = [...lineItems];
    newItems[index] = {
      ...newItems[index],
      line_item_id: Number(selectedId),
      item_name: cat ? cat.name : '',
    };
    setLineItems(newItems);
  };

  // Change line item amount
  const handleAmountChange = (index, value) => {
    const newItems = [...lineItems];
    const paise = rupeesToPaise(value);
    newItems[index] = {
      ...newItems[index],
      amount_rupees: value,
      amount_paise: paise,
    };
    setLineItems(newItems);
  };

  // Remove line item row
  const handleRemoveLineItem = (index) => {
    const newItems = lineItems.filter((_, i) => i !== index);
    setLineItems(newItems);
  };

  const validate = () => {
    const errs = {};
    if (!formData.company_name.trim()) errs.company_name = 'Company name is required';
    if (!formData.address.trim()) errs.address = 'Billing address is required';

    if (lineItems.length === 0) {
      errs.line_items = 'Please configure at least one monthly recurring line item (e.g. Rent)';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    onSubmit({
      ...formData,
      line_items: lineItems.map((item) => ({
        line_item_id: item.line_item_id,
        amount_paise: item.amount_paise,
      })),
    });
  };

  const totalMonthlyCustomerPaise = lineItems.reduce((sum, it) => sum + (it.amount_paise || 0), 0);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl max-w-3xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              {initialData ? `Edit Customer: ${initialData.company_name}` : 'Register New Customer Tenant'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure tenant profile, monthly rental line items, and live multi-owner split
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-6 space-y-6 overflow-y-auto text-xs flex-1 min-h-0">
            {/* Customer Details */}
            <div className="space-y-4">
              <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px] pb-1 border-b border-slate-100 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-blue-600" />
                Customer / Tenant Profile
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Company / Tenant Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Arun Sebastian"
                    value={formData.company_name}
                    onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
                    className={`w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                      errors.company_name ? 'border-rose-300 bg-rose-50/30' : 'border-slate-300'
                    }`}
                  />
                  {errors.company_name && <p className="text-rose-500 text-[11px] mt-1">{errors.company_name}</p>}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Trade / Display Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Sebastian Technologies"
                    value={formData.trade_name}
                    onChange={(e) => setFormData({ ...formData, trade_name: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. accounts@sebastian.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className={`w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none border-slate-300`}
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Mobile Phone 
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 9847012345"
                    value={formData.mobile}
                    onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                    className={`w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none border-slate-300`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Billing Address <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. 45/90, 2nd Floor, Y's Rialto, Kannur, Thana - 670012, Kerala, India"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className={`w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                    errors.address ? 'border-rose-300 bg-rose-50/30' : 'border-slate-300'
                  }`}
                />
                {errors.address && <p className="text-rose-500 text-[11px] mt-1">{errors.address}</p>}
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <span className="font-semibold text-slate-700">Active Tenant Status</span>
                  <p className="text-[10px] text-slate-500">Active tenants are included in monthly billing generation.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.is_active === 1}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked ? 1 : 0 })}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>
            </div>

            {/* Recurring Line Items */}
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    Monthly Recurring Line Items
                  </h4>
                  <p className="text-[10px] text-slate-500">
                    Total amount represents the full customer charge shared equally among co-owners
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="xs"
                  type="button"
                  icon={Plus}
                  onClick={handleAddLineItem}
                  disabled={catalogItems.length === 0}
                >
                  Add Line Item
                </Button>
              </div>

              {errors.line_items && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errors.line_items}</span>
                </div>
              )}

              {lineItems.length === 0 ? (
                <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                  <p className="text-slate-500 font-medium">No line items configured yet</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Click "Add Line Item" to add Rent, CMS or other charges for this customer
                  </p>
                  <Button
                    variant="primary"
                    size="xs"
                    type="button"
                    icon={Plus}
                    className="mt-3"
                    onClick={handleAddLineItem}
                    disabled={catalogItems.length === 0}
                  >
                    Add Rent / Line Item
                  </Button>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="px-4 py-2.5 w-1/2">Billing Head</th>
                        <th className="px-4 py-2.5 text-right w-1/3">Monthly Amount (₹ INR)</th>
                        <th className="px-4 py-2.5 text-center w-16">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lineItems.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/60">
                          <td className="px-4 py-2">
                            <select
                              value={item.line_item_id}
                              onChange={(e) => handleItemSelectChange(idx, e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white font-medium"
                            >
                              {catalogItems.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.name} {cat.description ? `(${cat.description})` : ''}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-2 text-right">
                            <div className="relative inline-block w-full">
                              <span className="absolute left-2.5 top-2 text-slate-400 font-medium">₹</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="0.00"
                                value={item.amount_rupees}
                                onChange={(e) => handleAmountChange(idx, e.target.value)}
                                className="w-full pl-6 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg text-right font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                              />
                            </div>
                          </td>
                          <td className="px-4 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveLineItem(idx)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                              title="Remove item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                      <tr>
                        <td className="px-4 py-2.5 text-slate-700">Total Customer Amount:</td>
                        <td className="px-4 py-2.5 text-right font-extrabold text-blue-700 text-sm">
                          {formatINR(totalMonthlyCustomerPaise)}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            {/* Live Distribution Preview (Real-Time) */}
            <div className="pt-2">
              <DistributionPreviewBox
                distribution={distribution}
                isLoading={distLoading}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
            <span className="text-xs font-semibold text-slate-700">
              Total: {formatINR(totalMonthlyCustomerPaise)} / month
            </span>
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" type="button" onClick={onClose} disabled={isLoading}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" type="submit" isLoading={isLoading}>
                {initialData ? 'Update Customer' : 'Save Customer'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CustomerFormModal;
