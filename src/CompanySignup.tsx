
import { useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from './supabase';

type Props = {
  onBack: () => void;
};

const SYSTEM_LOGO_URL =
  'https://etvzjdtkznopwbntttmr.supabase.co/storage/v1/object/public/system%20logo/TwinTech%20Circular%20Monogram%20Logo.png';

export default function CompanySignup({ onBack }: Props) {
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [markup, setMarkup] = useState('0');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError('');
    setSuccess('');

    if (password.length < 10) {
      setError('Password must be at least 10 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const markupValue = Number(markup);

    if (!Number.isFinite(markupValue) || markupValue < 0) {
      setError('Please enter a valid default markup.');
      return;
    }

    setLoading(true);

    try {
      const { data, error: signupError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            pending_company_name: companyName.trim(),
            pending_default_markup: markupValue,
          },
        },
      });

      if (signupError) throw signupError;

      if (data.session) {
        setSuccess(
          'Your account was created. Continue to sign in to complete your company setup.'
        );
      } else {
        setSuccess(
          'Registration submitted! Please check your email and click the confirmation link. After confirming, return to TwinTech Digital and sign in to complete your company setup.'
        );
      }

      setPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err.message || 'Unable to register. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#101D32] px-4 py-8">
      <div className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-7 text-center">
          <img
            src={SYSTEM_LOGO_URL}
            alt="TwinTech Digital Logo"
            className="mx-auto mb-3 h-16 w-16 rounded-xl object-contain"
          />

          <h1 className="text-2xl font-bold tracking-wide text-[#101D32]">
            TwinTech Digital
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Create your business account
          </p>
        </div>

        <form onSubmit={handleSignup} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Company Name
            </label>
            <input
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Enter your company name"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-[#8795A8]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Owner Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-[#8795A8]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Password
            </label>
            <input
              type="password"
              required
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 10 characters"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-[#8795A8]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Confirm Password
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-[#8795A8]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Default Product Markup (%)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={markup}
              onChange={(e) => setMarkup(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-[#8795A8]"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
              {error}
            </div>
          )}

          {success && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#101D32] py-3 font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {loading ? 'Creating Account...' : 'Create Owner Account'}
          </button>
        </form>

        <button
          type="button"
          onClick={onBack}
          className="mt-5 w-full text-sm font-semibold text-slate-500 hover:text-[#101D32]"
        >
          Back to Owner Login
        </button>

        <p className="mt-6 text-center text-xs text-slate-400">
          TwinTech Digital © 2026
        </p>
      </div>
    </div>
  );
}
