import React, { useState, useEffect } from 'react';
import { X, Building, CreditCard, Shield, AlertCircle } from 'lucide-react';
import Button from '../../components/Button';

export const OwnerModal = ({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  isLoading = false,
}) => {
  const [formData, setFormData] = useState({
    name: '',
    invoice_suffix: '',
    pan: '',
    mobile: '',
    email: '',
    address: '',
    bank_details: '',
    is_active: 1,
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (initialData) {
      setFormData({
        name: initialData.name || '',
        invoice_suffix: initialData.invoice_suffix || '',
        pan: initialData.pan || '',
        mobile: initialData.mobile || '',
        email: initialData.email || '',
        address: initialData.address || '',
        bank_details: initialData.bank_details || '',
        is_active: initialData.is_active ?? 1,
      });
    } else {
      setFormData({
        name: '',
        invoice_suffix: '',
        pan: '',
        mobile: '',
        email: '',
        address: '',
        bank_details: '',
        is_active: 1,
      });
    }
    setErrors({});
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const validate = () => {
    const errs = {};
    if (!formData.name.trim()) errs.name = 'Owner name is required';
    if (!formData.invoice_suffix.trim()) errs.invoice_suffix = 'Invoice suffix is required (e.g. P, S, M, H, Y)';
    if (formData.invoice_suffix.trim().length > 5) errs.invoice_suffix = 'Suffix should be short (1-5 chars)';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;
    onSubmit({
      ...formData,
      invoice_suffix: formData.invoice_suffix.trim().toUpperCase(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl max-w-2xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              {initialData ? 'Edit Property Owner' : 'Add New Property Owner'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter owner details, single bank details text area, and invoice suffix
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-6 space-y-4 overflow-y-auto text-xs flex-1 min-h-0">
            {/* Owner Name & Invoice Suffix */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Owner Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Shahla Mohammed Yaser"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className={`w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none ${errors.name ? 'border-rose-300 bg-rose-50/30' : 'border-slate-300'
                    }`}
                />
                {errors.name && <p className="text-rose-500 text-[11px] mt-1">{errors.name}</p>}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Invoice Suffix <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. S or Y"
                  maxLength={5}
                  value={formData.invoice_suffix}
                  onChange={(e) => setFormData({ ...formData, invoice_suffix: e.target.value.toUpperCase() })}
                  className={`w-full px-3 py-2 text-xs border rounded-lg font-mono font-bold uppercase focus:ring-2 focus:ring-blue-500 focus:outline-none ${errors.invoice_suffix ? 'border-rose-300 bg-rose-50/30' : 'border-slate-300'
                    }`}
                />
                {errors.invoice_suffix ? (
                  <p className="text-rose-500 text-[11px] mt-1">{errors.invoice_suffix}</p>
                ) : (
                  <p className="text-slate-400 text-[10px] mt-1">Appended to invoice numbers (301-S)</p>
                )}
              </div>
            </div>

            {/* PAN & Mobile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">PAN Number</label>
                <input
                  type="text"
                  placeholder="e.g. BVRPY8070K"
                  value={formData.pan}
                  onChange={(e) => setFormData({ ...formData, pan: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg uppercase focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="text"
                  placeholder="e.g. 9633404080"
                  value={formData.mobile}
                  onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Email & Address */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="e.g. rental@ysrialto.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Owner Address</label>
                <input
                  type="text"
                  placeholder="e.g. Shahlas, Manikkakavu Road, Thana, Kannur - 670012, Kerala, India"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Bank Details (Single Text Area as instructed) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-slate-700">
                  Bank Details (Single Text Area)
                </label>
                <span className="text-[10px] text-slate-400">Account No, Bank Name, Branch, IFSC, IBAN / SWIFT</span>
              </div>
              <textarea
                rows={4}
                placeholder="Account Name: Shahla Mohammed Yaser&#10;Account No: 361702060060376&#10;Bank: Union Bank of India&#10;Branch: Kannur&#10;IFSC: UBIN0536172"
                value={formData.bank_details}
                onChange={(e) => setFormData({ ...formData, bank_details: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono leading-relaxed"
              />
              <p className="text-slate-400 text-[10px] mt-1">
                This exact text area appears on invoices and payment receipts for this owner.
              </p>
            </div>

            {/* Active Status */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-800">Owner Active Status</p>
                <p className="text-[10px] text-slate-500">
                  Only active owners participate in equal multi-owner monthly rental invoice generation.
                </p>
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

          {/* Footer */}
          <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
            <Button variant="outline" size="sm" type="button" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" isLoading={isLoading}>
              {initialData ? 'Update Owner' : 'Save Owner'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
