'use client';

import { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const COUNTRIES = [
  { code: 'US', name: 'United States', currency: 'USD' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP' },
  { code: 'CA', name: 'Canada', currency: 'CAD' },
  { code: 'HT', name: 'Haiti', currency: 'HTG' },
  { code: 'NG', name: 'Nigeria', currency: 'NGN' },
  { code: 'GH', name: 'Ghana', currency: 'GHS' },
  { code: 'KE', name: 'Kenya', currency: 'KES' },
  { code: 'FR', name: 'France', currency: 'EUR' },
  { code: 'DE', name: 'Germany', currency: 'EUR' },
  { code: 'JM', name: 'Jamaica', currency: 'JMD' },
  { code: 'TT', name: 'Trinidad and Tobago', currency: 'TTD' },
  { code: 'DO', name: 'Dominican Republic', currency: 'DOP' },
  { code: 'MX', name: 'Mexico', currency: 'MXN' },
  { code: 'BR', name: 'Brazil', currency: 'BRL' },
];

export interface BeneficiaryFormData {
  firstName: string;
  lastName: string;
  countryCode: string;
  currency: string;
  phone: string;
  email: string;
  notes: string;
}

interface BeneficiaryFormProps {
  initialData?: Partial<BeneficiaryFormData>;
  onSubmit: (data: BeneficiaryFormData) => Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
  isLoading?: boolean;
}

export default function BeneficiaryForm({
  initialData,
  onSubmit,
  onCancel,
  submitLabel = 'Add Beneficiary',
  isLoading = false,
}: BeneficiaryFormProps) {
  const [form, setForm] = useState<BeneficiaryFormData>({
    firstName: initialData?.firstName || '',
    lastName: initialData?.lastName || '',
    countryCode: initialData?.countryCode || '',
    currency: initialData?.currency || '',
    phone: initialData?.phone || '',
    email: initialData?.email || '',
    notes: initialData?.notes || '',
  });

  const [errors, setErrors] = useState<Partial<Record<keyof BeneficiaryFormData, string>>>({});
  const [submitError, setSubmitError] = useState('');

  // Auto-set currency when country changes
  useEffect(() => {
    if (form.countryCode) {
      const country = COUNTRIES.find((c) => c.code === form.countryCode);
      if (country) {
        setForm((prev) => ({ ...prev, currency: country.currency }));
      }
    }
  }, [form.countryCode]);

  const updateField = (field: keyof BeneficiaryFormData, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    setSubmitError('');
  };

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof BeneficiaryFormData, string>> = {};

    if (!form.firstName.trim()) newErrors.firstName = 'First name is required';
    if (!form.lastName.trim()) newErrors.lastName = 'Last name is required';
    if (!form.countryCode) newErrors.countryCode = 'Country is required';
    if (!form.phone.trim() && !form.email.trim()) {
      newErrors.phone = 'Phone or email is required';
      newErrors.email = 'Phone or email is required';
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      newErrors.email = 'Invalid email address';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      await onSubmit(form);
    } catch (err: any) {
      setSubmitError(err?.message || 'Something went wrong');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Name row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="firstName" className="mb-1.5 block text-sm font-medium text-slate-700">
            First Name
          </Label>
          <Input
            id="firstName"
            value={form.firstName}
            onChange={(e) => updateField('firstName', e.target.value)}
            placeholder="John"
            className={errors.firstName ? 'border-red-300 focus:ring-red-500/20' : ''}
          />
          {errors.firstName && (
            <p className="mt-1 text-xs text-red-500">{errors.firstName}</p>
          )}
        </div>
        <div>
          <Label htmlFor="lastName" className="mb-1.5 block text-sm font-medium text-slate-700">
            Last Name
          </Label>
          <Input
            id="lastName"
            value={form.lastName}
            onChange={(e) => updateField('lastName', e.target.value)}
            placeholder="Doe"
            className={errors.lastName ? 'border-red-300 focus:ring-red-500/20' : ''}
          />
          {errors.lastName && (
            <p className="mt-1 text-xs text-red-500">{errors.lastName}</p>
          )}
        </div>
      </div>

      {/* Country */}
      <div>
        <Label htmlFor="country" className="mb-1.5 block text-sm font-medium text-slate-700">
          Country
        </Label>
        <select
          id="country"
          value={form.countryCode}
          onChange={(e) => updateField('countryCode', e.target.value)}
          className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500/20 ${
            errors.countryCode
              ? 'border-red-300 focus:border-red-400'
              : 'border-slate-300 focus:border-primary-500'
          }`}
        >
          <option value="">Select a country</option>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
        {errors.countryCode && (
          <p className="mt-1 text-xs text-red-500">{errors.countryCode}</p>
        )}
      </div>

      {/* Currency (auto-filled, read-only) */}
      <div>
        <Label htmlFor="currency" className="mb-1.5 block text-sm font-medium text-slate-700">
          Currency
        </Label>
        <Input
          id="currency"
          value={form.currency}
          readOnly
          className="bg-gray-50 text-gray-500"
          placeholder="Auto-set from country"
        />
      </div>

      {/* Phone */}
      <div>
        <Label htmlFor="phone" className="mb-1.5 block text-sm font-medium text-slate-700">
          Phone Number
        </Label>
        <Input
          id="phone"
          type="tel"
          value={form.phone}
          onChange={(e) => updateField('phone', e.target.value)}
          placeholder="+1 (555) 123-4567"
          className={errors.phone ? 'border-red-300 focus:ring-red-500/20' : ''}
        />
        {errors.phone && (
          <p className="mt-1 text-xs text-red-500">{errors.phone}</p>
        )}
      </div>

      {/* Email */}
      <div>
        <Label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
          Email Address
        </Label>
        <Input
          id="email"
          type="email"
          value={form.email}
          onChange={(e) => updateField('email', e.target.value)}
          placeholder="john@example.com"
          className={errors.email ? 'border-red-300 focus:ring-red-500/20' : ''}
        />
        {errors.email && (
          <p className="mt-1 text-xs text-red-500">{errors.email}</p>
        )}
      </div>

      {/* Notes */}
      <div>
        <Label htmlFor="notes" className="mb-1.5 block text-sm font-medium text-slate-700">
          Notes <span className="text-slate-400">(optional)</span>
        </Label>
        <textarea
          id="notes"
          value={form.notes}
          onChange={(e) => updateField('notes', e.target.value)}
          placeholder="Any additional notes about this beneficiary..."
          rows={3}
          maxLength={500}
          className="w-full resize-none rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
        />
      </div>

      {/* Submit error */}
      {submitError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {submitError}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-3 pt-2">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isLoading}
            className="flex-1"
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          disabled={isLoading}
          className="flex-1 bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md hover:from-amber-600 hover:to-orange-600 hover:shadow-lg"
        >
          {isLoading ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </span>
          ) : (
            submitLabel
          )}
        </Button>
      </div>
    </form>
  );
}
