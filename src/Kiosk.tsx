import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Store,
} from 'lucide-react';
import { supabase } from './supabase';

type Product = {
  id: string;
  name: string;
  category: string | null;
  selling_price: number;
  image_url: string | null;
  stock: number;
};

type CartItem = Product & {
  quantity: number;
};

type Props = {
  companyCode: string;
};

const PAYMENT_METHODS = [
  'Cash',
  'GCash',
  'Maya',
  'QR Ph',
  'Bank Transfer',
  'Card',
];

const money = (value: number) =>
  `₱${Number(value || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function Kiosk({ companyCode }: Props) {
  const [companyName, setCompanyName] = useState('NEXO Store');
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [customerName, setCustomerName] = useState('');
  const [customerContact, setCustomerContact] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [orderTotal, setOrderTotal] = useState(0);

  useEffect(() => {
    async function loadCatalog() {
      setLoading(true);
      setError('');

      try {
        const { data, error } = await supabase.functions.invoke(
          'get-kiosk-catalog',
          {
            body: { company_code: companyCode },
          }
        );

        if (error) throw error;
        if (!data?.success) {
          throw new Error(data?.error || 'Unable to load store.');
        }

        setCompanyName(data.company?.name || 'NEXO Store');
        setProducts(data.products || []);
      } catch (err: any) {
        console.error('Kiosk catalog error:', err);
        setError(err.message || 'Unable to load products.');
      } finally {
        setLoading(false);
      }
    }

    if (companyCode) {
      void loadCatalog();
    } else {
      setError('Missing company code.');
      setLoading(false);
    }
  }, [companyCode]);

  const categories = useMemo(() => {
    const values = Array.from(
      new Set(products.map((p) => p.category?.trim()).filter(Boolean))
    ) as string[];

    return ['All', ...values];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory =
        category === 'All' || product.category === category;

      const matchesSearch = product.name
        .toLowerCase()
        .includes(search.toLowerCase());

      return matchesCategory && matchesSearch;
    });
  }, [products, category, search]);

  const subtotal = cart.reduce(
    (sum, item) => sum + Number(item.selling_price) * item.quantity,
    0
  );

  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  function addToCart(product: Product) {
    if (Number(product.stock) <= 0) return;

    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);

      if (existing) {
        if (existing.quantity >= Number(product.stock)) return current;

        return current.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...current, { ...product, quantity: 1 }];
    });
  }

  function changeQuantity(productId: string, change: number) {
    setCart((current) =>
      current
        .map((item) => {
          if (item.id !== productId) return item;

          const next = item.quantity + change;

          if (next <= 0) return null;

          return {
            ...item,
            quantity: Math.min(next, Number(item.stock)),
          };
        })
        .filter((item): item is CartItem => item !== null)
    );
  }

  function removeItem(productId: string) {
    setCart((current) => current.filter((item) => item.id !== productId));
  }

  async function submitOrder() {
    if (!cart.length) {
      setError('Please add at least one item.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const { data, error } = await supabase.functions.invoke(
        'submit-kiosk-order',
        {
          body: {
            company_code: companyCode,
            items: cart.map((item) => ({
              product_id: item.id,
              quantity: item.quantity,
            })),
            customer_name: customerName.trim() || null,
            customer_contact: customerContact.trim() || null,
            payment_method: paymentMethod,
          },
        }
      );

      if (error) throw error;

      if (!data?.success || !data?.order_number) {
        throw new Error(data?.error || 'Unable to submit order.');
      }

      setOrderNumber(data.order_number);
      setOrderTotal(Number(data.total_amount || subtotal));
      setCart([]);
    } catch (err: any) {
      console.error('Kiosk order error:', err);
      setError(
        err.message || 'Order could not be submitted. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (orderNumber) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-5">
        <div className="w-full max-w-lg rounded-3xl bg-white p-8 text-center shadow-xl">
          <CheckCircle2 size={68} className="mx-auto mb-5 text-green-500" />

          <h1 className="text-3xl font-black text-[#101D32]">
            Order Received!
          </h1>

          <p className="mt-2 text-slate-500">
            Please wait for staff confirmation.
          </p>

          <div className="my-7 rounded-2xl bg-slate-100 p-6">
            <p className="text-sm font-semibold text-slate-500">
              YOUR ORDER NUMBER
            </p>
            <p className="mt-2 break-all text-2xl font-black text-[#101D32]">
              {orderNumber}
            </p>
            <p className="mt-4 text-sm text-slate-500">Order total</p>
            <p className="text-2xl font-bold text-[#101D32]">
              {money(orderTotal)}
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            Payment status: Unpaid
            <br />
            Your order is pending staff confirmation. Please proceed to the
            counter if you selected a payment method that needs verification.
          </div>

          <button
            onClick={() => {
              setOrderNumber('');
              setOrderTotal(0);
              setCustomerName('');
              setCustomerContact('');
              setPaymentMethod('Cash');
              setCategory('All');
              setSearch('');
            }}
            className="mt-7 w-full rounded-xl bg-[#101D32] py-4 font-bold text-white hover:bg-slate-700"
          >
            Start New Order
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="text-center">
          <Loader2
            className="mx-auto mb-3 animate-spin text-[#101D32]"
            size={40}
          />
          <p className="font-semibold text-slate-600">
            Loading {companyName}...
          </p>
        </div>
      </div>
    );
  }

  if (error && products.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-5">
        <div className="max-w-md rounded-2xl bg-white p-8 text-center shadow">
          <Store size={45} className="mx-auto mb-4 text-slate-400" />
          <h2 className="text-xl font-bold text-[#101D32]">
            Store Unavailable
          </h2>
          <p className="mt-3 text-sm text-red-600">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-[#101D32] px-5 py-4 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#101D32]">
            <Store size={25} />
          </div>
          <div>
            <h1 className="text-lg font-black">{companyName}</h1>
            <p className="text-xs text-slate-300">Self-Service Ordering</p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2">
          <ShoppingCart size={20} />
          <span className="font-bold">{itemCount}</span>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1600px] gap-5 p-4 lg:grid-cols-[190px_minmax(0,1fr)_350px] lg:p-6">
        <aside className="space-y-2">
          <h2 className="mb-3 px-2 text-sm font-black uppercase tracking-wider text-slate-500">
            Categories
          </h2>

          {categories.map((item) => (
            <button
              key={item}
              onClick={() => setCategory(item)}
              className={`w-full rounded-xl px-4 py-3 text-left text-sm font-bold transition ${
                category === item
                  ? 'bg-[#101D32] text-white shadow'
                  : 'bg-white text-slate-600 hover:bg-slate-200'
              }`}
            >
              {item}
            </button>
          ))}
        </aside>

        <section className="min-w-0">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-black text-[#101D32]">
                Our Products
              </h2>
              <p className="text-sm text-slate-500">
                Select your items to start ordering.
              </p>
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products..."
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 outline-none focus:border-slate-400"
              />
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl bg-white p-12 text-center text-slate-500">
              No products found.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {filteredProducts.map((product) => {
                const outOfStock = Number(product.stock) <= 0;

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => addToCart(product)}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-1 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <div className="flex aspect-[4/3] items-center justify-center bg-slate-100">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <PackagePlaceholder />
                      )}
                    </div>

                    <div className="p-3">
                      <p className="line-clamp-2 min-h-10 font-bold text-[#101D32]">
                        {product.name}
                      </p>
                      <p className="mt-1 text-lg font-black text-[#101D32]">
                        {money(Number(product.selling_price))}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {outOfStock
                          ? 'Out of stock'
                          : `Available: ${product.stock}`}
                      </p>
                      <div className="mt-3 flex items-center justify-center gap-2 rounded-lg bg-[#101D32] py-2 text-sm font-bold text-white">
                        <Plus size={16} /> Add to Order
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-24">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-black text-[#101D32]">Your Order</h2>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">
              {itemCount} items
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="rounded-xl bg-slate-50 py-10 text-center">
              <ShoppingCart size={35} className="mx-auto mb-3 text-slate-300" />
              <p className="text-sm text-slate-500">Your cart is empty.</p>
              <p className="mt-1 text-xs text-slate-400">
                Add products to begin.
              </p>
            </div>
          ) : (
            <div className="max-h-64 space-y-3 overflow-y-auto">
              {cart.map((item) => (
                <div key={item.id} className="border-b border-slate-100 pb-3">
                  <div className="flex justify-between gap-2">
                    <p className="text-sm font-bold text-[#101D32]">
                      {item.name}
                    </p>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-red-500"
                      title="Remove item"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-sm text-slate-500">
                      {money(Number(item.selling_price) * item.quantity)}
                    </p>

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => changeQuantity(item.id, -1)}
                        className="rounded-lg bg-slate-100 p-1.5"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="text-sm font-bold">{item.quantity}</span>
                      <button
                        onClick={() => changeQuantity(item.id, 1)}
                        disabled={item.quantity >= Number(item.stock)}
                        className="rounded-lg bg-slate-100 p-1.5 disabled:opacity-40"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="my-4 border-t border-dashed border-slate-300 pt-4">
            <div className="flex justify-between text-lg font-black text-[#101D32]">
              <span>Total</span>
              <span>{money(subtotal)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Customer Name (Optional)
              </label>
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                maxLength={100}
                placeholder="Your name"
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-slate-400"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Contact Number (Optional)
              </label>
              <input
                value={customerContact}
                onChange={(e) => setCustomerContact(e.target.value)}
                maxLength={40}
                placeholder="09XX XXX XXXX"
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-slate-400"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none"
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-600">
              {error}
            </div>
          )}

          <button
            onClick={submitOrder}
            disabled={submitting || cart.length === 0}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-green-600 py-4 font-black text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <ShoppingCart size={18} />
                Place Order
              </>
            )}
          </button>

          <p className="mt-3 text-center text-[11px] text-slate-400">
            Payment will be confirmed by staff.
          </p>
        </aside>
      </div>
    </div>
  );
}

function PackagePlaceholder() {
  return (
    <div className="flex flex-col items-center gap-2 text-slate-300">
      <Store size={38} />
      <span className="text-xs">No product image</span>
    </div>
  );
}
