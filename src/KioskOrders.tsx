import { useEffect, useState } from 'react';
import {
  RefreshCw,
  ShoppingBag,
  Clock,
  CheckCircle2,
  XCircle,
  Package,
} from 'lucide-react';
import { supabase } from './supabase';

type Order = {
  id: string;
  organization_id: string;
  order_number: string;
  business_mode: string;
  customer_name: string | null;
  customer_contact: string | null;
  payment_method: string;
  payment_status: string;
  payment_reference: string | null;
  order_status: string;
  subtotal: number;
  discount: number;
  tax: number;
  total_amount: number;
  notes: string | null;
  confirmed_by: string | null;
  created_at: string;
};

type OrderItem = {
  id: string;
  order_id: string;
  item_name: string;
  category: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
};

type Props = {
  organizationId: string;
};

const money = (value: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
  }).format(Number(value || 0));

const statusColor = (status: string) => {
  const colors: Record<string, string> = {
    pending: 'bg-yellow-100 text-yellow-700',
    pending_verification: 'bg-orange-100 text-orange-700',
    confirmed: 'bg-blue-100 text-blue-700',
    preparing: 'bg-purple-100 text-purple-700',
    ready: 'bg-green-100 text-green-700',
    completed: 'bg-emerald-100 text-emerald-700',
    cancelled: 'bg-red-100 text-red-700',
  };

  return colors[status] || 'bg-gray-100 text-gray-700';
};

export default function KioskOrders({ organizationId }: Props) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('all');
  const [message, setMessage] = useState('');

  const loadOrders = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('kiosk_orders')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) {
      setMessage('Unable to load orders: ' + error.message);
      setLoading(false);
      return;
    }

    setOrders((data || []) as Order[]);

    if (selectedOrder) {
      const updated = (data || []).find(
        (order: Order) => order.id === selectedOrder.id
      );

      if (updated) setSelectedOrder(updated);
    }

    setLoading(false);
  };

  const loadItems = async (order: Order) => {
    setSelectedOrder(order);
    setItems([]);

    const { data, error } = await supabase
      .from('kiosk_order_items')
      .select('*')
      .eq('order_id', order.id)
      .order('created_at', { ascending: true });

    if (error) {
      setMessage('Unable to load order items: ' + error.message);
      return;
    }

    setItems((data || []) as OrderItem[]);
  };

  useEffect(() => {
    loadOrders();

    const channel = supabase
      .channel('kiosk-orders-page')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'kiosk_orders',
          filter: `organization_id=eq.${organizationId}`,
        },
        () => loadOrders()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [organizationId]);

  const updateOrder = async (
    order: Order,
    updates: Record<string, unknown>
  ) => {
    setSaving(true);
    setMessage('');

    const { error } = await supabase
      .from('kiosk_orders')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', order.id)
      .eq('organization_id', organizationId);

    if (error) {
      setMessage('Update failed: ' + error.message);
    } else {
      setMessage('Order updated successfully.');
      await loadOrders();
    }

    setSaving(false);
  };

  const confirmPayment = async (order: Order) => {
    const { data } = await supabase.auth.getUser();

    await updateOrder(order, {
      payment_status: 'paid',
      order_status: 'confirmed',
      confirmed_by: data.user?.id || null,
    });
  };

  const markPaymentPending = async (order: Order) => {
    await updateOrder(order, {
      payment_status: 'pending_verification',
      order_status: 'pending_verification',
    });
  };

  const changeStatus = async (order: Order, status: string) => {
    await updateOrder(order, {
      order_status: status,
    });
  };

  const cancelOrder = async (order: Order) => {
    if (!window.confirm('Cancel this kiosk order?')) return;

    await changeStatus(order, 'cancelled');
  };

  const filteredOrders =
    filter === 'all'
      ? orders
      : orders.filter((order) => order.order_status === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Kiosk Orders</h1>
          <p className="text-sm text-slate-500">
            Manage customer orders from the Self-Service Kiosk.
          </p>
        </div>

        <button
          onClick={loadOrders}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      {message && (
        <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-700">
          {message}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          'all',
          'pending',
          'pending_verification',
          'confirmed',
          'preparing',
          'ready',
          'completed',
          'cancelled',
        ].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${
              filter === status
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {status === 'all' ? 'All Orders' : status.replaceAll('_', ' ')}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="space-y-3">
          {loading ? (
            <div className="rounded-xl bg-white p-8 text-center text-slate-500">
              Loading orders...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-xl bg-white p-10 text-center">
              <ShoppingBag size={40} className="mx-auto mb-3 text-slate-300" />
              <p className="font-semibold text-slate-600">No orders found</p>
              <p className="text-sm text-slate-400">
                New kiosk orders will appear here.
              </p>
            </div>
          ) : (
            filteredOrders.map((order) => (
              <button
                key={order.id}
                onClick={() => loadItems(order)}
                className={`w-full rounded-xl border bg-white p-4 text-left shadow-sm transition hover:border-blue-400 ${
                  selectedOrder?.id === order.id
                    ? 'border-blue-500 ring-2 ring-blue-100'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-800">
                      {order.order_number}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {order.customer_name || 'Walk-in Customer'}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {new Date(order.created_at).toLocaleString()}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-bold text-slate-800">
                      {money(order.total_amount)}
                    </p>
                    <span
                      className={`mt-2 inline-block rounded-full px-2 py-1 text-xs font-semibold ${statusColor(
                        order.order_status
                      )}`}
                    >
                      {order.order_status.replaceAll('_', ' ')}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
                  <span>Payment: {order.payment_method}</span>
                  <span>•</span>
                  <span>{order.payment_status.replaceAll('_', ' ')}</span>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {!selectedOrder ? (
            <div className="flex min-h-64 flex-col items-center justify-center text-center text-slate-400">
              <Package size={42} className="mb-3" />
              <p className="font-semibold">Select an order</p>
              <p className="text-sm">Order details will appear here.</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    {selectedOrder.order_number}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {selectedOrder.customer_name || 'Walk-in Customer'}
                  </p>
                  <p className="text-sm text-slate-500">
                    {selectedOrder.customer_contact || ''}
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${statusColor(
                    selectedOrder.order_status
                  )}`}
                >
                  {selectedOrder.order_status.replaceAll('_', ' ')}
                </span>
              </div>

              <div className="space-y-3">
                <h3 className="font-semibold text-slate-700">Order Items</h3>

                {items.length === 0 ? (
                  <p className="text-sm text-slate-400">No items found.</p>
                ) : (
                  items.map((item) => (
                    <div
                      key={item.id}
                      className="flex justify-between gap-3 border-b border-slate-100 pb-3"
                    >
                      <div>
                        <p className="font-medium text-slate-700">
                          {item.item_name}
                        </p>
                        <p className="text-xs text-slate-400">
                          {item.quantity} × {money(item.unit_price)}
                        </p>
                      </div>
                      <p className="font-semibold text-slate-700">
                        {money(item.line_total)}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3 text-sm">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{money(selectedOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>{money(selectedOrder.discount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span>{money(selectedOrder.tax)}</span>
                </div>
                <div className="flex justify-between text-lg font-bold">
                  <span>Total</span>
                  <span>{money(selectedOrder.total_amount)}</span>
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 p-3 text-sm">
                <p>
                  <strong>Payment:</strong> {selectedOrder.payment_method}
                </p>
                <p>
                  <strong>Payment Status:</strong>{' '}
                  {selectedOrder.payment_status.replaceAll('_', ' ')}
                </p>
                {selectedOrder.payment_reference && (
                  <p className="break-all">
                    <strong>Reference:</strong>{' '}
                    {selectedOrder.payment_reference}
                  </p>
                )}
                {selectedOrder.notes && (
                  <p>
                    <strong>Notes:</strong> {selectedOrder.notes}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="font-semibold text-slate-700">Order Actions</h3>

                {selectedOrder.order_status === 'pending' &&
                  selectedOrder.payment_status === 'unpaid' && (
                    <>
                      {selectedOrder.payment_method.toLowerCase() === 'cash' ? (
                        <button
                          disabled={saving}
                          onClick={() => confirmPayment(selectedOrder)}
                          className="w-full rounded-lg bg-green-600 px-4 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          <CheckCircle2 size={17} className="mr-2 inline" />
                          Cash Received & Confirm Order
                        </button>
                      ) : (
                        <button
                          disabled={saving}
                          onClick={() => markPaymentPending(selectedOrder)}
                          className="w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
                        >
                          <Clock size={17} className="mr-2 inline" />
                          Send for Payment Verification
                        </button>
                      )}
                    </>
                  )}

                {selectedOrder.order_status === 'pending_verification' && (
                  <button
                    disabled={saving}
                    onClick={() => confirmPayment(selectedOrder)}
                    className="w-full rounded-lg bg-green-600 px-4 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    <CheckCircle2 size={17} className="mr-2 inline" />
                    Verify Payment & Confirm Order
                  </button>
                )}

                {selectedOrder.order_status === 'confirmed' && (
                  <button
                    disabled={saving}
                    onClick={() => changeStatus(selectedOrder, 'preparing')}
                    className="w-full rounded-lg bg-purple-600 px-4 py-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                  >
                    Start Preparing
                  </button>
                )}

                {selectedOrder.order_status === 'preparing' && (
                  <button
                    disabled={saving}
                    onClick={() => changeStatus(selectedOrder, 'ready')}
                    className="w-full rounded-lg bg-green-600 px-4 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    Mark as Ready
                  </button>
                )}

                {selectedOrder.order_status === 'ready' && (
                  <button
                    disabled={saving}
                    onClick={() => changeStatus(selectedOrder, 'completed')}
                    className="w-full rounded-lg bg-emerald-600 px-4 py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    Complete Order
                  </button>
                )}

                {!['completed', 'cancelled'].includes(
                  selectedOrder.order_status
                ) && (
                  <button
                    disabled={saving}
                    onClick={() => cancelOrder(selectedOrder)}
                    className="w-full rounded-lg bg-red-50 px-4 py-3 font-semibold text-red-600 hover:bg-red-100 disabled:opacity-50"
                  >
                    <XCircle size={17} className="mr-2 inline" />
                    Cancel Order
                  </button>
                )}

                {saving && (
                  <p className="text-center text-sm text-slate-400">
                    Saving changes...
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
