
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import {
  Building2,
  Upload,
  Save,
  RefreshCw,
  Image as ImageIcon,
  Percent,
} from 'lucide-react';

type Props = {
  organizationId: string;
};

export default function CompanyProfile({ organizationId }: Props) {
  const [companyName, setCompanyName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [sidebarLogoUrl, setSidebarLogoUrl] = useState('');

  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [terms, setTerms] = useState('');
  const [defaultMarkup, setDefaultMarkup] = useState('30');

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [sidebarLogoFile, setSidebarLogoFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function loadProfile() {
    setLoading(true);
    setError('');

    try {
      const [orgResult, settingsResult] = await Promise.all([
        supabase
          .from('organizations')
          .select('name')
          .eq('id', organizationId)
          .single(),

        supabase
          .from('organization_settings')
          .select(
            'company_logo_url, sidebar_logo_url, company_address, company_phone, company_email, company_website, quotation_terms, default_markup'
          )
          .eq('organization_id', organizationId)
          .maybeSingle(),
      ]);

      if (orgResult.error) throw orgResult.error;
      if (settingsResult.error) throw settingsResult.error;

      setCompanyName(orgResult.data.name || '');

      const settings = settingsResult.data;

      setLogoUrl(settings?.company_logo_url || '');
      setSidebarLogoUrl(settings?.sidebar_logo_url || '');
      setAddress(settings?.company_address || '');
      setPhone(settings?.company_phone || '');
      setEmail(settings?.company_email || '');
      setWebsite(settings?.company_website || '');
      setTerms(settings?.quotation_terms || '');
      setDefaultMarkup(String(settings?.default_markup ?? 30));
    } catch (err: any) {
      console.error('Company profile loading error:', err);
      setError(err.message || 'Unable to load company profile.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProfile();
  }, [organizationId]);

  function validateImage(file: File | null) {
    if (!file) return true;

    const allowedTypes = [
      'image/png',
      'image/jpeg',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Please select a PNG, JPG or WEBP image.');
      return false;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('Logo must not exceed 2 MB.');
      return false;
    }

    return true;
  }

  async function uploadLogo(file: File, prefix: string) {
    const extension = file.name.split('.').pop()?.toLowerCase() || 'png';
    const filePath = `${organizationId}/${prefix}-${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from('company-logos')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: true,
      });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
      .from('company-logos')
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  async function handleSave() {
    const trimmedCompanyName = companyName.trim();
    const markupValue = Number(defaultMarkup);

    if (!trimmedCompanyName) {
      setError('Company Name is required.');
      return;
    }

    if (
      defaultMarkup.trim() === '' ||
      !Number.isFinite(markupValue) ||
      markupValue < 0
    ) {
      setError('Please enter a valid markup percentage of 0 or higher.');
      return;
    }

    if (!validateImage(logoFile) || !validateImage(sidebarLogoFile)) {
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    try {
      // 1. Update organization name
      const { data: updatedOrg, error: orgSaveError } = await supabase
        .from('organizations')
        .update({ name: trimmedCompanyName })
        .eq('id', organizationId)
        .select('id')
        .maybeSingle();

      if (orgSaveError) throw orgSaveError;

      if (!updatedOrg) {
        throw new Error(
          'Company name was not updated. Please check your organization permissions.'
        );
      }

      // 2. Upload quotation/company logo if selected
      let finalLogoUrl = logoUrl;

      if (logoFile) {
        finalLogoUrl = await uploadLogo(logoFile, 'company-logo');
      }

      // 3. Upload separate sidebar logo if selected
      let finalSidebarLogoUrl = sidebarLogoUrl;

      if (sidebarLogoFile) {
        finalSidebarLogoUrl = await uploadLogo(
          sidebarLogoFile,
          'sidebar-logo'
        );
      }

      // 4. Save company settings
      const { error: saveError } = await supabase
        .from('organization_settings')
        .upsert(
          {
            organization_id: organizationId,
            company_logo_url: finalLogoUrl || null,
            sidebar_logo_url: finalSidebarLogoUrl || null,
            company_address: address.trim() || null,
            company_phone: phone.trim() || null,
            company_email: email.trim() || null,
            company_website: website.trim() || null,
            quotation_terms: terms.trim() || null,
            default_markup: markupValue,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'organization_id' }
        );

      if (saveError) throw saveError;

      setCompanyName(trimmedCompanyName);
      setLogoUrl(finalLogoUrl);
      setSidebarLogoUrl(finalSidebarLogoUrl);

      setLogoFile(null);
      setSidebarLogoFile(null);

      setMessage('Company profile and logos saved successfully.');
    } catch (err: any) {
      console.error('Company profile saving error:', err);
      setError(err.message || 'Unable to save company profile.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl bg-white p-10 text-center shadow-sm">
        <RefreshCw className="mx-auto mb-3 animate-spin text-slate-400" />
        <p className="text-sm text-slate-500">
          Loading company profile...
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#101D32]">
          Company Profile
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your company's information, logos, pricing and quotation branding.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {message}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-lg bg-slate-100 p-3 text-[#101D32]">
            <Building2 size={25} />
          </div>
          <div>
            <h2 className="font-bold text-[#101D32]">
              Business Information
            </h2>
            <p className="text-xs text-slate-500">
              Your organization details
            </p>
          </div>
        </div>

        <div className="mb-6">
          <label className="mb-2 block text-sm font-semibold">
            Company Name *
          </label>
          <input
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Enter company name"
            className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-slate-500"
          />
          <p className="mt-1 text-xs text-slate-400">
            This name will appear on your company profile and quotations.
          </p>
        </div>

        {/* Company Logo for quotations */}
        <div className="mb-8">
          <label className="mb-1 block text-sm font-semibold">
            Company Logo
          </label>
          <p className="mb-3 text-xs text-slate-500">
            Used on quotations and company documents.
          </p>

          <div className="flex flex-wrap items-center gap-5">
            <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50">
              {logoFile ? (
                <img
                  src={URL.createObjectURL(logoFile)}
                  alt="Selected company logo"
                  className="h-full w-full object-contain"
                />
              ) : logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Company logo"
                  className="h-full w-full object-contain"
                />
              ) : (
                <ImageIcon size={32} className="text-slate-300" />
              )}
            </div>

            <div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-[#101D32] hover:bg-slate-50">
                <Upload size={16} />
                Choose Company Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (!validateImage(file)) {
                      e.target.value = '';
                      return;
                    }
                    setError('');
                    setLogoFile(file);
                  }}
                />
              </label>

              <p className="mt-2 text-xs text-slate-400">
                PNG, JPG or WEBP. Maximum 2 MB.
              </p>
              {logoFile && (
                <p className="mt-1 text-xs text-green-600">
                  New company logo selected.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Separate Sidebar Logo */}
        <div className="mb-8 border-t border-slate-100 pt-6">
          <label className="mb-1 block text-sm font-semibold">
            Sidebar Logo
          </label>
          <p className="mb-3 text-xs text-slate-500">
            This logo appears only in your system sidebar. It will not replace
            your quotation company logo or the TwinTech login logo.
          </p>

          <div className="flex flex-wrap items-center gap-5">
            <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50">
              {sidebarLogoFile ? (
                <img
                  src={URL.createObjectURL(sidebarLogoFile)}
                  alt="Selected sidebar logo"
                  className="h-full w-full object-contain"
                />
              ) : sidebarLogoUrl ? (
                <img
                  src={sidebarLogoUrl}
                  alt="Sidebar logo"
                  className="h-full w-full object-contain"
                />
              ) : (
                <ImageIcon size={32} className="text-slate-300" />
              )}
            </div>

            <div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-[#101D32] hover:bg-slate-50">
                <Upload size={16} />
                Choose Sidebar Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (!validateImage(file)) {
                      e.target.value = '';
                      return;
                    }
                    setError('');
                    setSidebarLogoFile(file);
                  }}
                />
              </label>

              <p className="mt-2 text-xs text-slate-400">
                PNG, JPG or WEBP. Maximum 2 MB.
              </p>
              {sidebarLogoFile && (
                <p className="mt-1 text-xs text-green-600">
                  New sidebar logo selected.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-semibold">
              Business Address
            </label>
            <textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Enter complete business address"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-slate-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Contact Number
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Enter contact number"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-slate-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Company Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="company@email.com"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-slate-500"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-semibold">
              Website
            </label>
            <input
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://www.yourcompany.com"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-slate-500"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-semibold">
              Default Quotation Terms & Conditions
            </label>
            <textarea
              rows={4}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              placeholder="Enter your standard quotation terms..."
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-slate-500"
            />
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <div className="rounded-lg bg-blue-50 p-3 text-blue-700">
            <Percent size={25} />
          </div>
          <div>
            <h2 className="font-bold text-[#101D32]">
              Default Pricing Markup
            </h2>
            <p className="text-xs text-slate-500">
              Internal pricing setting for your products and quotations
            </p>
          </div>
        </div>

        <div className="max-w-sm">
          <label className="mb-2 block text-sm font-semibold">
            Default Markup Percentage (%)
          </label>
          <div className="relative">
            <input
              type="number"
              min="0"
              step="0.01"
              value={defaultMarkup}
              onChange={(e) => setDefaultMarkup(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-4 py-3 pr-12 outline-none focus:border-slate-500"
              placeholder="30"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500">
              %
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Example: ₱100 cost + 30% markup = ₱130 selling price.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            This is an internal setting and will not appear on customer
            quotations.
          </p>
        </div>
      </section>

      <div className="flex justify-end border-t border-slate-100 pt-5">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 rounded-lg bg-[#101D32] px-6 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
        >
          <Save size={17} />
          {saving ? 'Saving...' : 'Save Company Profile'}
        </button>
      </div>
    </div>
  );
}
