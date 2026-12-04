
import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Package,
  RefreshCw,
  X,
  CreditCard,
  Banknote,
  CheckCircle2,
  Receipt,
  Smartphone,
  Building2,
  QrCode,
} from 'lucide-react';
import { supabase } from './supabase';

type Product = {
  id: string;
  sku: string | null;
  name: string;
  category: string | null;
  selling_price: number | string;
  stock: number | string;
  image_url: string | null;
  is_active: boolean;
  track_inventory: boolean;
};

type CartItem = {
  product: Product;
  quantity: number;
};

type POSProps = {
  organizationId: string;
};

type PaymentMethod =
  | 'Cash'
  | 'GCash'
  | 'Maya'
  | 'QR Ph'
  | 'Bank Transfer'
  | 'Card';

type PaymentSettings = {
  gcash_enabled: boolean;
  gcash_qr_url: string | null;
  maya_enabled: boolean;
  maya_qr_url: string | null;
  qrph_enabled: boolean;
  qrph_qr_url: string | null;
  bank_transfer_enabled: boolean;
  bank_name: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
  bank_instructions: string | null;
  card_enabled: boolean;
  card_instructions: string | null;
};

type ReceiptData = {
  transaction_number: string;
  total_amount: number;
  payment_method: string;
  payment_reference: string | null;
};

const currency = (amount: number) =>
  `₱${amount.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const defaultSettings: PaymentSettings = {
  gcash_enabled: false,
  gcash_qr_url: null,
  maya_enabled: false,
  maya_qr_url: null,
  qrph_enabled: false,
  qrph_qr_url: null,
  bank_transfer_enabled: false,
  bank_name: null,
  bank_account_name: null,
  bank_account_number: null,
  bank_instructions: null,
  card_enabled: false,
  card_instructions: null,
};

export default function POS({ organizationId }: POSProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [paymentSettings, setPaymentSettings] =
    useState<PaymentSettings>(defaultSettings);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState('');

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [cashReceived, setCashReceived] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [processing, setProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  // LOAD PRODUCTS
  async function loadProducts() {
    if (!organizationId) {
      setError('Organization ID is missing.');
      setProducts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data, error: queryError } = await supabase
        .from('products')
        .select(
          'id, sku, name, category, selling_price, stock, image_url, is_active, track_inventory'
        )
        .eq('organization_id', organizationId)
        .order('name', { ascending: true });

      if (queryError) throw queryError;

      setProducts(
        (data ?? []).filter(
          (product) => product.is_active === true
        ) as Product[]
      );
    } catch (err: any) {
      console.error('POS product loading error:', err);
      setProducts([]);
      setError(err?.message || 'Unable to load products.');
    } finally {
      setLoading(false);
    }
  }

  // LOAD COMPANY PAYMENT SETTINGS
  async function loadPaymentSettings() {
    if (!organizationId) return;

    setSettingsLoading(true);
    setSettingsError('');

    try {
      const { data, error: queryError } = await supabase
        .from('organization_payment_settings')
        .select(`
          gcash_enabled,
          gcash_qr_url,
          maya_enabled,
          maya_qr_url,
          qrph_enabled,
          qrph_qr_url,
          bank_transfer_enabled,
          bank_name,
          bank_account_name,
          bank_account_number,
          bank_instructions,
          card_enabled,
          card_instructions
        `)
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (queryError) throw queryError;

      setPaymentSettings({
        ...defaultSettings,
        ...(data ?? {}),
      });
    } catch (err: any) {
      console.error('Payment settings loading error:', err);
      setPaymentSettings(defaultSettings);
      setSettingsError(
        err?.message || 'Unable to load company payment settings.'
      );
    } finally {
      setSettingsLoading(false);
    }
  }

  useEffect(() => {
    void loadProducts();
    void loadPaymentSettings();
  }, [organizationId]);

  // AVAILABLE PAYMENT METHODS
  const paymentMethods = useMemo(() => {
    const methods: {
      value: PaymentMethod;
      label: string;
      icon: typeof Banknote;
    }[] = [{ value: 'Cash', label: 'Cash', icon: Banknote }];

    if (paymentSettings.gcash_enabled) {
      methods.push({ value: 'GCash', label: 'GCash', icon: Smartphone });
    }

    if (paymentSettings.maya_enabled) {
      methods.push({ value: 'Maya', label: 'Maya', icon: Smartphone });
    }

    if (paymentSettings.qrph_enabled) {
      methods.push({ value: 'QR Ph', label: 'QR Ph', icon: QrCode });
    }

    if (paymentSettings.bank_transfer_enabled) {
      methods.push({
        value: 'Bank Transfer',
        label: 'Bank Transfer',
        icon: Building2,
      });
    }

    if (paymentSettings.card_enabled) {
      methods.push({ value: 'Card', label: 'Card', icon: CreditCard });
    }

    return methods;
  }, [paymentSettings]);

  // SEARCH
  const filteredProducts = useMemo(() => {
    const term = search.toLowerCase().trim();

    if (!term) return products;

    return products.filter(
      (product) =>
        product.name.toLowerCase().includes(term) ||
        (product.sku ?? '').toLowerCase().includes(term) ||
        (product.category ?? '').toLowerCase().includes(term)
    );
  }, [products, search]);

  // ADD TO CART
  function addToCart(product: Product) {
    const stock = Number(product.stock);
    const trackInventory = product.track_inventory !== false;

    if (trackInventory && stock <= 0) return;

    setCart((current) => {
      const existing = current.find(
        (item) => item.product.id === product.id
      );

      if (existing) {
        if (trackInventory && existing.quantity >= stock) {
          return current;
        }

        return current.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...current, { product, quantity: 1 }];
    });
  }

  // CHANGE QUANTITY
  function changeQuantity(productId: string, change: number) {
    setCart((current) =>
      current
        .map((item) => {
          if (item.product.id !== productId) return item;

          const nextQuantity = item.quantity + change;

          if (nextQuantity <= 0) return null;

          if (
            item.product.track_inventory !== false &&
            nextQuantity > Number(item.product.stock)
          ) {
            return item;
          }

          return { ...item, quantity: nextQuantity };
        })
        .filter((item): item is CartItem => item !== null)
    );
  }

  // REMOVE ITEM
  function removeItem(productId: string) {
    setCart((current) =>
      current.filter((item) => item.product.id !== productId)
    );
  }

  // TOTALS
  const subtotal = cart.reduce(
    (sum, item) =>
      sum + Number(item.product.selling_price) * item.quantity,
    0
  );

  const totalItems = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const receivedAmount = Number(cashReceived || 0);
  const changeAmount = receivedAmount - subtotal;

  // OPEN CHECKOUT
  function openCheckout() {
    if (cart.length === 0) return;

    setPaymentMethod('Cash');
    setCashReceived('');
    setPaymentReference('');
    setCheckoutError('');
    setReceipt(null);
    setCheckoutOpen(true);
  }

  // CHANGE PAYMENT METHOD
  function selectPaymentMethod(method: PaymentMethod) {
    setPaymentMethod(method);
    setPaymentReference('');
    setCashReceived('');
    setCheckoutError('');
  }

  // CHECKOUT VALIDATION
  const referenceRequired = paymentMethod !== 'Cash';

  const canConfirmPayment =
    !processing &&
    cart.length > 0 &&
    (paymentMethod === 'Cash'
      ? cashReceived.trim() !== '' &&
        Number.isFinite(receivedAmount) &&
        receivedAmount >= subtotal
      : paymentReference.trim().length > 0);

  // CONFIRM PAYMENT
  async function confirmPayment() {
    if (processing || cart.length === 0) return;

    if (
      paymentMethod === 'Cash' &&
      (cashReceived.trim() === '' || receivedAmount < subtotal)
    ) {
      setCheckoutError('Insufficient cash received.');
      return;
    }

    if (referenceRequired && paymentReference.trim() === '') {
      setCheckoutError('Payment transaction reference is required.');
      return;
    }

    setProcessing(true);
    setCheckoutError('');

    try {
      const items = cart.map((item) => ({
        product_id: item.product.id,
        quantity: item.quantity,
      }));

      const { data, error: rpcError } = await supabase.rpc(
        'process_pos_checkout',
        {
          p_organization_id: organizationId,
          p_payment_method: paymentMethod,
          p_items: items,
          p_payment_reference: referenceRequired
            ? paymentReference.trim()
            : null,
        }
      );

      if (rpcError) throw rpcError;

      const result = data as {
        success?: boolean;
        transaction_number?: string;
        total_amount?: number | string;
      };

      if (!result?.success || !result.transaction_number) {
        throw new Error('The transaction could not be completed.');
      }

      setReceipt({
        transaction_number: result.transaction_number,
        total_amount: Number(result.total_amount ?? subtotal),
        payment_method: paymentMethod,
        payment_reference: referenceRequired
          ? paymentReference.trim()
          : null,
      });

      setCart([]);
      setCashReceived('');

      await loadProducts();
    } catch (err: any) {
      console.error('POS checkout error:', err);
      setCheckoutError(
        err?.message || 'Unable to complete the transaction.'
      );
    } finally {
      setProcessing(false);
    }
  }

  // CLOSE CHECKOUT
  function closeCheckout() {
    if (processing) return;

    setCheckoutOpen(false);
    setReceipt(null);
    setCheckoutError('');
    setPaymentReference('');
    setCashReceived('');
  }

  // SELECTED PAYMENT DETAILS
  const selectedQr =
    paymentMethod === 'GCash'
      ? paymentSettings.gcash_qr_url
      : paymentMethod === 'Maya'
      ? paymentSettings.maya_qr_url
      : paymentMethod === 'QR Ph'
      ? paymentSettings.qrph_qr_url
      : null;

  const referenceLabel: Record<Exclude<PaymentMethod, 'Cash'>, string> = {
    GCash: 'GCash Reference Number',
    Maya: 'Maya Transaction Number',
    'QR Ph': 'QR Ph Reference Number',
    'Bank Transfer': 'Bank Transaction Reference',
    Card: 'Card Terminal Transaction Number',
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#101D32]">
          Point of Sale
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Select products and add them to your cart.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="space-y-4 xl:col-span-2">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product or SKU..."
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-[#101D32]"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadProducts()}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={loading ? 'animate-spin' : ''}
              />
              Refresh
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <p className="font-semibold">Product Loading Error</p>
              <p className="mt-1">{error}</p>
              <button
                type="button"
                onClick={() => void loadProducts()}
                className="mt-3 font-semibold underline"
              >
                Try Again
              </button>
            </div>
          )}

          {settingsError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <p className="font-semibold">Payment Settings Error</p>
              <p className="mt-1">{settingsError}</p>
              <button
                type="button"
                onClick={() => void loadPaymentSettings()}
                className="mt-3 font-semibold underline"
              >
                Reload Payment Settings
              </button>
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <RefreshCw
                size={30}
                className="mx-auto mb-3 animate-spin text-[#8795A8]"
              />
              <p className="text-sm text-slate-500">
                Loading products...
              </p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Package
                size={36}
                className="mx-auto mb-3 text-slate-300"
              />
              <p className="font-semibold text-slate-700">
                No products found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                No active products are available in your inventory.
              </p>
              <button
                type="button"
                onClick={() => void loadProducts()}
                className="mt-4 rounded-lg bg-[#101D32] px-4 py-2 text-sm font-semibold text-white"
              >
                Reload Products
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((product) => {
                const stock = Number(product.stock);
                const price = Number(product.selling_price);
                const trackInventory =
                  product.track_inventory !== false;
                const outOfStock =
                  trackInventory && stock <= 0;

                return (
                  <button
                    type="button"
                    key={product.id}
                    onClick={() => addToCart(product)}
                    disabled={outOfStock}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition hover:border-[#8795A8] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <div className="flex h-36 items-center justify-center bg-slate-50">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          loading="lazy"
                          className="h-full w-full object-contain"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      ) : (
                        <Package
                          size={42}
                          className="text-slate-300"
                        />
                      )}
                    </div>

                    <div className="space-y-2 p-4">
                      <p className="truncate font-semibold text-[#101D32]">
                        {product.name}
                      </p>

                      <p className="text-xs text-slate-500">
                        {product.sku || 'No SKU'}
                      </p>

                      {product.category && (
                        <p className="text-xs text-slate-400">
                          {product.category}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#101D32]">
                          {currency(price)}
                        </span>

                        <span
                          className={`text-xs ${
                            !trackInventory
                              ? 'text-blue-600'
                              : stock <= 5
                              ? 'text-red-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {trackInventory
                            ? `Stock: ${stock}`
                            : 'Inventory not tracked'}
                        </span>
                      </div>

                      <div
                        className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium text-white ${
                          outOfStock
                            ? 'bg-slate-400'
                            : 'bg-[#101D32]'
                        }`}
                      >
                        <Plus size={16} />
                        {outOfStock ? 'Out of Stock' : 'Add to Cart'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* CURRENT ORDER */}
        <section className="h-fit rounded-2xl border border-slate-200 bg-white p-5 xl:sticky xl:top-5">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart
                size={21}
                className="text-[#101D32]"
              />
              <h2 className="text-lg font-bold text-[#101D32]">
                Current Order
              </h2>
            </div>

            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {totalItems} items
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-8 text-center">
              <ShoppingCart
                size={32}
                className="mx-auto mb-2 text-slate-300"
              />
              <p className="text-sm text-slate-500">
                Your cart is empty.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Select a product to get started.
              </p>
            </div>
          ) : (
            <div className="max-h-[420px] space-y-4 overflow-y-auto">
              {cart.map((item) => (
                <div
                  key={item.product.id}
                  className="border-b border-slate-100 pb-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {item.product.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {currency(Number(item.product.selling_price))} each
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(item.product.id)}
                      className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                      title="Remove item"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          changeQuantity(item.product.id, -1)
                        }
                        className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                      >
                        <Minus size={14} />
                      </button>

                      <span className="min-w-5 text-center text-sm font-semibold">
                        {item.quantity}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          changeQuantity(item.product.id, 1)
                        }
                        disabled={
                          item.product.track_inventory !== false &&
                          item.quantity >= Number(item.product.stock)
                        }
                        className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <Plus size={14} />
                      </button>
                    </div>

                    <span className="text-sm font-bold text-[#101D32]">
                      {currency(
                        Number(item.product.selling_price) *
                          item.quantity
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TOTALS */}
          <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">
            <div className="flex justify-between text-sm text-slate-500">
              <span>Subtotal</span>
              <span>{currency(subtotal)}</span>
            </div>

            <div className="flex justify-between text-lg font-bold text-[#101D32]">
              <span>Total</span>
              <span>{currency(subtotal)}</span>
            </div>

            <button
              type="button"
              disabled={cart.length === 0 || settingsLoading}
              onClick={openCheckout}
              className="w-full rounded-xl bg-[#101D32] py-3 font-semibold text-white transition hover:bg-[#1b3151] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {settingsLoading
                ? 'Loading Payment Options...'
                : 'Proceed to Checkout'}
            </button>

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => setCart([])}
              className="w-full rounded-xl border border-slate-200 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              Clear Cart
            </button>
          </div>
        </section>
      </div>

      {/* CHECKOUT MODAL */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-slate-100 p-2.5 text-[#101D32]">
                  {receipt ? (
                    <CheckCircle2 size={22} />
                  ) : (
                    <CreditCard size={22} />
                  )}
                </div>

                <div>
                  <h2 className="font-bold text-[#101D32]">
                    {receipt
                      ? 'Payment Successful'
                      : 'Checkout'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    TwinTech Digital Point of Sale
                  </p>
                </div>
              </div>

              {!processing && (
                <button
                  type="button"
                  onClick={closeCheckout}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={20} />
                </button>
              )}
            </div>

            <div className="space-y-5 p-6">
              {receipt ? (
                <div className="space-y-5 text-center">
                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-green-50 text-green-600">
                    <CheckCircle2 size={44} />
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-[#101D32]">
                      Transaction Completed!
                    </h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Your sale has been saved successfully.
                    </p>
                  </div>

                  <div className="space-y-3 rounded-xl bg-slate-50 p-5 text-left">
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <Receipt size={17} />
                      Transaction Number
                    </div>

                    <p className="break-all text-lg font-bold text-[#101D32]">
                      {receipt.transaction_number}
                    </p>

                    <div className="border-t border-slate-200 pt-3">
                      <div className="flex justify-between text-sm text-slate-500">
                        <span>Payment Method</span>
                        <span className="font-semibold text-slate-800">
                          {receipt.payment_method}
                        </span>
                      </div>

                      {receipt.payment_reference && (
                        <div className="mt-3">
                          <p className="text-xs text-slate-500">
                            Payment Reference Number
                          </p>
                          <p className="mt-1 break-all text-sm font-semibold text-slate-800">
                            {receipt.payment_reference}
                          </p>
                        </div>
                      )}

                      <div className="mt-3 flex justify-between text-lg font-bold text-[#101D32]">
                        <span>Total Paid</span>
                        <span>
                          {currency(receipt.total_amount)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={closeCheckout}
                    className="w-full rounded-xl bg-[#101D32] py-3 font-semibold text-white hover:bg-[#1b3151]"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  <div className="rounded-xl bg-[#101D32] p-5 text-white">
                    <p className="text-sm text-slate-300">
                      Amount to Pay
                    </p>
                    <p className="mt-1 text-3xl font-bold">
                      {currency(subtotal)}
                    </p>
                    <p className="mt-2 text-xs text-slate-300">
                      {totalItems} items in this transaction
                    </p>
                  </div>

                  {/* PAYMENT METHOD */}
                  <div>
                    <label className="mb-3 block text-sm font-semibold text-slate-700">
                      Select Payment Method
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      {paymentMethods.map((method) => {
                        const Icon = method.icon;
                        const selected =
                          paymentMethod === method.value;

                        return (
                          <button
                            type="button"
                            key={method.value}
                            onClick={() =>
                              selectPaymentMethod(method.value)
                            }
                            className={`flex items-center gap-3 rounded-xl border p-4 text-sm font-semibold transition ${
                              selected
                                ? 'border-[#101D32] bg-slate-100 text-[#101D32] ring-1 ring-[#101D32]'
                                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Icon size={20} />
                            {method.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* CASH INPUT */}
                  {paymentMethod === 'Cash' && (
                    <div className="space-y-3">
                      <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-700">
                          Cash Received
                        </label>

                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={cashReceived}
                          onChange={(e) => {
                            setCashReceived(e.target.value);
                            setCheckoutError('');
                          }}
                          placeholder="Enter amount received"
                          className="w-full rounded-xl border border-slate-200 px-4 py-3 text-lg font-semibold text-[#101D32] outline-none focus:border-[#101D32]"
                        />
                      </div>

                      <div className="flex justify-between rounded-xl bg-slate-50 p-4">
                        <span className="text-sm text-slate-500">
                          Change
                        </span>

                        <span
                          className={`text-lg font-bold ${
                            changeAmount < 0
                              ? 'text-red-600'
                              : 'text-green-600'
                          }`}
                        >
                          {currency(Math.max(0, changeAmount))}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* QR PAYMENT */}
                  {selectedQr && (
                    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                      <p className="text-sm font-semibold text-slate-700">
                        Scan this company QR code
                      </p>

                      <div className="flex justify-center rounded-xl bg-slate-50 p-3">
                        <img
                          src={selectedQr}
                          alt={`${paymentMethod} Payment QR`}
                          className="max-h-64 max-w-full object-contain"
                        />
                      </div>

                      <p className="text-center text-xs text-slate-500">
                        Ask the customer to scan and pay the exact amount.
                      </p>
                    </div>
                  )}

                  {['GCash', 'Maya', 'QR Ph'].includes(paymentMethod) &&
                    !selectedQr && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                        No QR image is configured for this payment method.
                        Please update Company Payment Settings.
                      </div>
                    )}

                  {/* BANK TRANSFER */}
                  {paymentMethod === 'Bank Transfer' && (
                    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                      <div className="flex items-center gap-2 font-semibold text-[#101D32]">
                        <Building2 size={19} />
                        Bank Transfer Details
                      </div>

                      <div className="space-y-2 text-sm">
                        <div>
                          <p className="text-xs text-slate-500">
                            Bank Name
                          </p>
                          <p className="font-semibold text-slate-800">
                            {paymentSettings.bank_name || 'Not configured'}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            Account Name
                          </p>
                          <p className="font-semibold text-slate-800">
                            {paymentSettings.bank_account_name ||
                              'Not configured'}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            Account Number
                          </p>
                          <p className="break-all font-semibold text-slate-800">
                            {paymentSettings.bank_account_number ||
                              'Not configured'}
                          </p>
                        </div>

                        {paymentSettings.bank_instructions && (
                          <div className="border-t border-slate-100 pt-3">
                            <p className="text-xs text-slate-500">
                              Instructions
                            </p>
                            <p className="whitespace-pre-wrap text-slate-700">
                              {paymentSettings.bank_instructions}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* CARD DETAILS */}
                  {paymentMethod === 'Card' && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="mb-2 flex items-center gap-2 font-semibold text-[#101D32]">
                        <CreditCard size={19} />
                        Card Payment Instructions
                      </div>
                      <p className="whitespace-pre-wrap text-sm text-slate-600">
                        {paymentSettings.card_instructions ||
                          'Process the payment using the company card terminal. Confirm that the terminal approved the transaction before proceeding.'}
                      </p>
                    </div>
                  )}

                  {/* PAYMENT REFERENCE */}
                  {referenceRequired && (
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-slate-700">
                        {referenceLabel[paymentMethod]}
                        <span className="ml-1 text-red-500">*</span>
                      </label>

                      <input
                        type="text"
                        value={paymentReference}
                        onChange={(e) => {
                          setPaymentReference(e.target.value);
                          setCheckoutError('');
                        }}
                        placeholder="Enter payment transaction/reference number"
                        required
                        className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-[#101D32]"
                      />

                      <p className="text-xs text-slate-500">
                        Enter the reference number shown on the customer's
                        successful payment transaction.
                      </p>
                    </div>
                  )}

                  {paymentMethod !== 'Cash' && (
                    <div className="rounded-xl bg-blue-50 p-4 text-sm text-blue-800">
                      Verify the customer's payment using the authorized
                      payment app, bank account, or card terminal before
                      confirming this sale. Entering a reference number alone
                      does not verify payment.
                    </div>
                  )}

                  {checkoutError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      {checkoutError}
                    </div>
                  )}

                  <div className="flex gap-3 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      disabled={processing}
                      onClick={closeCheckout}
                      className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      disabled={!canConfirmPayment}
                      onClick={() => void confirmPayment()}
                      className="flex-1 rounded-xl bg-[#101D32] py-3 text-sm font-semibold text-white hover:bg-[#1b3151] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {processing ? (
                        <span className="flex items-center justify-center gap-2">
                          <RefreshCw
                            size={16}
                            className="animate-spin"
                          />
                          Processing...
                        </span>
                      ) : (
                        'Confirm Payment'
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
