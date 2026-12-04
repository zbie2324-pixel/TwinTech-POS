import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  Eye,
  X,
  CalendarDays,
  Receipt,
  CreditCard,
} from 'lucide-react';
import { supabase } from './supabase';

type Sale = {
  id: number | string;
  transaction_number: string | null;
  customer_name: string | null;
  subtotal: number | string | null;
  discount: number | string | null;
  tax: number | string | null;
  total_amount: number | string | null;
  payment_method: string | null;
  payment_reference: string | null;
  status: string | null;
  created_at: string;
};

type SaleItem = {
  id: string;
  sale_id: number;
  product_id: string | null;
  product_name: string;
  quantity: number | string;
  unit_price: number | string;
  line_total: number | string;
};

type Props = {
  organizationId: string;
};

function money(value: number | string | null) {
  return `₱${Number(value ?? 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function dateBoundary(value: string, end = false) {
  if (!value) return null;

  const date = new Date(`${value}T00:00:00+08:00`);

  if (end) {
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return date.toISOString();
}

export default function SalesHistory({ organizationId }: Props) {
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState('');

  async function loadSales() {
    setLoading(true);
    setError('');

    try {
      let query = supabase
        .from('Sales')
        .select(
          'id, transaction_number, customer_name, subtotal, discount, tax, total_amount, payment_method, payment_reference, status, created_at'
        )
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(500);

      const start = dateBoundary(startDate);
      const end = dateBoundary(endDate, true);

      if (start) query = query.gte('created_at', start);
      if (end) query = query.lt('created_at', end);

      const { data, error: queryError } = await query;

      if (queryError) throw queryError;

      setSales((data ?? []) as Sale[]);
    } catch (err: any) {
      console.error('Sales History error:', err);
      setError(err.message || 'Unable to load sales history.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSales();
  }, [organizationId]);

  const filteredSales = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return sales;

    return sales.filter((sale) =>
      [
        sale.transaction_number,
        sale.customer_name,
        sale.payment_method,
        sale.payment_reference,
        sale.status,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term)
    );
  }, [sales, search]);

  const totalSales = filteredSales.reduce(
    (sum, sale) => sum + Number(sale.total_amount ?? 0),
    0
  );

  async function viewDetails(sale: Sale) {
    setSelectedSale(sale);
    setSaleItems([]);
    setDetailsError('');
    setDetailsLoading(true);

    try {
      const { data, error: queryError } = await supabase
        .from('sale_items')
        .select(
          'id, sale_id, product_id, product_name, quantity, unit_price, line_total'
        )
        .eq('sale_id', sale.id);

      if (queryError) throw queryError;

      setSaleItems((data ?? []) as SaleItem[]);
    } catch (err: any) {
      console.error('Sale details error:', err);
      setDetailsError(err.message || 'Unable to load transaction items.');
    } finally {
      setDetailsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#101D32]">Sales History</h1>
          <p className="mt-1 text-sm text-slate-500">
            Review and monitor your business transactions.
          </p>
        </div>

        <button
          onClick={loadSales}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg bg-[#101D32] px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Transactions Found</p>
          <h2 className="mt-2 text-2xl font-bold text-[#101D32]">
            {filteredSales.length.toLocaleString()}
          </h2>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Sales</p>
          <h2 className="mt-2 text-2xl font-bold text-[#101D32]">
            {money(totalSales)}
          </h2>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <CalendarDays size={18} className="text-slate-500" />
          <h3 className="font-bold text-[#101D32]">Filters</h3>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-xs font-semibold text-slate-500">
              From Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#8795A8]"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold text-slate-500">
              To Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#8795A8]"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={loadSales}
              className="w-full rounded-lg bg-[#101D32] px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
            >
              Apply Date Filter
            </button>
          </div>
        </div>

        <div className="relative mt-4">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transaction, customer, payment or reference..."
            className="w-full rounded-lg border border-slate-300 py-3 pl-10 pr-4 text-sm outline-none focus:border-[#8795A8]"
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-5">
          <h3 className="font-bold text-[#101D32]">Transaction Records</h3>
          <p className="mt-1 text-xs text-slate-500">
            Showing up to 500 latest transactions for this organization.
          </p>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-400">
            Loading sales records...
          </div>
        ) : error ? (
          <div className="p-6 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button
              onClick={loadSales}
              className="mt-3 text-sm font-semibold text-[#101D32] underline"
            >
              Try Again
            </button>
          </div>
        ) : filteredSales.length === 0 ? (
          <div className="py-16 text-center">
            <Receipt size={36} className="mx-auto mb-3 text-slate-300" />
            <p className="text-sm font-semibold text-slate-500">
              No transactions found.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Try another search or date range.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="bg-slate-50">
                <tr className="text-xs uppercase text-slate-500">
                  <th className="px-4 py-4">Transaction</th>
                  <th className="px-4 py-4">Date</th>
                  <th className="px-4 py-4">Customer</th>
                  <th className="px-4 py-4">Payment</th>
                  <th className="px-4 py-4">Reference Number</th>
                  <th className="px-4 py-4 text-right">Total</th>
                  <th className="px-4 py-4 text-center">Status</th>
                  <th className="px-4 py-4 text-center">Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredSales.map((sale) => (
                  <tr
                    key={sale.id}
                    className="border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-4 py-4 text-sm font-semibold text-[#101D32]">
                      {sale.transaction_number || `#${sale.id}`}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-500">
                      {formatDate(sale.created_at)}
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-600">
                      {sale.customer_name || 'Walk-in Customer'}
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-600">
                      {sale.payment_method || 'N/A'}
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-600">
                      {sale.payment_reference || '—'}
                    </td>
                    <td className="px-4 py-4 text-right text-sm font-bold text-[#101D32]">
                      {money(sale.total_amount)}
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-medium capitalize text-slate-600">
                        {sale.status || 'Recorded'}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <button
                        onClick={() => viewDetails(sale)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#101D32] hover:bg-slate-100"
                      >
                        <Eye size={14} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <div>
                <h2 className="text-lg font-bold text-[#101D32]">
                  Transaction Details
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedSale.transaction_number || `#${selectedSale.id}`}
                </p>
              </div>

              <button
                onClick={() => setSelectedSale(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-400">Date</p>
                  <p className="mt-1 text-sm font-semibold">
                    {formatDate(selectedSale.created_at)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Customer</p>
                  <p className="mt-1 text-sm font-semibold">
                    {selectedSale.customer_name || 'Walk-in Customer'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Payment Method</p>
                  <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
                    <CreditCard size={15} />
                    {selectedSale.payment_method || 'N/A'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Payment Reference</p>
                  <p className="mt-1 break-all text-sm font-semibold">
                    {selectedSale.payment_reference || 'Not applicable'}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="mb-3 font-bold text-[#101D32]">
                  Purchased Items
                </h3>

                {detailsLoading ? (
                  <p className="py-6 text-center text-sm text-slate-400">
                    Loading items...
                  </p>
                ) : detailsError ? (
                  <p className="py-4 text-sm text-red-600">{detailsError}</p>
                ) : saleItems.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">
                    No item records found.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[450px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500">
                        <tr>
                          <th className="p-3">Product</th>
                          <th className="p-3 text-center">Qty</th>
                          <th className="p-3 text-right">Price</th>
                          <th className="p-3 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {saleItems.map((item) => (
                          <tr
                            key={item.id}
                            className="border-t border-slate-100"
                          >
                            <td className="p-3 font-medium">
                              {item.product_name}
                            </td>
                            <td className="p-3 text-center">
                              {Number(item.quantity)}
                            </td>
                            <td className="p-3 text-right">
                              {money(item.unit_price)}
                            </td>
                            <td className="p-3 text-right font-semibold">
                              {money(item.line_total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span>{money(selectedSale.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Discount</span>
                  <span>{money(selectedSale.discount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tax</span>
                  <span>{money(selectedSale.tax)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold text-[#101D32]">
                  <span>Total Amount</span>
                  <span>{money(selectedSale.total_amount)}</span>
                </div>
              </div>

              <button
                onClick={() => setSelectedSale(null)}
                className="w-full rounded-lg bg-[#101D32] py-3 text-sm font-semibold text-white hover:bg-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
