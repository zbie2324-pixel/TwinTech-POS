import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, ChangeEvent } from 'react';
import {
  Search,
  Plus,
  Package,
  AlertTriangle,
  Upload,
  X,
  ArrowDownToLine,
  History,
  Percent,
  Settings2,
  Loader2,
  Pencil,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import { supabase } from './supabase';
import { useNexoPopup } from './NexoPopup';

type Product = {
  id: string;
  organization_id: string;
  sku: string;
  name: string;
  category: string;
  cost: number;
  markup: number;
  selling_price: number;
  stock: number;
  reorder_level: number;
  track_inventory: boolean;
  image_url: string | null;
  supplier?: string | null;
  is_active: boolean;
  created_at?: string;
};

type Movement = {
  id: string;
  organization_id: string;
  product_id: string;
  movement_type: string;
  quantity: number;
  unit_cost: number;
  supplier: string | null;
  reference: string | null;
  movement_date: string;
  received_by: string | null;
  remarks: string | null;
  created_at?: string;
};

type Supplier = {
  id: string;
  supplier_name: string;
  is_active: boolean;
};

type Props = { organizationId: string };

type ProductForm = {
  sku: string;
  name: string;
  category: string;
  supplier: string;
  cost: string;
  markup: string;
  stock: string;
  reorderLevel: string;
  trackInventory: boolean;
  image: string;
};

type StockForm = {
  quantity: string;
  cost: string;
  supplier: string;
  reference: string;
  date: string;
  receivedBy: string;
  remarks: string;
};

const emptyProductForm: ProductForm = {
  sku: '',
  name: '',
  category: '',
  supplier: '',
  cost: '',
  markup: '30',
  stock: '0',
  reorderLevel: '5',
  trackInventory: true,
  image: '',
};

const today = new Date().toISOString().slice(0, 10);

const emptyStockForm: StockForm = {
  quantity: '',
  cost: '',
  supplier: '',
  reference: '',
  date: today,
  receivedBy: '',
  remarks: '',
};

function calculateSellingPrice(cost: number, markup: number) {
  return Math.round((cost * (1 + markup / 100) + Number.EPSILON) * 100) / 100;
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
  }).format(Number(value || 0));
}

export default function Products({ organizationId }: Props) {
  const { showPopup } = useNexoPopup();

  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [defaultMarkup, setDefaultMarkup] = useState(30);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [showProductForm, setShowProductForm] = useState(false);
  const [showStockForm, setShowStockForm] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState<ProductForm>(emptyProductForm);
  const [stockForm, setStockForm] = useState<StockForm>(emptyStockForm);
  const [imagePreview, setImagePreview] = useState('');

  const sellingPricePreview = useMemo(
    () =>
      calculateSellingPrice(
        Number(productForm.cost || 0),
        Number(productForm.markup || 0)
      ),
    [productForm.cost, productForm.markup]
  );

  const filteredProducts = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return products;

    return products.filter((product) =>
      [product.sku, product.name, product.category, product.supplier || ''].some(
        (value) => String(value || '').toLowerCase().includes(keyword)
      )
    );
  }, [products, search]);

  // Non-inventory products are excluded from stock alerts and inventory valuation.
  const lowStockCount = products.filter(
    (product) =>
      product.track_inventory !== false &&
      Number(product.stock) <= Number(product.reorder_level)
  ).length;

  const totalInventoryValue = products.reduce(
    (total, product) =>
      total +
      (product.track_inventory !== false
        ? Number(product.stock || 0) * Number(product.cost || 0)
        : 0),
    0
  );

  // =====================================
  // SUPPLIER REGISTRATION
  // =====================================

  async function saveOrFindSupplier(name: string) {
    const supplierName = name.trim();
    if (!supplierName) return null;

    const { data: existing, error: searchError } = await supabase
      .from('suppliers')
      .select('id, supplier_name, is_active')
      .eq('organization_id', organizationId)
      .ilike('supplier_name', supplierName)
      .limit(1)
      .maybeSingle();

    if (searchError) throw searchError;

    if (existing) {
      if (!existing.is_active) {
        const { error } = await supabase
          .from('suppliers')
          .update({ is_active: true })
          .eq('id', existing.id)
          .eq('organization_id', organizationId);
        if (error) throw error;
      }

      const activeSupplier = { ...existing, is_active: true };
      setSuppliers((previous) =>
        [...previous.filter((supplier) => supplier.id !== existing.id), activeSupplier]
          .sort((a, b) => a.supplier_name.localeCompare(b.supplier_name))
      );
      return activeSupplier;
    }

    const { data: newSupplier, error: insertError } = await supabase
      .from('suppliers')
      .insert({
        organization_id: organizationId,
        supplier_name: supplierName,
        is_active: true,
      })
      .select('id, supplier_name, is_active')
      .single();

    if (insertError) throw insertError;

    setSuppliers((previous) =>
      [...previous, newSupplier].sort((a, b) =>
        a.supplier_name.localeCompare(b.supplier_name)
      )
    );
    return newSupplier;
  }

  // =====================================
  // LOAD PRODUCTS, MOVEMENTS, SETTINGS,
  // AND SUPPLIERS
  // =====================================

  async function loadData() {
    setLoading(true);
    try {
      const [productResult, movementResult, settingsResult, supplierResult] =
        await Promise.all([
          supabase
            .from('products')
            .select('*')
            .eq('organization_id', organizationId)
            .eq('is_active', true)
            .order('name', { ascending: true }),
          supabase
            .from('inventory_movements')
            .select('*')
            .eq('organization_id', organizationId)
            .order('created_at', { ascending: false })
            .limit(100),
          supabase
            .from('organization_settings')
            .select('default_markup')
            .eq('organization_id', organizationId)
            .maybeSingle(),
          supabase
            .from('suppliers')
            .select('id, supplier_name, is_active')
            .eq('organization_id', organizationId)
            .eq('is_active', true)
            .order('supplier_name', { ascending: true }),
        ]);

      if (productResult.error) throw productResult.error;
      if (movementResult.error) throw movementResult.error;
      if (supplierResult.error) throw supplierResult.error;

      // Legacy rows without the column value are treated as inventory-tracked.
      setProducts(
        ((productResult.data || []) as Product[]).map((product) => ({
          ...product,
          track_inventory: product.track_inventory !== false,
        }))
      );
      setMovements((movementResult.data || []) as Movement[]);
      setSuppliers((supplierResult.data || []) as Supplier[]);

      if (settingsResult.error) {
        console.error('Settings loading error:', settingsResult.error);
      } else if (settingsResult.data) {
        setDefaultMarkup(Number(settingsResult.data.default_markup ?? 30));
      }
    } catch (error) {
      console.error('Products loading error:', error);
      showPopup({
        title: 'Unable to Load Products',
        message:
          error instanceof Error
            ? error.message
            : 'Please check your Supabase connection and try again.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (organizationId) void loadData();
  }, [organizationId]);

  // =====================================
  // PRODUCT FORMS
  // =====================================

  function openAddProduct() {
    setEditingProduct(null);
    setProductForm({
      ...emptyProductForm,
      markup: String(defaultMarkup),
      trackInventory: true,
    });
    setImagePreview('');
    setShowProductForm(true);
  }

  function openEditProduct(product: Product) {
    setEditingProduct(product);
    setProductForm({
      sku: product.sku,
      name: product.name,
      category: product.category || '',
      supplier: product.supplier || '',
      cost: String(product.cost),
      markup: String(product.markup),
      stock: String(product.stock),
      reorderLevel: String(product.reorder_level),
      trackInventory: product.track_inventory !== false,
      image: product.image_url || '',
    });
    setImagePreview(product.image_url || '');
    setShowProductForm(true);
  }

  function handleProductInput(
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    const { name, value } = event.target;
    setProductForm((previous) => ({ ...previous, [name]: value }));
  }

  function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showPopup({
        title: 'Invalid File',
        message: 'Please select an image file.',
        type: 'warning',
      });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      showPopup({
        title: 'Image Too Large',
        message: 'Please choose an image that is 2 MB or smaller.',
        type: 'warning',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setImagePreview(result);
      setProductForm((previous) => ({ ...previous, image: result }));
    };
    reader.onerror = () =>
      showPopup({
        title: 'Upload Failed',
        message: 'Unable to read the selected image.',
        type: 'error',
      });
    reader.readAsDataURL(file);
    event.target.value = '';
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const sku = productForm.sku.trim();
    const name = productForm.name.trim();
    const supplierName = productForm.supplier.trim();
    const cost = Number(productForm.cost);
    const markup = Number(productForm.markup);
    const stock = Number(productForm.stock || 0);
    const reorderLevel = Number(productForm.reorderLevel || 0);

    if (!sku || !name) {
      showPopup({
        title: 'Required Fields',
        message: 'Please enter the product SKU and product name.',
        type: 'warning',
      });
      return;
    }

    if (
      !Number.isFinite(cost) ||
      !Number.isFinite(markup) ||
      !Number.isFinite(stock) ||
      !Number.isFinite(reorderLevel) ||
      cost < 0 ||
      markup < 0 ||
      stock < 0 ||
      reorderLevel < 0
    ) {
      showPopup({
        title: 'Invalid Values',
        message: 'Please check the cost, markup, stock, and reorder level.',
        type: 'warning',
      });
      return;
    }

    const sellingPrice = calculateSellingPrice(cost, markup);
    setSaving(true);

    try {
      if (supplierName) await saveOrFindSupplier(supplierName);

      const productData = {
        organization_id: organizationId,
        sku,
        name,
        category: productForm.category.trim(),
        supplier: supplierName || null,
        cost,
        markup,
        selling_price: sellingPrice,
        // Keep the existing stock value even if tracking is switched off.
        stock,
        reorder_level: reorderLevel,
        track_inventory: productForm.trackInventory,
        image_url: productForm.image || null,
        is_active: true,
        updated_at: new Date().toISOString(),
      };

      if (editingProduct) {
        const { error } = await supabase
          .from('products')
          .update(productData)
          .eq('id', editingProduct.id)
          .eq('organization_id', organizationId);
        if (error) throw error;

        showPopup({
          title: 'Product Updated',
          message: `${name} has been successfully updated.`,
          type: 'success',
        });
      } else {
        const { error } = await supabase.from('products').insert(productData);
        if (error) throw error;

        showPopup({
          title: 'Product Added',
          message: `${name} has been saved to your product catalog.${
            supplierName ? ` Supplier: ${supplierName}.` : ''
          }`,
          type: 'success',
        });
      }

      setShowProductForm(false);
      setEditingProduct(null);
      setProductForm(emptyProductForm);
      setImagePreview('');
      await loadData();
    } catch (error) {
      console.error('Save product error:', error);
      showPopup({
        title: 'Unable to Save Product',
        message:
          error instanceof Error
            ? error.message
            : 'Please check the product details and try again.',
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  // =====================================
  // STOCK RECEIVING
  // =====================================

  function openStockForm(product: Product) {
    if (product.track_inventory === false) return;
    setSelectedProduct(product);
    setStockForm({ ...emptyStockForm, cost: String(product.cost) });
    setShowStockForm(true);
  }

  async function saveStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProduct) return;

    if (selectedProduct.track_inventory === false) {
      showPopup({
        title: 'Inventory Tracking Disabled',
        message: 'Stock receiving is unavailable for this product.',
        type: 'warning',
      });
      setShowStockForm(false);
      return;
    }

    const quantity = Number(stockForm.quantity);
    const unitCost = Number(stockForm.cost);
    const supplierName = stockForm.supplier.trim();

    if (!Number.isFinite(quantity) || quantity <= 0) {
      showPopup({
        title: 'Invalid Quantity',
        message: 'Please enter a quantity greater than zero.',
        type: 'warning',
      });
      return;
    }

    if (!Number.isFinite(unitCost) || unitCost < 0) {
      showPopup({
        title: 'Invalid Cost',
        message: 'Please enter a valid unit cost.',
        type: 'warning',
      });
      return;
    }

    setSaving(true);
    try {
      if (supplierName) await saveOrFindSupplier(supplierName);

      const newStock = Number(selectedProduct.stock) + quantity;
      const { error: productError } = await supabase
        .from('products')
        .update({
          stock: newStock,
          cost: unitCost,
          selling_price: calculateSellingPrice(
            unitCost,
            Number(selectedProduct.markup)
          ),
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedProduct.id)
        .eq('organization_id', organizationId);

      if (productError) throw productError;

      const { error: movementError } = await supabase
        .from('inventory_movements')
        .insert({
          organization_id: organizationId,
          product_id: selectedProduct.id,
          movement_type: 'STOCK IN',
          quantity,
          unit_cost: unitCost,
          supplier: supplierName || null,
          reference: stockForm.reference.trim() || null,
          movement_date: stockForm.date || today,
          received_by: stockForm.receivedBy.trim() || null,
          remarks: stockForm.remarks.trim() || null,
        });

      if (movementError) {
        throw new Error(
          `Stock was updated, but the inventory history could not be saved: ${movementError.message}`
        );
      }

      setShowStockForm(false);
      setSelectedProduct(null);
      setStockForm(emptyStockForm);
      showPopup({
        title: 'Stock Received',
        message: `${quantity} units of ${selectedProduct.name} have been added to inventory.${
          supplierName ? ` Supplier: ${supplierName}.` : ''
        }`,
        type: 'success',
      });
      await loadData();
    } catch (error) {
      console.error('Stock receiving error:', error);
      showPopup({
        title: 'Stock Receiving Error',
        message:
          error instanceof Error
            ? error.message
            : 'Unable to save the stock receiving transaction.',
        type: 'error',
      });
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  // =====================================
  // PRICING SETTINGS
  // =====================================

  async function saveMarkupSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!Number.isFinite(defaultMarkup) || defaultMarkup < 0) {
      showPopup({
        title: 'Invalid Markup',
        message: 'Please enter a valid markup percentage.',
        type: 'warning',
      });
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.from('organization_settings').upsert(
        {
          organization_id: organizationId,
          default_markup: defaultMarkup,
          currency: 'PHP',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id' }
      );
      if (error) throw error;

      showPopup({
        title: 'Settings Saved',
        message: `Your default markup is now ${defaultMarkup}%.`,
        type: 'success',
      });
      setShowSettings(false);
    } catch (error) {
      console.error('Markup settings error:', error);
      showPopup({
        title: 'Unable to Save Settings',
        message: error instanceof Error ? error.message : 'Please try again.',
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  // =====================================
  // MAIN UI
  // =====================================

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101D32]">
            Products & Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your product catalog, pricing, and stock levels.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowSettings(true)}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            <Settings2 size={17} /> Pricing Settings
          </button>
          <button
            onClick={() => setShowHistory(true)}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            <History size={17} /> Stock History
          </button>
          <button
            onClick={openAddProduct}
            className="flex items-center gap-2 rounded-xl bg-[#101D32] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 transition hover:bg-[#243b5c]"
          >
            <Plus size={18} /> Add Product
          </button>
        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Total Products</p>
              <p className="mt-2 text-2xl font-bold text-[#101D32]">{products.length}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Package size={22} />
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Low Stock Items</p>
              <p className="mt-2 text-2xl font-bold text-amber-600">{lowStockCount}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle size={22} />
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Inventory Cost Value</p>
              <p className="mt-2 text-2xl font-bold text-[#101D32]">
                {formatMoney(totalInventoryValue)}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Package size={22} />
            </div>
          </div>
        </div>
      </div>

      {/* PRODUCT TABLE */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-bold text-[#101D32]">Product Catalog</h2>
            <p className="mt-1 text-xs text-slate-400">
              Your organization's registered products
            </p>
          </div>
          <div className="flex gap-2">
            <div className="relative w-full sm:w-64">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search SKU or product..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
              />
            </div>
            <button
              onClick={loadData}
              disabled={loading}
              title="Refresh products"
              className="rounded-xl border border-slate-200 px-3 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 size={28} className="animate-spin text-[#101D32]" />
            <p className="text-sm">Loading products...</p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Package size={26} />
            </div>
            <h3 className="font-semibold text-[#101D32]">
              {search ? 'No matching products' : 'No products yet'}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-400">
              {search
                ? 'Try another product name or SKU.'
                : 'Add your first product to start building your catalog.'}
            </p>
            {!search && (
              <button
                onClick={openAddProduct}
                className="mt-4 flex items-center gap-2 rounded-xl bg-[#101D32] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#243b5c]"
              >
                <Plus size={17} /> Add First Product
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Product</th>
                  <th className="px-4 py-4 font-semibold">SKU</th>
                  <th className="px-4 py-4 font-semibold">Cost</th>
                  <th className="px-4 py-4 font-semibold">Markup</th>
                  <th className="px-4 py-4 font-semibold">Selling Price</th>
                  <th className="px-4 py-4 font-semibold">Stock</th>
                  <th className="px-5 py-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((product) => {
                  const inventoryTracked = product.track_inventory !== false;
                  const isLowStock =
                    inventoryTracked &&
                    Number(product.stock) <= Number(product.reorder_level);

                  return (
                    <tr key={product.id} className="transition hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-400">
                            {product.image_url ? (
                              <img
                                src={product.image_url}
                                alt={product.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <ImageIcon size={19} />
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-[#101D32]">{product.name}</p>
                            <p className="mt-0.5 text-xs text-slate-400">
                              {product.category || 'Uncategorized'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-600">{product.sku}</td>
                      <td className="px-4 py-4 text-sm text-slate-600">
                        {formatMoney(product.cost)}
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-600">{product.markup}%</td>
                      <td className="px-4 py-4 text-sm font-bold text-[#101D32]">
                        {formatMoney(product.selling_price)}
                      </td>
                      <td className="px-4 py-4">
                        {inventoryTracked ? (
                          <>
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-semibold ${
                                  isLowStock ? 'text-amber-600' : 'text-slate-700'
                                }`}
                              >
                                {product.stock}
                              </span>
                              {isLowStock && (
                                <span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">
                                  LOW
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              Reorder at {product.reorder_level}
                            </p>
                          </>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">
                            Not tracked
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          {inventoryTracked && (
                            <button
                              onClick={() => openStockForm(product)}
                              title="Receive stock"
                              className="rounded-lg border border-emerald-200 p-2 text-emerald-700 transition hover:bg-emerald-50"
                            >
                              <ArrowDownToLine size={16} />
                            </button>
                          )}
                          <button
                            onClick={() => openEditProduct(product)}
                            title="Edit product"
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100"
                          >
                            <Pencil size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
          Showing {filteredProducts.length} of {products.length} products
        </div>
      </div>

      {/* ADD / EDIT PRODUCT MODAL */}
      {showProductForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#07111f]/60 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-[#101D32]">
                  {editingProduct ? 'Edit Product' : 'Add New Product'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Enter the product information below.
                </p>
              </div>
              <button
                onClick={() => setShowProductForm(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveProduct}>
              <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
                {/* IMAGE UPLOAD */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Product Image
                  </label>
                  <div className="flex items-center gap-4">
                    <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                      {imagePreview ? (
                        <img
                          src={imagePreview}
                          alt="Product preview"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImageIcon size={28} />
                      )}
                    </div>
                    <div>
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                        <Upload size={16} /> Upload Image
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                      </label>
                      <p className="mt-2 text-xs text-slate-400">
                        JPG, PNG or WEBP. Maximum 2 MB.
                      </p>
                      {imagePreview && (
                        <button
                          type="button"
                          onClick={() => {
                            setImagePreview('');
                            setProductForm((previous) => ({ ...previous, image: '' }));
                          }}
                          className="mt-1 text-xs font-medium text-red-500 hover:underline"
                        >
                          Remove image
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      SKU / Product Code *
                    </label>
                    <input
                      name="sku"
                      value={productForm.sku}
                      onChange={handleProductInput}
                      required
                      placeholder="e.g. PRD-001"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Product Name *
                    </label>
                    <input
                      name="name"
                      value={productForm.name}
                      onChange={handleProductInput}
                      required
                      placeholder="Enter product name"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Category
                    </label>
                    <input
                      name="category"
                      value={productForm.category}
                      onChange={handleProductInput}
                      placeholder="e.g. Food, Beverage, Accessories"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>

                  {/* PRODUCT SUPPLIER */}
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Supplier
                    </label>
                    <input
                      name="supplier"
                      list="product-supplier-options"
                      value={productForm.supplier}
                      onChange={handleProductInput}
                      placeholder="Select or type supplier name"
                      autoComplete="off"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                    <datalist id="product-supplier-options">
                      {suppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.supplier_name} />
                      ))}
                    </datalist>
                    <p className="mt-1.5 text-xs text-slate-400">
                      Choose an existing supplier or type a new one. New supplier
                      names are automatically added to your Supplier List when you
                      save the product.
                    </p>
                  </div>

                  {/* PRODUCT-LEVEL INVENTORY CONTROL */}
                  <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-[#101D32]">
                          Track Inventory
                        </p>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          Enable for products, ingredients, and supplies with stock
                          quantities. Disable for menu items, services, or products
                          that should not have stock monitoring.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={productForm.trackInventory}
                        onClick={() =>
                          setProductForm((previous) => ({
                            ...previous,
                            trackInventory: !previous.trackInventory,
                          }))
                        }
                        className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${
                          productForm.trackInventory ? 'bg-emerald-600' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                            productForm.trackInventory ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                    <div className="mt-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
                          productForm.trackInventory
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {productForm.trackInventory
                          ? 'Inventory tracking enabled'
                          : 'Inventory tracking disabled'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Cost Price (₱) *
                    </label>
                    <input
                      name="cost"
                      type="number"
                      min="0"
                      step="0.01"
                      value={productForm.cost}
                      onChange={handleProductInput}
                      required
                      placeholder="0.00"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Markup (%)
                    </label>
                    <input
                      name="markup"
                      type="number"
                      min="0"
                      step="0.01"
                      value={productForm.markup}
                      onChange={handleProductInput}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>

                  <div className="sm:col-span-2 rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                      Computed Selling Price
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#101D32]">
                      {formatMoney(sellingPricePreview)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Cost price + markup percentage
                    </p>
                  </div>

                  {productForm.trackInventory && (
                    <>
                      {!editingProduct && (
                        <div>
                          <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                            Initial Stock
                          </label>
                          <input
                            name="stock"
                            type="number"
                            min="0"
                            step="0.01"
                            value={productForm.stock}
                            onChange={handleProductInput}
                            className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                          />
                        </div>
                      )}
                      <div className={!editingProduct ? '' : 'sm:col-span-2'}>
                        <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                          Reorder Level
                        </label>
                        <input
                          name="reorderLevel"
                          type="number"
                          min="0"
                          step="0.01"
                          value={productForm.reorderLevel}
                          onChange={handleProductInput}
                          className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                        />
                      </div>
                    </>
                  )}

                  {!productForm.trackInventory && (
                    <div className="sm:col-span-2 rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                      Stock monitoring, low-stock alerts, and stock receiving will
                      be disabled for this product. Its existing stock value is
                      preserved in the database.
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#101D32] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#243b5c] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && <Loader2 size={16} className="animate-spin" />}
                  {saving
                    ? 'Saving...'
                    : editingProduct
                      ? 'Update Product'
                      : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STOCK RECEIVING MODAL */}
      {showStockForm && selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#07111f]/60 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-[#101D32]">Stock Receiving</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Add stock to {selectedProduct.name}
                </p>
              </div>
              <button
                onClick={() => setShowStockForm(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveStock}>
              <div className="space-y-4 p-6">
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">Current Stock</span>
                    <span className="font-bold text-[#101D32]">{selectedProduct.stock}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-sm">
                    <span className="text-slate-500">SKU</span>
                    <span className="font-medium text-slate-700">{selectedProduct.sku}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Quantity Received *
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={stockForm.quantity}
                      onChange={(event) =>
                        setStockForm((previous) => ({
                          ...previous,
                          quantity: event.target.value,
                        }))
                      }
                      placeholder="Enter quantity"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Unit Cost (₱) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={stockForm.cost}
                      onChange={(event) =>
                        setStockForm((previous) => ({
                          ...previous,
                          cost: event.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Supplier
                    </label>
                    <input
                      list="registered-suppliers"
                      value={stockForm.supplier}
                      onChange={(event) =>
                        setStockForm((previous) => ({
                          ...previous,
                          supplier: event.target.value,
                        }))
                      }
                      placeholder="Select or type new supplier"
                      autoComplete="off"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                    <datalist id="registered-suppliers">
                      {suppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.supplier_name} />
                      ))}
                    </datalist>
                    <p className="mt-1.5 text-xs text-slate-400">
                      Select an existing supplier or type a new name. New supplier
                      names will automatically be registered when Stock In is saved.
                    </p>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Reference No.
                    </label>
                    <input
                      value={stockForm.reference}
                      onChange={(event) =>
                        setStockForm((previous) => ({
                          ...previous,
                          reference: event.target.value,
                        }))
                      }
                      placeholder="PO / DR / Invoice No."
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Date Received
                    </label>
                    <input
                      type="date"
                      value={stockForm.date}
                      onChange={(event) =>
                        setStockForm((previous) => ({
                          ...previous,
                          date: event.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Received By
                    </label>
                    <input
                      value={stockForm.receivedBy}
                      onChange={(event) =>
                        setStockForm((previous) => ({
                          ...previous,
                          receivedBy: event.target.value,
                        }))
                      }
                      placeholder="Employee name"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Remarks
                    </label>
                    <textarea
                      rows={3}
                      value={stockForm.remarks}
                      onChange={(event) =>
                        setStockForm((previous) => ({
                          ...previous,
                          remarks: event.target.value,
                        }))
                      }
                      placeholder="Additional notes..."
                      className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setShowStockForm(false)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && <Loader2 size={16} className="animate-spin" />}
                  {saving ? 'Saving...' : 'Confirm Stock In'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRICING SETTINGS MODAL */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07111f]/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-[#101D32]">Pricing Settings</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Set the default markup for new products.
                </p>
              </div>
              <button
                onClick={() => setShowSettings(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={saveMarkupSettings}>
              <div className="space-y-4 p-6">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Default Markup (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={defaultMarkup}
                      onChange={(event) => setDefaultMarkup(Number(event.target.value))}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 pr-10 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                    />
                    <Percent
                      size={17}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                  </div>
                </div>
                <div className="rounded-xl bg-blue-50 p-4">
                  <p className="text-xs font-semibold text-blue-700">Example computation</p>
                  <p className="mt-1 text-sm text-slate-600">
                    ₱100.00 cost + {defaultMarkup}% markup
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#101D32]">
                    {formatMoney(calculateSellingPrice(100, defaultMarkup))}
                  </p>
                </div>
                <p className="text-xs leading-5 text-slate-400">
                  This setting applies to newly added products. Existing products
                  keep their individual markup unless you edit them.
                </p>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 rounded-xl bg-[#101D32] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#243b5c] disabled:opacity-60"
                >
                  {saving && <Loader2 size={16} className="animate-spin" />}
                  Save Settings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STOCK MOVEMENT HISTORY MODAL */}
      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#07111f]/60 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-[#101D32]">
                  Inventory Movement History
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Recent stock transactions and receiving records
                </p>
              </div>
              <button
                onClick={() => setShowHistory(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>
            <div className="max-h-[65vh] overflow-auto">
              {movements.length === 0 ? (
                <div className="flex min-h-48 flex-col items-center justify-center text-slate-400">
                  <History size={28} />
                  <p className="mt-3 text-sm">No inventory records yet.</p>
                </div>
              ) : (
                <table className="w-full min-w-[700px] text-left">
                  <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Product ID</th>
                      <th className="px-4 py-3 font-semibold">Movement</th>
                      <th className="px-4 py-3 font-semibold">Quantity</th>
                      <th className="px-4 py-3 font-semibold">Unit Cost</th>
                      <th className="px-5 py-3 font-semibold">Reference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {movements.map((movement) => (
                      <tr key={movement.id}>
                        <td className="px-5 py-3 text-sm text-slate-600">
                          {movement.movement_date}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {movement.product_id.slice(0, 8)}...
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                            {movement.movement_type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm font-semibold text-[#101D32]">
                          {movement.quantity}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-600">
                          {formatMoney(movement.unit_cost)}
                        </td>
                        <td className="px-5 py-3 text-sm text-slate-500">
                          {movement.reference || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="flex justify-end border-t border-slate-100 bg-slate-50/70 px-6 py-4">
              <button
                onClick={() => setShowHistory(false)}
                className="rounded-xl bg-[#101D32] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#243b5c]"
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
