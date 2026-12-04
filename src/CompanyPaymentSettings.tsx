import { useEffect, useState } from 'react';
import {
  Save,
  Upload,
  QrCode,
  Building2,
  CreditCard,
  Smartphone,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { supabase } from './supabase';

type PaymentSettings = {
  gcash_enabled: boolean;
  gcash_qr_url: string | null;
  maya_enabled: boolean;
  maya_qr_url: string | null;
  qrph_enabled: boolean;
  qrph_qr_url: string | null;
  bank_transfer_enabled: boolean;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_instructions: string;
  card_enabled: boolean;
  card_instructions: string;
};

const defaults: PaymentSettings = {
  gcash_enabled: false,
  gcash_qr_url: null,
  maya_enabled: false,
  maya_qr_url: null,
  qrph_enabled: false,
  qrph_qr_url: null,
  bank_transfer_enabled: false,
  bank_name: '',
  bank_account_name: '',
  bank_account_number: '',
  bank_instructions: '',
  card_enabled: false,
  card_instructions: '',
};

type Props = {
  organizationId: string;
};

export default function CompanyPaymentSettings({ organizationId }: Props) {
  const [settings, setSettings] = useState<PaymentSettings>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    void loadSettings();
  }, [organizationId]);

  async function loadSettings() {
    setLoading(true);
    setError('');

    try {
      const { data, error } = await supabase
        .from('organization_payment_settings')
        .select('*')
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setSettings({
          ...defaults,
          ...data,
          bank_name: data.bank_name ?? '',
          bank_account_name: data.bank_account_name ?? '',
          bank_account_number: data.bank_account_number ?? '',
          bank_instructions: data.bank_instructions ?? '',
          card_instructions: data.card_instructions ?? '',
        });
      } else {
        setSettings(defaults);
      }
    } catch (err: any) {
      console.error('Payment settings loading error:', err);
      setError(err.message || 'Unable to load payment settings.');
    } finally {
      setLoading(false);
    }
  }

  function updateSetting<K extends keyof PaymentSettings>(
    key: K,
    value: PaymentSettings[K]
  ) {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));
  }

  async function uploadQr(method: 'gcash' | 'maya' | 'qrph', file?: File) {
    if (!file) return;

    setError('');
    setSuccess('');

    if (!file.type.startsWith('image/')) {
      setError('Please select an image file.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('QR image must be 5 MB or smaller.');
      return;
    }

    const extension = file.name.split('.').pop()?.toLowerCase() || 'png';
    const safeExtension = ['png', 'jpg', 'jpeg', 'webp'].includes(extension)
      ? extension
      : 'png';

    const filePath = `${organizationId}/${method}-${Date.now()}.${safeExtension}`;

    setUploading(method);

    try {
      const { error: uploadError } = await supabase.storage
        .from('company-payment-qr')
        .upload(filePath, file, {
          cacheControl: '3600',
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('company-payment-qr')
        .getPublicUrl(filePath);

      const url = data.publicUrl;

      if (method === 'gcash') {
        updateSetting('gcash_qr_url', url);
      } else if (method === 'maya') {
        updateSetting('maya_qr_url', url);
      } else {
        updateSetting('qrph_qr_url', url);
      }

      setSuccess(`${method.toUpperCase()} QR image uploaded.`);
    } catch (err: any) {
      console.error('QR upload error:', err);
      setError(err.message || 'Unable to upload QR image.');
    } finally {
      setUploading('');
    }
  }

  async function saveSettings() {
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const payload = {
        organization_id: organizationId,
        ...settings,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('organization_payment_settings')
        .upsert(payload, {
          onConflict: 'organization_id',
        });

      if (error) throw error;

      setSuccess('Company payment settings saved successfully.');
    } catch (err: any) {
      console.error('Payment settings save error:', err);
      setError(err.message || 'Unable to save payment settings.');
    } finally {
      setSaving(false);
    }
  }

  function Toggle({
    checked,
    onChange,
  }: {
    checked: boolean;
    onChange: (value: boolean) => void;
  }) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 rounded-full transition ${
          checked ? 'bg-green-600' : 'bg-slate-300'
        }`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${
            checked ? 'left-6' : 'left-1'
          }`}
        />
      </button>
    );
  }

  function QrUpload({
    label,
    method,
    url,
  }: {
    label: string;
    method: 'gcash' | 'maya' | 'qrph';
    url: string | null;
  }) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50">
            {url ? (
              <img
                src={url}
                alt={`${label} QR code`}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="text-center text-slate-400">
                <QrCode size={36} className="mx-auto mb-2" />
                <span className="text-xs">No QR uploaded</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#101D32] px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700">
              {uploading === method ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Upload size={16} />
              )}
              {uploading === method ? 'Uploading...' : 'Upload QR Image'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploading !== ''}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  void uploadQr(method, file);
                  e.currentTarget.value = '';
                }}
              />
            </label>

            <p className="max-w-xs text-xs text-slate-500">
              PNG, JPG, or WEBP. Maximum file size: 5 MB.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center rounded-xl bg-white">
        <Loader2 className="animate-spin text-[#101D32]" size={28} />
        <span className="ml-3 text-sm text-slate-500">
          Loading payment settings...
        </span>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#101D32]">
          Company Payment Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure the payment methods and payment details used by your POS.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      {/* GCASH */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Smartphone className="text-blue-600" size={24} />
            <div>
              <h2 className="font-bold text-[#101D32]">GCash</h2>
              <p className="text-xs text-slate-500">
                Company GCash merchant QR code
              </p>
            </div>
          </div>
          <Toggle
            checked={settings.gcash_enabled}
            onChange={(value) => updateSetting('gcash_enabled', value)}
          />
        </div>

        {settings.gcash_enabled && (
          <QrUpload label="GCash" method="gcash" url={settings.gcash_qr_url} />
        )}
      </section>

      {/* MAYA */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Smartphone className="text-green-600" size={24} />
            <div>
              <h2 className="font-bold text-[#101D32]">Maya</h2>
              <p className="text-xs text-slate-500">
                Company Maya merchant QR code
              </p>
            </div>
          </div>
          <Toggle
            checked={settings.maya_enabled}
            onChange={(value) => updateSetting('maya_enabled', value)}
          />
        </div>

        {settings.maya_enabled && (
          <QrUpload label="Maya" method="maya" url={settings.maya_qr_url} />
        )}
      </section>

      {/* QR PH */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <QrCode className="text-purple-600" size={24} />
            <div>
              <h2 className="font-bold text-[#101D32]">QR Ph</h2>
              <p className="text-xs text-slate-500">
                Company QR Ph merchant QR code
              </p>
            </div>
          </div>
          <Toggle
            checked={settings.qrph_enabled}
            onChange={(value) => updateSetting('qrph_enabled', value)}
          />
        </div>

        {settings.qrph_enabled && (
          <QrUpload label="QR Ph" method="qrph" url={settings.qrph_qr_url} />
        )}
      </section>

      {/* BANK TRANSFER */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Building2 className="text-[#101D32]" size={24} />
            <div>
              <h2 className="font-bold text-[#101D32]">Bank Transfer</h2>
              <p className="text-xs text-slate-500">
                Company bank account details
              </p>
            </div>
          </div>
          <Toggle
            checked={settings.bank_transfer_enabled}
            onChange={(value) => updateSetting('bank_transfer_enabled', value)}
          />
        </div>

        {settings.bank_transfer_enabled && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium">
                Bank Name
              </label>
              <input
                value={settings.bank_name}
                onChange={(e) => updateSetting('bank_name', e.target.value)}
                placeholder="e.g. BDO, BPI, Metrobank"
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#101D32]"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                Account Name
              </label>
              <input
                value={settings.bank_account_name}
                onChange={(e) =>
                  updateSetting('bank_account_name', e.target.value)
                }
                placeholder="Company account name"
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#101D32]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-medium">
                Account Number
              </label>
              <input
                value={settings.bank_account_number}
                onChange={(e) =>
                  updateSetting('bank_account_number', e.target.value)
                }
                placeholder="Enter bank account number"
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#101D32]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-medium">
                Payment Instructions
              </label>
              <textarea
                value={settings.bank_instructions}
                onChange={(e) =>
                  updateSetting('bank_instructions', e.target.value)
                }
                rows={3}
                placeholder="Enter instructions for bank transfer..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#101D32]"
              />
            </div>
          </div>
        )}
      </section>

      {/* CARD */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CreditCard className="text-[#101D32]" size={24} />
            <div>
              <h2 className="font-bold text-[#101D32]">Card Payment</h2>
              <p className="text-xs text-slate-500">
                Card terminal or online card payment instructions
              </p>
            </div>
          </div>
          <Toggle
            checked={settings.card_enabled}
            onChange={(value) => updateSetting('card_enabled', value)}
          />
        </div>

        {settings.card_enabled && (
          <div>
            <label className="mb-1 block text-sm font-medium">
              Card Payment Instructions
            </label>
            <textarea
              value={settings.card_instructions}
              onChange={(e) =>
                updateSetting('card_instructions', e.target.value)
              }
              rows={3}
              placeholder="e.g. Process payment using the company's card terminal."
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#101D32]"
            />
          </div>
        )}
      </section>

      {/* SAVE */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void saveSettings()}
          disabled={saving || uploading !== ''}
          className="flex items-center gap-2 rounded-xl bg-[#101D32] px-6 py-3 font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <Save size={18} />
          )}
          {saving ? 'Saving...' : 'Save Payment Settings'}
        </button>
      </div>
    </div>
  );
}
