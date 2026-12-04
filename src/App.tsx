import { NexoPopupProvider } from './NexoPopup';
import { useState, useEffect } from 'react';
import type { FormEvent } from 'react';
import { supabase } from './supabase';
import Kiosk from './Kiosk';
import KioskOrders from './KioskOrders';
import RecipeManagement from './RecipeManagement';

import {
  ShoppingCart,
  Package,
  Bell,
  LogOut,
  LockKeyhole,
  Building2,
} from 'lucide-react';

import Dashboard from './Dashboard';
import Products from './Products';
import Employees from './Employees';
import CompanyPaymentSettings from './CompanyPaymentSettings';
import SalesHistory from './SalesHistory';
import Quotations from './Quotations';
import CompanyProfile from './CompanyProfile';
import POS from './POS';
import CompanySignup from './CompanySignup';
import Sidebar from './Sidebar';
import Suppliers from './Suppliers';
import ReturnsRefunds from './ReturnsRefunds';
import Ingredients from './Ingredients';

const SYSTEM_LOGO_URL =
  'https://etvzjdtkznopwbntttmr.supabase.co/storage/v1/object/public/system%20logo/TwinTech%20Circular%20Monogram%20Logo.png';

type ConnectionStatus = 'checking' | 'connected' | 'no-organization' | 'error';

type RecentSale = {
  id: number | string;
  transaction_number: string | null;
  customer_name: string | null;
  total_amount: number | string | null;
  payment_method: string | null;
  status: string | null;
  created_at: string;
};

// =====================================
// CURRENCY FORMAT
// =====================================

function formatCurrency(value: number | string | null) {
  return `₱${Number(value ?? 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// =====================================
// PHILIPPINE DATE FORMAT
// =====================================

function formatSaleTime(date: string) {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(date));
}

function App() {
  const [active, setActive] = useState('Dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [session, setSession] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [showSignup, setShowSignup] = useState(false);

  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('checking');

  const [organizationName, setOrganizationName] = useState('');
  const [organizationId, setOrganizationId] = useState('');

  // =====================================
  // RECENT TRANSACTIONS
  // =====================================

  const [recentTransactions, setRecentTransactions] = useState<RecentSale[]>(
    []
  );
  const [salesLoading, setSalesLoading] = useState(false);

  // =====================================
  // COMPANY SETUP
  // =====================================

  const [setupCompanyName, setSetupCompanyName] = useState('');
  const [setupMarkup, setSetupMarkup] = useState('0');
  const [setupError, setSetupError] = useState('');
  const [setupLoading, setSetupLoading] = useState(false);

  // =====================================
  // RESET DASHBOARD DATA
  // =====================================

  function resetDashboardData() {
    setRecentTransactions([]);
  }

  // =====================================
  // LOAD RECENT TRANSACTIONS
  // =====================================

  async function loadSalesDashboard(orgId: string) {
    setSalesLoading(true);

    try {
      const { data, error } = await supabase
        .from('Sales')
        .select(
          'id, transaction_number, customer_name, total_amount, payment_method, status, created_at'
        )
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(5);

      if (error) throw error;

      setRecentTransactions((data ?? []) as RecentSale[]);
    } catch (error) {
      console.error('Recent transactions error:', error);
    } finally {
      setSalesLoading(false);
    }
  }

  // =====================================
  // LOAD ORGANIZATION
  // =====================================

  async function loadOrganization(userId: string) {
    setConnectionStatus('checking');

    const { data: member, error: memberError } = await supabase
      .from('organization_members')
      .select('organization_id, role')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();

    if (memberError) {
      console.error('Organization access error:', memberError);
      setConnectionStatus('error');
      return;
    }

    if (!member) {
      setOrganizationName('');
      setOrganizationId('');
      resetDashboardData();
      setConnectionStatus('no-organization');
      return;
    }

    const { data: organization, error: orgError } = await supabase
      .from('organizations')
      .select('id, name')
      .eq('id', member.organization_id)
      .single();

    if (orgError || !organization) {
      console.error('Organization loading error:', orgError);
      setConnectionStatus('error');
      return;
    }

    setOrganizationName(organization.name);
    setOrganizationId(organization.id);

    // Load recent transactions
    await loadSalesDashboard(organization.id);

    setConnectionStatus('connected');
  }

  // =====================================
  // AUTHENTICATION
  // =====================================

  useEffect(() => {
    let mounted = true;

    async function initializeAuth() {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (!mounted) return;

        if (error) {
          console.error('Session error:', error.message);
        }

        setSession(data.session);

        if (data.session) {
          const metadata = data.session.user.user_metadata || {};

          setSetupCompanyName(metadata.pending_company_name || '');
          setSetupMarkup(String(metadata.pending_default_markup ?? 0));

          await loadOrganization(data.session.user.id);
        } else {
          setConnectionStatus('checking');
        }
      } catch (error) {
        console.error('Authentication initialization error:', error);
      } finally {
        if (mounted) {
          setAuthLoading(false);
        }
      }
    }

    void initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;

      setSession(newSession);

      if (!newSession) {
        setOrganizationName('');
        setOrganizationId('');
        resetDashboardData();
        setConnectionStatus('checking');
        setActive('Dashboard');
      } else {
        const metadata = newSession.user.user_metadata || {};

        setSetupCompanyName(metadata.pending_company_name || '');
        setSetupMarkup(String(metadata.pending_default_markup ?? 0));

        setConnectionStatus('checking');

        setTimeout(() => {
          if (mounted) {
            void loadOrganization(newSession.user.id);
          }
        }, 0);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // =====================================
  // OWNER LOGIN
  // =====================================

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoginError('');
    setLoginLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setLoginError(error.message);
      }
    } catch (error: any) {
      setLoginError(error.message || 'Unable to sign in.');
    } finally {
      setLoginLoading(false);
    }
  }

  // =====================================
  // COMPANY SETUP
  // =====================================

  async function handleCompanySetup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setSetupError('');

    if (!setupCompanyName.trim()) {
      setSetupError('Please enter your company name.');
      return;
    }

    const markupValue = Number(setupMarkup);

    if (!Number.isFinite(markupValue) || markupValue < 0) {
      setSetupError('Please enter a valid default markup.');
      return;
    }

    setSetupLoading(true);

    try {
      const { data, error } = await supabase.rpc('register_company', {
        p_company_name: setupCompanyName.trim(),
        p_default_markup: markupValue,
      });

      if (error) throw error;

      if (!data?.success || !data?.organization_id) {
        throw new Error('Company registration could not be completed.');
      }

      await loadOrganization(session.user.id);
      setActive('Dashboard');
    } catch (err: any) {
      console.error('Company setup error:', err);
      setSetupError(err.message || 'Unable to complete company setup.');
    } finally {
      setSetupLoading(false);
    }
  }

  // =====================================
  // LOGOUT
  // =====================================

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error('Logout error:', error.message);
    }
  }

  // =====================================
  // LOADING SCREEN
  // =====================================

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#101D32]">
        <div className="text-center text-white">
          <img
            src={SYSTEM_LOGO_URL}
            alt="TwinTech Digital"
            className="mx-auto mb-4 h-20 w-20 rounded-2xl object-contain"
          />

          <h1 className="text-2xl font-bold tracking-widest">TwinTech Digital</h1>

          <p className="mt-3 text-sm text-slate-300">
            Checking your session...
          </p>
        </div>
      </div>
    );
  }

  // =====================================
  // LOGIN AND SIGNUP
  // =====================================

  const kioskCompanyCode =
    new URLSearchParams(window.location.search).get('kiosk')?.trim() || '';

  if (kioskCompanyCode) {
    return <Kiosk companyCode={kioskCompanyCode} />;
  }

  if (!session) {
    if (showSignup) {
      return <CompanySignup onBack={() => setShowSignup(false)} />;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#101D32] px-4 py-8">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
          <div className="mb-8 text-center">
            <img
              src={SYSTEM_LOGO_URL}
              alt="TwinTech Digital"
              className="mx-auto mb-4 h-24 w-24 rounded-2xl object-contain"
            />

            <h1 className="text-3xl font-bold tracking-wide text-[#101D32]">
              TwinTech Digital
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              TECHNOLOGY BEYOND LIMITS.
            </p>

            <div className="mt-8">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-[#101D32]">
                <LockKeyhole size={21} />
              </div>

              <h2 className="text-xl font-bold text-[#101D32]">Owner Login</h2>

              <p className="mt-1 text-sm text-slate-500">
                Sign in to your business management system
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Email Address
              </label>

              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none transition focus:border-[#8795A8] focus:ring-2 focus:ring-slate-200"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Password
              </label>

              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none transition focus:border-[#8795A8] focus:ring-2 focus:ring-slate-200"
              />
            </div>

            {loginError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full rounded-lg bg-[#101D32] py-3 font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loginLoading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400">OR</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={() => {
              setLoginError('');
              setShowSignup(true);
            }}
            className="w-full rounded-lg border border-[#101D32] py-3 font-semibold text-[#101D32] transition hover:bg-slate-50"
          >
            Register Your Company
          </button>

          <p className="mt-6 text-center text-xs text-slate-400">
            TwinTech Digital · TECHNOLOGY BEYOND LIMITS. · © 2026
          </p>
        </div>
      </div>
    );
  }

  // =====================================
  // ORGANIZATION LOADING
  // =====================================

  if (connectionStatus === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#101D32]">
        <div className="text-center text-white">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-slate-500 border-t-white" />

          <h2 className="text-xl font-bold">TwinTech Digital</h2>

          <p className="mt-2 text-sm text-slate-300">
            Loading your business workspace...
          </p>
        </div>
      </div>
    );
  }

  // =====================================
  // COMPANY SETUP FOR VERIFIED OWNER
  // =====================================

  if (connectionStatus === 'no-organization') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#101D32] px-4 py-8">
        <div className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-2xl">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#101D32] text-white">
              <Building2 size={28} />
            </div>

            <h1 className="text-2xl font-bold text-[#101D32]">
              Complete Your Company Setup
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Your email is verified. Set up your business workspace to
              continue.
            </p>
          </div>

          <form onSubmit={handleCompanySetup} className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Company Name
              </label>

              <input
                required
                value={setupCompanyName}
                onChange={(e) => setSetupCompanyName(e.target.value)}
                placeholder="Enter your company name"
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
                value={setupMarkup}
                onChange={(e) => setSetupMarkup(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-[#8795A8]"
              />
            </div>

            <p className="text-xs text-slate-500">
              Your company code and business workspace will be generated after
              setup.
            </p>

            {setupError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
                {setupError}
              </div>
            )}

            <button
              type="submit"
              disabled={setupLoading}
              className="w-full rounded-lg bg-[#101D32] py-3 font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {setupLoading ? 'Setting Up Company...' : 'Create My Company'}
            </button>
          </form>

          <button
            onClick={handleLogout}
            className="mt-5 w-full text-sm font-semibold text-red-600 hover:underline"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // =====================================
  // ORGANIZATION ACCESS ERROR
  // =====================================

  if (connectionStatus === 'error' || !organizationId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <div className="max-w-md rounded-xl bg-white p-8 text-center shadow">
          <h2 className="text-xl font-bold text-[#101D32]">
            Organization Access Error
          </h2>

          <p className="mt-3 text-sm text-slate-500">
            Unable to load your business workspace. Please sign out and try
            again.
          </p>

          <button
            onClick={handleLogout}
            className="mt-6 rounded-lg bg-[#101D32] px-5 py-3 text-sm font-semibold text-white"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // =====================================
  // MAIN APPLICATION
  // =====================================

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">
      <Sidebar
        active={active}
        onNavigate={setActive}
        sidebarOpen={sidebarOpen}
        onToggle={() => setSidebarOpen((prev) => !prev)}
        organizationId={organizationId}
      />

      <main
        className={`min-h-screen transition-all duration-300 ${
          sidebarOpen ? 'ml-72' : 'ml-0'
        }`}
      >
        <header className="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div>
            <h2 className="text-lg font-bold">{active}</h2>

            <p className="text-xs text-slate-500">
              TwinTech Digital · Database connected
            </p>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              className="rounded-full p-2 hover:bg-slate-100"
              title="Notifications"
            >
              <Bell size={20} />
            </button>

            <div className="flex items-center gap-3 border-l border-slate-200 pl-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#101D32] font-semibold text-white">
                {(session.user.email || 'A').charAt(0).toUpperCase()}
              </div>

              <div className="hidden sm:block">
                <p className="max-w-[180px] truncate text-sm font-semibold">
                  {session.user.email}
                </p>

                <p className="text-xs text-slate-500">
                  {organizationName || 'Owner'}
                </p>

                <button
                  onClick={handleLogout}
                  className="mt-1 flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                >
                  <LogOut size={12} />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        </header>

        <div className="p-6 md:p-8">
          {active.trim() === 'POS' ? (
            <POS organizationId={organizationId} />
            ) : active === 'Products & Inventory' ? (
              <Products organizationId={organizationId} />
            ) : active === 'Ingredients Management' ? (
              <Ingredients organizationId={organizationId} />
              ) : active === 'Recipe Management' ? (
                <RecipeManagement organizationId={organizationId} />
          ) : active === 'Employee Management' ? (
            <Employees organizationId={organizationId} />
          ) : active === 'Company Payment Settings' ? (
            <CompanyPaymentSettings organizationId={organizationId} />
          ) : active === 'Company Profile' ? (
            <CompanyProfile organizationId={organizationId} />
          ) : active === 'Sales History' ? (
            <SalesHistory organizationId={organizationId} />
          ) : active === 'Quotations' ? (
            <Quotations organizationId={organizationId} />
          ) : active === 'Suppliers' ? (
            <Suppliers organizationId={organizationId} />
          ) : active === 'Returns & Refunds' ? (
            <ReturnsRefunds organizationId={organizationId} />
          ) : active === 'Self-Service Kiosk' ? (
            <KioskOrders organizationId={organizationId} />
          ) : active === 'Dashboard' ? (
            <div className="space-y-6">
              {/* NEW DASHBOARD COMPONENT */}

              <Dashboard
                organizationId={organizationId}
                onNavigate={setActive}
              />

              {/* RECENT TRANSACTIONS - PRESERVED FROM ORIGINAL APP */}

              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-[#101D32]">
                      Recent Transactions
                    </h3>

                    <p className="text-sm text-slate-500">
                      Latest business transactions
                    </p>
                  </div>

                  <button
                    onClick={() => setActive('POS')}
                    className="text-sm font-semibold text-slate-600 hover:text-[#101D32]"
                  >
                    View POS
                  </button>
                </div>

                {salesLoading ? (
                  <div className="py-10 text-center text-sm text-slate-400">
                    Loading transactions...
                  </div>
                ) : recentTransactions.length === 0 ? (
                  <div className="py-10 text-center">
                    <ShoppingCart
                      size={32}
                      className="mx-auto mb-3 text-slate-300"
                    />

                    <p className="text-sm font-medium text-slate-500">
                      No transactions available yet.
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      Your latest sales will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[650px] text-left">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                          <th className="px-3 py-3 font-semibold">
                            Transaction
                          </th>

                          <th className="px-3 py-3 font-semibold">Customer</th>

                          <th className="px-3 py-3 font-semibold">Date</th>

                          <th className="px-3 py-3 font-semibold">Payment</th>

                          <th className="px-3 py-3 text-right font-semibold">
                            Amount
                          </th>

                          <th className="px-3 py-3 text-center font-semibold">
                            Status
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {recentTransactions.map((sale) => (
                          <tr
                            key={sale.id}
                            className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                          >
                            <td className="px-3 py-4 text-sm font-semibold text-[#101D32]">
                              {sale.transaction_number || `#${sale.id}`}
                            </td>

                            <td className="px-3 py-4 text-sm text-slate-600">
                              {sale.customer_name || 'Walk-in Customer'}
                            </td>

                            <td className="px-3 py-4 text-xs text-slate-500">
                              {formatSaleTime(sale.created_at)}
                            </td>

                            <td className="px-3 py-4 text-sm text-slate-600">
                              {sale.payment_method || 'N/A'}
                            </td>

                            <td className="px-3 py-4 text-right text-sm font-semibold text-[#101D32]">
                              {formatCurrency(sale.total_amount)}
                            </td>

                            <td className="px-3 py-4 text-center">
                              <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-medium capitalize text-slate-600">
                                {sale.status || 'Recorded'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <footer className="py-4 text-center text-xs text-slate-400">
                TwinTech Digital · TECHNOLOGY BEYOND LIMITS.
              </footer>
            </div>
          ) : (
            <div className="flex min-h-[400px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <Package size={42} className="mb-4 text-slate-300" />

              <h2 className="text-xl font-bold text-[#101D32]">{active}</h2>

              <p className="mt-2 max-w-md text-sm text-slate-500">
                This module is being prepared. Its features will be added in the
                next development phase.
              </p>

              <button
                onClick={() => setActive('Dashboard')}
                className="mt-6 rounded-lg bg-[#101D32] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
              >
                Back to Dashboard
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function AppWithPopup() {
  return (
    <NexoPopupProvider>
      <App />
    </NexoPopupProvider>
  );
}
