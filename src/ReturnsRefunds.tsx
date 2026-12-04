import { useEffect, useMemo, useState } from 'react';
import {
  RotateCcw,
  Search,
  RefreshCw,
  Package,
  AlertCircle,
  CheckCircle2,
  History,
} from 'lucide-react';
import { supabase } from './supabase';

type Props = {
  organizationId: string;
};

type Sale = {
  id: number;
  transaction_number: string | null;
  customer_name: string | null;
  total_amount: number | string | null;
  created_at: string;
};

type SaleItem = {
  id: string;
  product_id: string | null;
  product_name: string | null;
  quantity: number | string;
  unit_price: number | string;
  line_total: number | string | null;
};

type ReturnItem = SaleItem & {
  alreadyReturned: number;
  returnQuantity: string;
  itemCondition: 'good' | 'damaged' | 'defective';
  restock: boolean;
};

type ReturnRecordItem = {
  product_name: string;
  quantity: number | string;
  refund_amount: number | string;
  item_condition: string;
  restock: boolean;
};

type ReturnRecord = {
  id: string;
  return_number: string;
  sale_id: number;
  customer_name: string | null;
  reason: string;
  refund_amount: number | string;
  refund_method: string;
  created_at: string;
  sales_return_items: ReturnRecordItem[];
};

function money(value: number) {
  return `₱${value.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ReturnsRefunds({ organizationId }: Props) {
  const [sales, setSales] = useState<Sale[]>([]);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [items, setItems] = useState<ReturnItem[]>([]);

  const [search, setSearch] = useState('');
  const [reason, setReason] = useState('');
  const [refundMethod, setRefundMethod] = useState('Cash');
  const [notes, setNotes] = useState('');

  const [returnRecords, setReturnRecords] = useState<ReturnRecord[]>([]);
  const [recordSearch, setRecordSearch] = useState('');
  const [recordFilter, setRecordFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [saving, setSaving] = useState(false);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    loadSales();
    loadReturnRecords();
  }, [organizationId, refresh]);

  async function loadSales() {
    setLoading(true);

    const { data, error } = await supabase
      .from('Sales')
      .select('id, transaction_number, customer_name, total_amount, created_at')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      setError(error.message);
    } else {
      setSales((data ?? []) as Sale[]);
    }

    setLoading(false);
  }

  async function loadReturnRecords() {
    setLoadingRecords(true);

    const { data, error } = await supabase
      .from('sales_returns')
      .select(
        `
        id,
        return_number,
        sale_id,
        customer_name,
        reason,
        refund_amount,
        refund_method,
        created_at,
        sales_return_items (
          product_name,
          quantity,
          refund_amount,
          item_condition,
          restock
        )
      `
      )
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) {
      setError(error.message);
    } else {
      setReturnRecords((data ?? []) as ReturnRecord[]);
    }

    setLoadingRecords(false);
  }

  async function chooseSale(sale: Sale) {
    setSelectedSale(sale);
    setItems([]);
    setMessage('');
    setError('');
    setLoadingItems(true);

    try {
      const { data: saleItems, error: itemError } = await supabase
        .from('sale_items')
        .select(
          'id, product_id, product_name, quantity, unit_price, line_total'
        )
        .eq('sale_id', sale.id);

      if (itemError) throw itemError;

      const { data: previousReturns, error: returnError } = await supabase
        .from('sales_returns')
        .select('status, sales_return_items(sale_item_id, quantity)')
        .eq('sale_id', sale.id);

      if (returnError) throw returnError;

      const returnedMap: Record<string, number> = {};

      (previousReturns ?? []).forEach((record: any) => {
        if (record.status !== 'completed') return;

        (record.sales_return_items ?? []).forEach((returned: any) => {
          returnedMap[returned.sale_item_id] =
            (returnedMap[returned.sale_item_id] ?? 0) +
            Number(returned.quantity ?? 0);
        });
      });

      setItems(
        ((saleItems ?? []) as SaleItem[]).map((item) => ({
          ...item,
          alreadyReturned: returnedMap[item.id] ?? 0,
          returnQuantity: '',
          itemCondition: 'good',
          restock: true,
        }))
      );
    } catch (err: any) {
      setError(err.message || 'Unable to load sale items.');
    } finally {
      setLoadingItems(false);
    }
  }

  function updateItem(id: string, changes: Partial<ReturnItem>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...changes } : item))
    );
  }

  const refundTotal = useMemo(() => {
    return items.reduce((sum, item) => {
      const quantity = Number(item.returnQuantity || 0);
      return sum + quantity * Number(item.unit_price || 0);
    }, 0);
  }, [items]);

  const filteredSales = sales.filter((sale) => {
    const term = search.toLowerCase();

    return (
      String(sale.transaction_number ?? sale.id)
        .toLowerCase()
        .includes(term) ||
      (sale.customer_name ?? '').toLowerCase().includes(term)
    );
  });

  const filteredRecords = returnRecords.filter((record) => {
    const term = recordSearch.toLowerCase();

    const matchingItems = (record.sales_return_items ?? []).filter((item) => {
      const matchesCondition =
        recordFilter === 'all' || item.item_condition === recordFilter;

      const matchesSearch =
        record.return_number.toLowerCase().includes(term) ||
        String(record.sale_id).includes(term) ||
        (item.product_name ?? '').toLowerCase().includes(term) ||
        (record.customer_name ?? '').toLowerCase().includes(term);

      return matchesCondition && matchesSearch;
    });

    return matchingItems.length > 0;
  });

  async function saveReturn() {
    setError('');
    setMessage('');

    if (!selectedSale) {
      setError('Please select an original sale.');
      return;
    }

    if (!reason.trim()) {
      setError('Please enter the reason for return.');
      return;
    }

    const selectedItems = items.filter(
      (item) => Number(item.returnQuantity || 0) > 0
    );

    if (selectedItems.length === 0) {
      setError('Please enter a return quantity for at least one item.');
      return;
    }

    for (const item of selectedItems) {
      const quantity = Number(item.returnQuantity);
      const remaining = Number(item.quantity) - item.alreadyReturned;

      if (!Number.isFinite(quantity) || quantity <= 0) {
        setError(`Invalid return quantity for ${item.product_name}.`);
        return;
      }

      if (quantity > remaining) {
        setError(
          `Return quantity for ${item.product_name} exceeds remaining quantity (${remaining}).`
        );
        return;
      }

      if (item.restock && item.itemCondition !== 'good') {
        setError('Only good condition items can be restocked.');
        return;
      }
    }

    setSaving(true);

    try {
      const returnNumber = `RET-${Date.now()}`;

      const payload = selectedItems.map((item) => ({
        sale_item_id: item.id,
        quantity: Number(item.returnQuantity),
        item_condition: item.itemCondition,
        restock: item.restock,
      }));

      const { error } = await supabase.rpc('process_sales_return', {
        p_organization_id: organizationId,
        p_sale_id: selectedSale.id,
        p_return_number: returnNumber,
        p_reason: reason.trim(),
        p_refund_method: refundMethod,
        p_items: payload,
        p_notes: notes.trim() || null,
      });

      if (error) throw error;

      setMessage(
        `Return ${returnNumber} saved successfully. Refund: ${money(
          refundTotal
        )}`
      );

      setSelectedSale(null);
      setItems([]);
      setReason('');
      setNotes('');
      setSearch('');
      setRefresh((value) => value + 1);
    } catch (err: any) {
      setError(err.message || 'Unable to process return.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#101D32]">
            Returns & Refunds
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Process customer returns and manage refunds.
          </p>
        </div>

        <button
          onClick={() => setRefresh((value) => value + 1)}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {message && (
        <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {/* RETURN PROCESSING */}

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-bold text-[#101D32]">
            <Search size={17} className="mr-2 inline" />
            Select Original Sale
          </h2>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search receipt or customer..."
            className="mb-4 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none"
          />

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Loading sales...
            </p>
          ) : filteredSales.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              No sales found.
            </p>
          ) : (
            <div className="max-h-[520px] space-y-2 overflow-y-auto">
              {filteredSales.map((sale) => (
                <button
                  key={sale.id}
                  onClick={() => chooseSale(sale)}
                  className={`w-full rounded-lg border p-3 text-left transition ${
                    selectedSale?.id === sale.id
                      ? 'border-[#101D32] bg-slate-100'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#101D32]">
                      {sale.transaction_number || `#${sale.id}`}
                    </span>
                    <span className="text-sm font-semibold">
                      {money(Number(sale.total_amount ?? 0))}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-slate-500">
                    {sale.customer_name || 'Walk-in Customer'}
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    {new Date(sale.created_at).toLocaleDateString('en-PH')}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
          <h2 className="mb-4 font-bold text-[#101D32]">
            <RotateCcw size={17} className="mr-2 inline" />
            Return Details
          </h2>

          {!selectedSale ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center text-center text-slate-400">
              <Package size={42} className="mb-3" />
              <p className="font-medium">No sale selected</p>
              <p className="mt-1 text-sm">
                Select an original sale to start a return.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="rounded-lg bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Original Receipt</p>
                <p className="font-bold text-[#101D32]">
                  {selectedSale.transaction_number || `#${selectedSale.id}`}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {selectedSale.customer_name || 'Walk-in Customer'}
                </p>
              </div>

              {loadingItems ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  Loading purchased items...
                </p>
              ) : items.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  No purchased items found.
                </p>
              ) : (
                <div className="space-y-3">
                  {items.map((item) => {
                    const remaining =
                      Number(item.quantity) - item.alreadyReturned;

                    return (
                      <div
                        key={item.id}
                        className="rounded-lg border border-slate-200 p-4"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#101D32]">
                              {item.product_name || 'Product'}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Sold: {Number(item.quantity)} · Previously
                              returned: {item.alreadyReturned} · Remaining:{' '}
                              {remaining}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Unit price: {money(Number(item.unit_price))}
                            </p>
                          </div>

                          <div className="w-28">
                            <label className="mb-1 block text-xs font-medium text-slate-500">
                              Return Qty
                            </label>
                            <input
                              type="number"
                              min="0"
                              max={remaining}
                              step="0.01"
                              value={item.returnQuantity}
                              onChange={(e) =>
                                updateItem(item.id, {
                                  returnQuantity: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>
                        </div>

                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-500">
                              Item Condition
                            </label>
                            <select
                              value={item.itemCondition}
                              onChange={(e) => {
                                const condition = e.target.value as
                                  | 'good'
                                  | 'damaged'
                                  | 'defective';

                                updateItem(item.id, {
                                  itemCondition: condition,
                                  restock: condition === 'good',
                                });
                              }}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            >
                              <option value="good">Good</option>
                              <option value="damaged">Damaged</option>
                              <option value="defective">Defective</option>
                            </select>
                          </div>

                          <div className="flex items-end">
                            <label className="flex items-center gap-2 pb-2 text-sm">
                              <input
                                type="checkbox"
                                checked={item.restock}
                                disabled={item.itemCondition !== 'good'}
                                onChange={(e) =>
                                  updateItem(item.id, {
                                    restock: e.target.checked,
                                  })
                                }
                              />
                              Restock to inventory
                            </label>
                          </div>
                        </div>

                        <p className="mt-3 text-right text-sm font-semibold text-[#101D32]">
                          Refund:{' '}
                          {money(
                            Number(item.returnQuantity || 0) *
                              Number(item.unit_price || 0)
                          )}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Reason for Return
                  </label>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Enter reason"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Refund Method
                  </label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  >
                    <option>Cash</option>
                    <option>GCash</option>
                    <option>Maya</option>
                    <option>Bank Transfer</option>
                    <option>Store Credit</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Notes (Optional)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Additional details..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-slate-50 p-4">
                <div>
                  <p className="text-sm text-slate-500">Total Refund</p>
                  <p className="text-2xl font-bold text-[#101D32]">
                    {money(refundTotal)}
                  </p>
                </div>

                <button
                  onClick={saveReturn}
                  disabled={
                    saving ||
                    loadingItems ||
                    refundTotal <= 0 ||
                    items.length === 0
                  }
                  className="flex items-center gap-2 rounded-lg bg-[#101D32] px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RotateCcw size={17} />
                  {saving ? 'Processing...' : 'Process Return & Refund'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* RETURN RECORDS */}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#101D32]">
              <History size={19} className="mr-2 inline" />
              Return Records
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              History of all returned and refunded items.
            </p>
          </div>

          <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600">
            {returnRecords.length} Returns
          </span>
        </div>

        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <input
            value={recordSearch}
            onChange={(e) => setRecordSearch(e.target.value)}
            placeholder="Search receipt, return number or product..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
          />

          <select
            value={recordFilter}
            onChange={(e) => setRecordFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
          >
            <option value="all">All Conditions</option>
            <option value="good">Good</option>
            <option value="damaged">Damaged</option>
            <option value="defective">Defective</option>
          </select>
        </div>

        {loadingRecords ? (
          <p className="py-8 text-center text-sm text-slate-400">
            Loading return records...
          </p>
        ) : filteredRecords.length === 0 ? (
          <div className="py-10 text-center text-slate-400">
            <Package size={38} className="mx-auto mb-3" />
            <p className="font-medium">No return records found.</p>
            <p className="mt-1 text-sm">Process a return to see it here.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredRecords.map((record) => {
              const visibleItems = (record.sales_return_items ?? []).filter(
                (item) => {
                  const term = recordSearch.toLowerCase();

                  const matchesCondition =
                    recordFilter === 'all' ||
                    item.item_condition === recordFilter;

                  const matchesSearch =
                    record.return_number.toLowerCase().includes(term) ||
                    String(record.sale_id).includes(term) ||
                    (item.product_name ?? '').toLowerCase().includes(term) ||
                    (record.customer_name ?? '').toLowerCase().includes(term);

                  return matchesCondition && matchesSearch;
                }
              );

              return (
                <div
                  key={record.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-[#101D32]">
                        {record.return_number}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Original Receipt: #{record.sale_id}
                      </p>
                      <p className="text-xs text-slate-500">
                        Customer: {record.customer_name || 'Walk-in Customer'}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {new Date(record.created_at).toLocaleString('en-PH')}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-slate-500">Total Refund</p>
                      <p className="text-lg font-bold text-[#101D32]">
                        {money(Number(record.refund_amount || 0))}
                      </p>
                      <p className="text-xs text-slate-500">
                        {record.refund_method}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    {visibleItems.map((item, index) => (
                      <div
                        key={`${record.id}-${index}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#101D32]">
                            {item.product_name}
                          </p>
                          <p className="text-xs text-slate-500">
                            Quantity: {Number(item.quantity)}
                            {' · '}
                            Refund: {money(Number(item.refund_amount || 0))}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold ${
                              item.item_condition === 'good'
                                ? 'bg-green-100 text-green-700'
                                : item.item_condition === 'damaged'
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {item.item_condition.toUpperCase()}
                          </span>

                          <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">
                            {item.restock ? 'Restocked' : 'Not Restocked'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 border-t border-slate-100 pt-3 text-sm">
                    <span className="text-slate-500">Reason: </span>
                    <span className="text-slate-700">{record.reason}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
