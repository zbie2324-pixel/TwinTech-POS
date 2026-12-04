import { useEffect, useMemo, useState } from 'react';
import {
  ShoppingCart,
  Package,
  RotateCcw,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { supabase } from './supabase';

type Props = {
  organizationId: string;
  onNavigate: (page: string) => void;
};

type Sale = {
  id: number;
  transaction_number: string | null;
  customer_name: string | null;
  total_amount: number | string | null;
  created_at: string;
};

type ReturnItem = {
  product_name: string;
  quantity: number | string;
  item_condition: string;
  restock: boolean;
};

type ReturnRecord = {
  id: string;
  return_number: string;
  refund_amount: number | string;
  created_at: string;
  sales_return_items: ReturnItem[];
};

function money(value: number) {
  return `₱${value.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function monthLabel(date: Date) {
  return date.toLocaleDateString('en-PH', { month: 'short' });
}

export default function Dashboard({ organizationId, onNavigate }: Props) {
  const [sales, setSales] = useState<Sale[]>([]);
  const [productCount, setProductCount] = useState(0);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');

    try {
      const [salesResult, productsResult, returnsResult] = await Promise.all([
        supabase
          .from('Sales')
          .select(
            'id, transaction_number, customer_name, total_amount, created_at'
          )
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(1000),

        supabase
          .from('products')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', organizationId),

        supabase
          .from('sales_returns')
          .select(
            `
              id,
              return_number,
              refund_amount,
              created_at,
              sales_return_items (
                product_name,
                quantity,
                item_condition,
                restock
              )
            `
          )
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false }),
      ]);

      if (salesResult.error) throw salesResult.error;
      if (productsResult.error) throw productsResult.error;
      if (returnsResult.error) throw returnsResult.error;

      setSales((salesResult.data ?? []) as Sale[]);
      setProductCount(productsResult.count ?? 0);
      setReturns((returnsResult.data ?? []) as ReturnRecord[]);
    } catch (err: any) {
      setError(err.message || 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, [organizationId]);

  const todaySales = useMemo(() => {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
    }).format(new Date());

    return sales
      .filter((sale) => {
        const date = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Manila',
        }).format(new Date(sale.created_at));

        return date === today;
      })
      .reduce((sum, sale) => sum + Number(sale.total_amount || 0), 0);
  }, [sales]);

  const monthlySales = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);

      return {
        key: `${date.getFullYear()}-${date.getMonth()}`,
        label: monthLabel(date),
        total: 0,
      };
    });

    sales.forEach((sale) => {
      const date = new Date(sale.created_at);
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      const month = months.find((item) => item.key === key);

      if (month) month.total += Number(sale.total_amount || 0);
    });

    return months;
  }, [sales]);

  const totalSales = sales.reduce(
    (sum, sale) => sum + Number(sale.total_amount || 0),
    0
  );

  const totalRefunds = returns.reduce(
    (sum, record) => sum + Number(record.refund_amount || 0),
    0
  );

  const totalReturnedItems = returns.reduce(
    (sum, record) => sum + (record.sales_return_items ?? []).length,
    0
  );

  const conditionCounts = returns.reduce(
    (counts, record) => {
      (record.sales_return_items ?? []).forEach((item) => {
        const quantity = Number(item.quantity || 0);

        if (item.item_condition === 'good') counts.good += quantity;
        if (item.item_condition === 'damaged') counts.damaged += quantity;
        if (item.item_condition === 'defective') counts.defective += quantity;
        if (item.restock) counts.restocked += quantity;
      });

      return counts;
    },
    { good: 0, damaged: 0, defective: 0, restocked: 0 }
  );

  const maxMonthlySales = Math.max(
    ...monthlySales.map((month) => month.total),
    1
  );

  const recentReturns = returns.slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
        <h1 className="text-2xl font-bold text-[#101D32]">
  Welcome to TwinTech Digital
</h1>
          <p className="mt-1 text-sm text-slate-500">
            Your business operations, connected in one system.
          </p>
        </div>

        <button
          onClick={loadDashboard}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh Dashboard
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            title: "Today's Sales",
            value: money(todaySales),
            detail: 'Sales recorded today',
            icon: TrendingUp,
          },
          {
            title: 'Total Sales',
            value: money(totalSales),
            detail: `${sales.length} loaded transactions`,
            icon: ShoppingCart,
          },
          {
            title: 'Total Products',
            value: productCount.toLocaleString(),
            detail: 'Product catalog',
            icon: Package,
          },
          {
            title: 'Total Returns',
            value: returns.length.toLocaleString(),
            detail: `${money(totalRefunds)} refunded`,
            icon: RotateCcw,
          },
        ].map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.title}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">
                  {stat.title}
                </p>
                <span className="rounded-lg bg-slate-100 p-2 text-[#8795A8]">
                  <Icon size={20} />
                </span>
              </div>
              <h3 className="mt-3 text-2xl font-bold text-[#101D32]">
                {loading ? '...' : stat.value}
              </h3>
              <p className="mt-2 text-xs text-slate-500">{stat.detail}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-2">
          <div className="mb-6">
            <h2 className="font-bold text-[#101D32]">Sales Trend</h2>
            <p className="text-sm text-slate-500">
              Monthly sales for the last six months
            </p>
          </div>

          {loading ? (
            <p className="py-12 text-center text-sm text-slate-400">
              Loading sales graph...
            </p>
          ) : (
            <div className="flex h-64 items-end gap-3 border-b border-l border-slate-200 px-3 pb-2 pt-5">
              {monthlySales.map((month) => (
                <div
                  key={month.key}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                >
                  <span className="text-center text-[10px] text-slate-500">
                    {month.total > 0
                      ? money(month.total).replace('.00', '')
                      : '₱0'}
                  </span>
                  <div className="flex h-full w-full items-end justify-center">
                    <div
                      title={money(month.total)}
                      className="w-full max-w-14 rounded-t-md bg-[#8795A8] transition-all"
                      style={{
                        height: `${Math.max(
                          month.total > 0
                            ? (month.total / maxMonthlySales) * 100
                            : 0,
                          month.total > 0 ? 3 : 0
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-500">
                    {month.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-bold text-[#101D32]">Quick Access</h2>
          <p className="mb-5 mt-1 text-sm text-slate-500">
            Frequently used modules
          </p>

          <div className="space-y-3">
            {[
              { label: 'Open POS', page: 'POS', icon: ShoppingCart },
              {
                label: 'Manage Products',
                page: 'Products & Inventory',
                icon: Package,
              },
              {
                label: 'Sales History',
                page: 'Sales History',
                icon: TrendingUp,
              },
              {
                label: 'Returns & Refunds',
                page: 'Returns & Refunds',
                icon: RotateCcw,
              },
            ].map((item) => {
              const Icon = item.icon;

              return (
                <button
                  key={item.page}
                  onClick={() => onNavigate(item.page)}
                  className="flex w-full items-center gap-3 rounded-lg border border-slate-200 p-3 text-left transition hover:bg-slate-50"
                >
                  <span className="rounded-lg bg-slate-100 p-2">
                    <Icon size={18} />
                  </span>
                  <span className="text-sm font-medium">{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5">
          <h2 className="font-bold text-[#101D32]">Returned Items Summary</h2>
          <p className="text-sm text-slate-500">
            Quantities based on recorded return items
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: 'Good Items',
              value: conditionCounts.good,
              icon: CheckCircle2,
              color: 'text-green-600',
            },
            {
              label: 'Damaged Items',
              value: conditionCounts.damaged,
              icon: AlertTriangle,
              color: 'text-orange-600',
            },
            {
              label: 'Defective Items',
              value: conditionCounts.defective,
              icon: AlertTriangle,
              color: 'text-red-600',
            },
            {
              label: 'Restocked Items',
              value: conditionCounts.restocked,
              icon: Package,
              color: 'text-blue-600',
            },
          ].map((item) => {
            const Icon = item.icon;

            return (
              <div key={item.label} className="rounded-lg bg-slate-50 p-4">
                <div className="flex items-center gap-2">
                  <Icon size={18} className={item.color} />
                  <span className="text-sm text-slate-500">{item.label}</span>
                </div>
                <p className="mt-3 text-2xl font-bold text-[#101D32]">
                  {loading ? '...' : item.value.toLocaleString()}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-[#101D32]">
              Return Condition Graph
            </span>
            <span className="text-xs text-slate-400">Item quantities</span>
          </div>

          {[
            {
              label: 'Good',
              value: conditionCounts.good,
              color: 'bg-green-500',
            },
            {
              label: 'Damaged',
              value: conditionCounts.damaged,
              color: 'bg-orange-500',
            },
            {
              label: 'Defective',
              value: conditionCounts.defective,
              color: 'bg-red-500',
            },
          ].map((item) => {
            const total =
              conditionCounts.good +
              conditionCounts.damaged +
              conditionCounts.defective;

            const percent = total > 0 ? (item.value / total) * 100 : 0;

            return (
              <div key={item.label} className="mb-4">
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-medium text-slate-600">
                    {item.label}
                  </span>
                  <span className="text-slate-500">{item.value}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${item.color}`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-[#101D32]">Recent Returns</h2>
            <p className="text-sm text-slate-500">Latest return transactions</p>
          </div>
          <button
            onClick={() => onNavigate('Returns & Refunds')}
            className="text-sm font-semibold text-slate-600 hover:text-[#101D32]"
          >
            View All
          </button>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">
            Loading returns...
          </p>
        ) : recentReturns.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            No return transactions yet.
          </p>
        ) : (
          <div className="space-y-3">
            {recentReturns.map((record) => (
              <div
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"
              >
                <div>
                  <p className="text-sm font-semibold text-[#101D32]">
                    {record.return_number}
                  </p>
                  <p className="text-xs text-slate-500">
                    {(record.sales_return_items ?? [])
                      .map((item) => item.product_name)
                      .join(', ')}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {new Date(record.created_at).toLocaleDateString('en-PH')}
                  </p>
                </div>
                <p className="text-sm font-bold text-[#101D32]">
                  {money(Number(record.refund_amount || 0))}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
