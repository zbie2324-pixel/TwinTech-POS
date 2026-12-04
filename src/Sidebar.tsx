
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  FileText,
  Monitor,
  History,
  RotateCcw,
  Truck,
  UserCog,
  CalendarCheck,
  ShieldCheck,
  Wallet,
  CreditCard,
  BarChart3,
  Settings,
  Building2,
  GitBranch,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  Boxes,
  CookingPot,
  QrCode,
  BookOpen,
} from 'lucide-react';
import { supabase } from './supabase';

type SidebarProps = {
  active: string;
  onNavigate: (page: string) => void;
  sidebarOpen: boolean;
  onToggle: () => void;
  organizationId: string;
};

const SYSTEM_LOGO_URL =
  'https://etvzjdtkznopwbntttmr.supabase.co/storage/v1/object/public/system%20logo/TwinTech%20Circular%20Monogram%20Logo.png';

const groups = [
  {
    title: 'Sales & Commerce',
    icon: ShoppingCart,
    items: [
      { name: 'POS', icon: ShoppingCart },
      { name: 'Quotations', icon: FileText },
      { name: 'Self-Service Kiosk', icon: Monitor },
      { name: 'Sales History', icon: History },
      { name: 'Returns & Refunds', icon: RotateCcw },
    ],
  },
  {
    title: 'Inventory & Purchasing',
    icon: Boxes,
    items: [
      { name: 'Products & Inventory', icon: Boxes },
      { name: 'Ingredients Management', icon: CookingPot },
      { name: 'Recipe Management', icon: BookOpen },
      { name: 'Suppliers', icon: Truck },
      { name: 'Purchase Orders', icon: FileText },
      { name: 'Stock Movements', icon: GitBranch },
    ],
  },
  {
    title: 'Human Resources',
    icon: UserCog,
    items: [
      { name: 'Employee Management', icon: UserCog },
      { name: 'Attendance', icon: CalendarCheck },
      { name: 'Roles & Permissions', icon: ShieldCheck },
    ],
  },
  {
    title: 'Finance',
    icon: Wallet,
    items: [
      { name: 'Expenses', icon: Wallet },
      { name: 'Payments', icon: CreditCard },
    ],
  },
  {
    title: 'Reports & Analytics',
    icon: BarChart3,
    items: [],
  },
  {
    title: 'Settings',
    icon: Settings,
    items: [
      { name: 'Company Profile', icon: Building2 },
      { name: 'Company Payment Settings', icon: QrCode },
      { name: 'Branch Management', icon: GitBranch },
      { name: 'System Settings', icon: Settings },
    ],
  },
];

const VISIBLE_ITEMS = [
  'POS',
  'Quotations',
  'Self-Service Kiosk',
  'Sales History',
  'Returns & Refunds',
  'Products & Inventory',
  'Ingredients Management',
  'Recipe Management',
  'Suppliers',
  'Company Profile',
  'Company Payment Settings',
];

export default function Sidebar({
  active,
  onNavigate,
  sidebarOpen,
  onToggle,
  organizationId,
}: SidebarProps) {
  const [expanded, setExpanded] = useState<string[]>([
    'Sales & Commerce',
    'Inventory & Purchasing',
    'Settings',
  ]);

  const [sidebarLogoUrl, setSidebarLogoUrl] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [pendingKioskOrders, setPendingKioskOrders] = useState(0);

  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        VISIBLE_ITEMS.includes(item.name)
      ),
    }))
    .filter((group) => group.items.length > 0);

  // Load company name
  useEffect(() => {
    if (!organizationId) {
      setCompanyName('');
      return;
    }

    let mounted = true;

    async function loadCompanyName() {
      const { data, error } = await supabase
        .from('organizations')
        .select('name')
        .eq('id', organizationId)
        .maybeSingle();

      if (error) {
        console.error('Company name loading error:', error.message);
        return;
      }

      if (mounted) {
        setCompanyName(data?.name || '');
      }
    }

    void loadCompanyName();

    return () => {
      mounted = false;
    };
  }, [organizationId]);

  // Listen for company name changes
  useEffect(() => {
    if (!organizationId) return;

    const channel = supabase
      .channel(`sidebar-company-${organizationId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'organizations',
          filter: `id=eq.${organizationId}`,
        },
        (payload) => {
          const updatedData = payload.new as {
            name?: string;
          };

          if (updatedData?.name !== undefined) {
            setCompanyName(updatedData.name || '');
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [organizationId]);

  // Load company-specific sidebar logo
  useEffect(() => {
    if (!organizationId) {
      setSidebarLogoUrl('');
      return;
    }

    let mounted = true;

    async function loadSidebarLogo() {
      const { data, error } = await supabase
        .from('organization_settings')
        .select('sidebar_logo_url')
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (error) {
        console.error('Sidebar logo loading error:', error.message);
        return;
      }

      if (mounted) {
        setSidebarLogoUrl(data?.sidebar_logo_url || '');
      }
    }

    void loadSidebarLogo();

    return () => {
      mounted = false;
    };
  }, [organizationId]);

  // Listen for sidebar logo changes
  useEffect(() => {
    if (!organizationId) return;

    const channel = supabase
      .channel(`sidebar-logo-${organizationId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'organization_settings',
          filter: `organization_id=eq.${organizationId}`,
        },
        (payload) => {
          const updatedData = payload.new as {
            sidebar_logo_url?: string | null;
          };

          if (updatedData?.sidebar_logo_url !== undefined) {
            setSidebarLogoUrl(updatedData.sidebar_logo_url || '');
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [organizationId]);

  // Monitor pending kiosk orders
  useEffect(() => {
    if (!organizationId) {
      setPendingKioskOrders(0);
      return;
    }

    let mounted = true;

    async function loadPendingOrders() {
      const { count, error } = await supabase
        .from('kiosk_orders')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .eq('order_status', 'pending');

      if (error) {
        console.error('Kiosk notification error:', error.message);
        return;
      }

      if (mounted) {
        setPendingKioskOrders(count ?? 0);
      }
    }

    void loadPendingOrders();

    const channel = supabase
      .channel(`kiosk-notifications-${organizationId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'kiosk_orders',
          filter: `organization_id=eq.${organizationId}`,
        },
        () => {
          void loadPendingOrders();
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      void supabase.removeChannel(channel);
    };
  }, [organizationId]);

  function toggleGroup(title: string) {
    setExpanded((current) =>
      current.includes(title)
        ? current.filter((item) => item !== title)
        : [...current, title]
    );
  }

  function navigate(page: string) {
    onNavigate(page);

    const parent = groups.find((group) =>
      group.items.some((item) => item.name === page)
    );

    if (parent && !expanded.includes(parent.title)) {
      setExpanded((current) => [...current, parent.title]);
    }
  }

  return (
    <>
      {!sidebarOpen && (
        <button
          onClick={onToggle}
          className="fixed left-4 top-5 z-40 rounded-lg bg-[#101D32] p-2 text-white shadow-lg hover:bg-slate-700"
          aria-label="Open sidebar"
        >
          <Menu size={22} />
        </button>
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-72 flex-col bg-[#101D32] text-white shadow-xl transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-20 shrink-0 items-center justify-between border-b border-white/10 px-5">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={sidebarLogoUrl || SYSTEM_LOGO_URL}
              alt="Company Sidebar Logo"
              className="h-12 w-12 shrink-0 rounded-lg bg-white/5 object-contain"
              onError={(e) => {
                const image = e.currentTarget;
                if (image.src !== SYSTEM_LOGO_URL) {
                  image.src = SYSTEM_LOGO_URL;
                }
              }}
            />

            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-wide truncate">
                {companyName || 'Company'}
              </h1>
              <p className="text-[9px] tracking-wider text-slate-400">
                TECHNOLOGY BEYOND LIMITS.
              </p>
            </div>
          </div>

          <button
            onClick={onToggle}
            className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 space-y-2 overflow-y-auto px-3 py-5">
          <button
            onClick={() => navigate('Dashboard')}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition ${
              active === 'Dashboard'
                ? 'bg-[#8795A8] font-semibold text-[#101D32]'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <LayoutDashboard size={19} />
            Dashboard
          </button>

          <p className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Workspace
          </p>

          {visibleGroups.map((group) => {
            const Icon = group.icon;
            const isExpanded = expanded.includes(group.title);
            const isActive = group.items.some(
              (item) => item.name === active
            );

            return (
              <div key={group.title}>
                <button
                  onClick={() => toggleGroup(group.title)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition ${
                    isActive
                      ? 'bg-white/10 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon size={19} />
                  <span className="flex-1">{group.title}</span>
                  {isExpanded ? (
                    <ChevronDown size={16} />
                  ) : (
                    <ChevronRight size={16} />
                  )}
                </button>

                {isExpanded && (
                  <div className="ml-5 mt-1 space-y-1 border-l border-white/10 pl-3">
                    {group.items.map((item) => {
                      const ItemIcon = item.icon;
                      const isKiosk = item.name === 'Self-Service Kiosk';

                      return (
                        <button
                          key={item.name}
                          onClick={() => navigate(item.name)}
                          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs transition ${
                            active === item.name
                              ? 'bg-[#8795A8] font-semibold text-[#101D32]'
                              : 'text-slate-400 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <ItemIcon size={16} />
                          <span className="flex-1">{item.name}</span>

                          {isKiosk && pendingKioskOrders > 0 && (
                            <span className="min-w-5 rounded-full bg-red-500 px-1.5 py-0.5 text-center text-[10px] font-bold text-white">
                              {pendingKioskOrders > 99
                                ? '99+'
                                : pendingKioskOrders}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-white/10 p-5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Boxes size={15} />
            Connect. Simplify. Grow.
          </div>

          <p className="mt-2 text-[10px] text-slate-500">
            TwinTech Digital © 2026
          </p>
        </div>
      </aside>
    </>
  );
}
