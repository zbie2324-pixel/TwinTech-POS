import { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import {
  Plus,
  Trash2,
  FileText,
  Save,
  RefreshCw,
  Printer,
  Eye,
} from 'lucide-react';

type Product = {
  id: string;
  sku: string | null;
  name: string;
  cost: number | string;
  markup: number | string;
  selling_price: number | string;
  stock: number | string;
  image_url: string | null;
  is_active: boolean;
};

type QuotationItem = {
  product_id: string;
  product_name: string;
  description: string;
  product_image_url: string | null;
  quantity: number;
  unit_price: number;
};

type Quotation = {
  id: string;
  quotation_number: string;
  customer_name: string;
  customer_email?: string | null;
  customer_phone?: string | null;
  customer_address?: string | null;
  quotation_date: string;
  valid_until: string | null;
  subtotal?: number;
  delivery_charge?: number;
  discount?: number;
  total_amount: number;
  status: string;
  notes?: string | null;
  terms?: string | null;
  created_at: string;
};

type CompanySettings = {
  company_logo_url: string | null;
  company_address: string | null;
  company_phone: string | null;
  company_email: string | null;
  company_website: string | null;
  quotation_terms: string | null;
  default_markup: number | string;
};

type Props = {
  organizationId: string;
};

function money(value: number) {
  return `₱${(Number(value) || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function calculateSellingPrice(cost: number, markup: number) {
  return Math.round((cost * (1 + markup / 100) + Number.EPSILON) * 100) / 100;
}

function generateQuotationNumber() {
  const date = new Date();
  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('');

  return `QT-${datePart}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function escapeHtml(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[char];
  });
}

export default function Quotations({ organizationId }: Props) {
  const [products, setProducts] = useState<Product[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [companyName, setCompanyName] = useState('');
  const [companySettings, setCompanySettings] =
    useState<CompanySettings | null>(null);
  const [defaultMarkup, setDefaultMarkup] = useState(30);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [discount, setDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [deliveryCost, setDeliveryCost] = useState('0');

  const [selectedProduct, setSelectedProduct] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [items, setItems] = useState<QuotationItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const productSubtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0),
    [items]
  );

  const deliveryCostAmount = Math.max(0, Number(deliveryCost) || 0);
  const deliveryCharge = calculateSellingPrice(
    deliveryCostAmount,
    defaultMarkup
  );

  const subtotal = productSubtotal + deliveryCharge;
  const discountAmount = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal - discountAmount);

  async function loadData() {
    setLoading(true);
    setError('');

    try {
      const [
        productResult,
        quotationResult,
        organizationResult,
        settingsResult,
      ] = await Promise.all([
        supabase
          .from('products')
          .select(
            'id, sku, name, cost, markup, selling_price, stock, image_url, is_active'
          )
          .eq('organization_id', organizationId)
          .eq('is_active', true)
          .order('name'),

        supabase
          .from('quotations')
          .select(
            'id, quotation_number, customer_name, customer_email, customer_phone, customer_address, quotation_date, valid_until, subtotal, delivery_charge, discount, total_amount, status, notes, terms, created_at'
          )
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(100),

        supabase
          .from('organizations')
          .select('name')
          .eq('id', organizationId)
          .single(),

        supabase
          .from('organization_settings')
          .select(
            'company_logo_url, company_address, company_phone, company_email, company_website, quotation_terms, default_markup'
          )
          .eq('organization_id', organizationId)
          .maybeSingle(),
      ]);

      if (productResult.error) throw productResult.error;
      if (quotationResult.error) throw quotationResult.error;
      if (organizationResult.error) throw organizationResult.error;
      if (settingsResult.error) throw settingsResult.error;

      setProducts((productResult.data ?? []) as Product[]);
      setQuotations((quotationResult.data ?? []) as Quotation[]);
      setCompanyName(organizationResult.data?.name ?? '');

      const settings = settingsResult.data as CompanySettings | null;
      setCompanySettings(settings);

      const markup = Number(settings?.default_markup);
      setDefaultMarkup(Number.isFinite(markup) && markup >= 0 ? markup : 30);

      if (settings?.quotation_terms) {
        setTerms(settings.quotation_terms);
      }
    } catch (err: any) {
      console.error('Quotation loading error:', err);
      setError(err.message || 'Unable to load quotation data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, [organizationId]);

  function addItem() {
    setError('');
    setSuccess('');

    const product = products.find((p) => p.id === selectedProduct);
    const qty = Number(quantity);

    if (!product) {
      setError('Please select a product.');
      return;
    }

    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Please enter a valid quantity.');
      return;
    }

    const cost = Number(product.cost) || 0;
    const markup = Number(product.markup) || 0;
    const unitPrice = calculateSellingPrice(cost, markup);

    const existing = items.find((item) => item.product_id === product.id);

    if (existing) {
      setItems((current) =>
        current.map((item) =>
          item.product_id === product.id
            ? { ...item, quantity: item.quantity + qty }
            : item
        )
      );
    } else {
      setItems((current) => [
        ...current,
        {
          product_id: product.id,
          product_name: product.name,
          description: product.sku ? `SKU: ${product.sku}` : '',
          product_image_url: product.image_url || null,
          quantity: qty,
          unit_price: unitPrice,
        },
      ]);
    }

    setSelectedProduct('');
    setQuantity('1');
  }

  function updateQuantity(productId: string, value: number) {
    setItems((current) =>
      current.map((item) =>
        item.product_id === productId
          ? { ...item, quantity: Math.max(0, value) }
          : item
      )
    );
  }

  function removeItem(productId: string) {
    setItems((current) =>
      current.filter((item) => item.product_id !== productId)
    );
  }

  function resetForm() {
    setCustomerName('');
    setCustomerEmail('');
    setCustomerPhone('');
    setCustomerAddress('');
    setValidUntil('');
    setDiscount('0');
    setNotes('');
    setDeliveryCost('0');
    setItems([]);
    setSelectedProduct('');
    setQuantity('1');
    setError('');
  }

  async function saveQuotation() {
    setError('');
    setSuccess('');

    if (!customerName.trim()) {
      setError('Please enter the customer name.');
      return;
    }

    if (items.length === 0) {
      setError('Please add at least one product.');
      return;
    }

    if (items.some((item) => item.quantity <= 0 || item.unit_price < 0)) {
      setError('Please check the product quantities and prices.');
      return;
    }

    if (discountAmount > subtotal) {
      setError('Discount cannot be greater than the subtotal.');
      return;
    }

    setSaving(true);

    try {
      const quotationNumber = generateQuotationNumber();

      const { data: quotation, error: quotationError } = await supabase
        .from('quotations')
        .insert({
          organization_id: organizationId,
          quotation_number: quotationNumber,
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim() || null,
          customer_phone: customerPhone.trim() || null,
          customer_address: customerAddress.trim() || null,
          quotation_date: new Date().toISOString().slice(0, 10),
          valid_until: validUntil || null,
          subtotal,
          delivery_charge: deliveryCharge,
          discount: discountAmount,
          tax: 0,
          total_amount: total,
          status: 'Draft',
          notes: notes.trim() || null,
          terms: terms.trim() || null,
        })
        .select()
        .single();

      if (quotationError) throw quotationError;

      const quotationItems = items.map((item) => ({
        quotation_id: quotation.id,
        product_id: item.product_id,
        product_name: item.product_name,
        description: item.description || null,
        product_image_url: item.product_image_url,
        quantity: item.quantity,
        unit_price: item.unit_price,
        line_total: item.quantity * item.unit_price,
      }));

      const { error: itemsError } = await supabase
        .from('quotation_items')
        .insert(quotationItems);

      if (itemsError) {
        throw new Error(
          `Quotation ${quotationNumber} was created, but its items could not be saved: ${itemsError.message}`
        );
      }

      setSuccess(`Quotation ${quotationNumber} saved successfully.`);
      resetForm();
      await loadData();
    } catch (err: any) {
      console.error('Quotation saving error:', err);
      setError(err.message || 'Unable to save quotation.');
    } finally {
      setSaving(false);
    }
  }

  async function openQuotationDocument(
    quotation: Quotation,
    printImmediately = false
  ) {
    const popup = window.open('', '_blank');

    if (!popup) {
      setError(
        'Please allow pop-ups for this website to view or print quotations.'
      );
      return;
    }

    popup.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${escapeHtml(quotation.quotation_number)}</title>
          <style>
            * { box-sizing: border-box; }
            body {
              font-family: Arial, sans-serif;
              color: #1e293b;
              margin: 0;
              padding: 30px;
              background: #f1f5f9;
            }
            .document {
              max-width: 850px;
              margin: 20px auto;
              padding: 45px;
              background: white;
              box-shadow: 0 2px 12px #00000012;
            }
            .toolbar {
              max-width: 850px;
              margin: 0 auto 15px;
              display: flex;
              justify-content: flex-end;
              gap: 10px;
            }
            button {
              border: 0;
              border-radius: 6px;
              padding: 11px 18px;
              color: white;
              background: #101d32;
              cursor: pointer;
              font-weight: bold;
            }
            .header {
              display: flex;
              justify-content: space-between;
              gap: 20px;
              border-bottom: 2px solid #101d32;
              padding-bottom: 20px;
            }
            .logo {
              max-width: 100px;
              max-height: 85px;
              object-fit: contain;
              margin-bottom: 10px;
            }
            h1 { margin: 0 0 8px; font-size: 25px; }
            h2 { margin-top: 28px; font-size: 17px; }
            .muted { color: #64748b; font-size: 12px; line-height: 1.6; }
            .right { text-align: right; }
            .customer {
              margin: 25px 0;
              padding: 15px;
              background: #f8fafc;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 20px;
            }
            th {
              background: #101d32;
              color: white;
              text-align: left;
            }
            th, td {
              padding: 10px 8px;
              border-bottom: 1px solid #e2e8f0;
              font-size: 13px;
              vertical-align: middle;
            }
            .number { text-align: right; white-space: nowrap; }
            .image-cell {
              width: 76px;
              text-align: center;
            }
            .product-image {
              width: 58px;
              height: 58px;
              object-fit: contain;
              border: 1px solid #e2e8f0;
              border-radius: 5px;
              background: white;
            }
            .no-image {
              color: #cbd5e1;
              font-size: 11px;
            }
            .totals {
              width: 310px;
              margin: 20px 0 0 auto;
            }
            .total-row {
              display: flex;
              justify-content: space-between;
              padding: 7px 0;
              font-size: 14px;
            }
            .grand {
              border-top: 2px solid #101d32;
              margin-top: 8px;
              padding-top: 12px;
              font-size: 19px;
              font-weight: bold;
            }
            .notes {
              margin-top: 28px;
              white-space: pre-wrap;
              font-size: 13px;
              line-height: 1.6;
            }
            .footer {
              margin-top: 45px;
              padding-top: 15px;
              border-top: 1px solid #e2e8f0;
              text-align: center;
              font-size: 11px;
              color: #64748b;
            }
            @media print {
              body { padding: 0; background: white; }
              .document {
                max-width: none;
                margin: 0;
                padding: 20px;
                box-shadow: none;
              }
              .toolbar { display: none; }
              @page { size: A4; margin: 12mm; }
            }
          </style>
        </head>
        <body>
          <div class="toolbar">
            <button onclick="window.print()">Print / Save as PDF</button>
          </div>
          <div class="document" id="document-content">
            <p>Loading quotation...</p>
          </div>
        </body>
      </html>
    `);
    popup.document.close();

    try {
      const { data: quotationItems, error: itemsError } = await supabase
        .from('quotation_items')
        .select(
          'product_name, description, product_image_url, quantity, unit_price, line_total'
        )
        .eq('quotation_id', quotation.id);

      if (itemsError) throw itemsError;

      const rows = (quotationItems ?? [])
        .map(
          (item: any) => `
          <tr>
            <td class="image-cell">
              ${
                item.product_image_url
                  ? `<img class="product-image" src="${escapeHtml(
                      item.product_image_url
                    )}" alt="${escapeHtml(item.product_name)}">`
                  : '<span class="no-image">No image</span>'
              }
            </td>
            <td>
              <strong>${escapeHtml(item.product_name)}</strong>
              ${
                item.description
                  ? `<div class="muted">${escapeHtml(item.description)}</div>`
                  : ''
              }
            </td>
            <td class="number">${Number(item.quantity || 0).toLocaleString(
              'en-PH'
            )}</td>
            <td class="number">${money(Number(item.unit_price) || 0)}</td>
            <td class="number">${money(Number(item.line_total) || 0)}</td>
          </tr>
        `
        )
        .join('');

      const delivery = Number(quotation.delivery_charge) || 0;
      const discountValue = Number(quotation.discount) || 0;
      const calculatedSubtotal =
        Number(quotation.subtotal) ||
        (quotationItems ?? []).reduce(
          (sum: number, item: any) => sum + Number(item.line_total || 0),
          0
        ) + delivery;

      const logo = companySettings?.company_logo_url
        ? `<img class="logo" src="${escapeHtml(
            companySettings.company_logo_url
          )}" alt="Company logo">`
        : '';

      const html = `
        <div class="header">
          <div>
            ${logo}
            <h1>${escapeHtml(companyName || 'Your Company')}</h1>
            <div class="muted">
              ${escapeHtml(companySettings?.company_address || '')}<br>
              ${escapeHtml(companySettings?.company_phone || '')}<br>
              ${escapeHtml(companySettings?.company_email || '')}<br>
              ${escapeHtml(companySettings?.company_website || '')}
            </div>
          </div>
          <div class="right">
            <h1>QUOTATION</h1>
            <strong>${escapeHtml(quotation.quotation_number)}</strong>
            <div class="muted">
              Date: ${escapeHtml(quotation.quotation_date)}<br>
              Valid Until: ${escapeHtml(
                quotation.valid_until || 'Not specified'
              )}
            </div>
          </div>
        </div>

        <div class="customer">
          <strong>QUOTATION FOR</strong>
          <p><strong>${escapeHtml(quotation.customer_name)}</strong></p>
          <div class="muted">
            ${escapeHtml(quotation.customer_address || '')}<br>
            ${escapeHtml(quotation.customer_phone || '')}<br>
            ${escapeHtml(quotation.customer_email || '')}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th class="image-cell">Image</th>
              <th>Product / Description</th>
              <th class="number">Qty</th>
              <th class="number">Unit Price</th>
              <th class="number">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${rows || '<tr><td colspan="5">No items found.</td></tr>'}
          </tbody>
        </table>

        <div class="totals">
          <div class="total-row">
            <span>Product Subtotal</span>
            <strong>${money(calculatedSubtotal - delivery)}</strong>
          </div>
          ${
            delivery > 0
              ? `
            <div class="total-row">
              <span>Delivery Charge</span>
              <strong>${money(delivery)}</strong>
            </div>
          `
              : ''
          }
          <div class="total-row">
            <span>Subtotal</span>
            <strong>${money(calculatedSubtotal)}</strong>
          </div>
          ${
            discountValue > 0
              ? `
            <div class="total-row">
              <span>Discount</span>
              <strong>- ${money(discountValue)}</strong>
            </div>
          `
              : ''
          }
          <div class="total-row grand">
            <span>GRAND TOTAL</span>
            <span>${money(Number(quotation.total_amount) || 0)}</span>
          </div>
        </div>

        ${
          quotation.notes
            ? `
          <div class="notes">
            <strong>Notes</strong><br>
            ${escapeHtml(quotation.notes)}
          </div>
        `
            : ''
        }

        ${
          quotation.terms
            ? `
          <div class="notes">
            <strong>Terms & Conditions</strong><br>
            ${escapeHtml(quotation.terms)}
          </div>
        `
            : ''
        }

        <div class="footer">
          Thank you for your business.
        </div>
      `;

      const content = popup.document.getElementById('document-content');
      if (content) content.innerHTML = html;

      if (printImmediately) {
        const images = Array.from(popup.document.images);

        await Promise.all(
          images.map(
            (img) =>
              new Promise<void>((resolve) => {
                if (img.complete) {
                  resolve();
                } else {
                  img.onload = () => resolve();
                  img.onerror = () => resolve();
                }
              })
          )
        );

        popup.focus();
        popup.print();
      }
    } catch (err: any) {
      console.error('Quotation PDF loading error:', err);
      popup.document.body.innerHTML = `<p style="font-family:Arial;color:#b91c1c;padding:30px">Unable to load quotation: ${escapeHtml(
        err.message
      )}</p>`;
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl bg-white p-10 text-center shadow-sm">
        <RefreshCw className="mx-auto mb-3 animate-spin text-slate-400" />
        <p className="text-sm text-slate-500">Loading quotations...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#101D32]">
            Quotation Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create, view and print your business quotations.
          </p>
        </div>

        <button
          onClick={loadData}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          {companySettings?.company_logo_url ? (
            <img
              src={companySettings.company_logo_url}
              alt="Company logo"
              className="h-14 w-14 rounded-lg border border-slate-200 object-contain"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-slate-100 text-[#101D32]">
              <FileText size={26} />
            </div>
          )}

          <div>
            <h2 className="font-bold text-[#101D32]">
              {companyName || 'Your Company'}
            </h2>
            <p className="text-xs text-slate-500">
              {companySettings?.company_address || 'Company address not set'}
            </p>
            <p className="text-xs text-slate-500">
              {companySettings?.company_phone || ''}
              {companySettings?.company_email
                ? ` · ${companySettings.company_email}`
                : ''}
            </p>
          </div>
        </div>

        <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#101D32]">
              Create Quotation
            </h2>
            <p className="text-xs text-slate-500">
              Enter customer details and select products.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            New Draft
          </span>
        </div>

        <div className="mb-6 grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold">
              Customer / Company Name *
            </label>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Enter customer name"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold">
              Customer Email
            </label>
            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="customer@email.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold">
              Contact Number
            </label>
            <input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Customer contact number"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold">
              Valid Until
            </label>
            <input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-semibold">
              Customer Address
            </label>
            <textarea
              rows={2}
              value={customerAddress}
              onChange={(e) => setCustomerAddress(e.target.value)}
              placeholder="Enter customer address"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
            />
          </div>
        </div>

        <div className="mb-4 rounded-lg bg-slate-50 p-4">
          <h3 className="mb-3 text-sm font-bold text-[#101D32]">
            Add Products
          </h3>

          <div className="flex flex-col gap-3 sm:flex-row">
            <select
              value={selectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5"
            >
              <option value="">Select product</option>
              {products.map((product) => {
                const price = calculateSellingPrice(
                  Number(product.cost) || 0,
                  Number(product.markup) || 0
                );

                return (
                  <option key={product.id} value={product.id}>
                    {product.name} — {money(price)}
                  </option>
                );
              })}
            </select>

            <input
              type="number"
              min="0.01"
              step="0.01"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 sm:w-28"
              placeholder="Quantity"
            />

            <button
              onClick={addItem}
              className="flex items-center justify-center gap-2 rounded-lg bg-[#101D32] px-5 py-2.5 text-sm font-semibold text-white"
            >
              <Plus size={17} />
              Add Product
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                <th className="px-3 py-3">Product</th>
                <th className="px-3 py-3">Quantity</th>
                <th className="px-3 py-3">Unit Price</th>
                <th className="px-3 py-3 text-right">Amount</th>
                <th className="px-3 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-sm text-slate-400"
                  >
                    No products added yet.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr
                    key={item.product_id}
                    className="border-b border-slate-100"
                  >
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        {item.product_image_url ? (
                          <img
                            src={item.product_image_url}
                            alt={item.product_name}
                            className="h-12 w-12 rounded border border-slate-200 object-contain"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-300">
                            <FileText size={18} />
                          </div>
                        )}
                        <div>
                          <p className="text-sm font-semibold">
                            {item.product_name}
                          </p>
                          <p className="text-xs text-slate-400">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={item.quantity}
                        onChange={(e) =>
                          updateQuantity(
                            item.product_id,
                            Number(e.target.value)
                          )
                        }
                        className="w-24 rounded border border-slate-300 px-2 py-1.5"
                      />
                    </td>
                    <td className="px-3 py-3 text-sm">
                      {money(item.unit_price)}
                    </td>
                    <td className="px-3 py-3 text-right text-sm font-semibold">
                      {money(item.quantity * item.unit_price)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        onClick={() => removeItem(item.product_id)}
                        className="rounded p-2 text-red-500 hover:bg-red-50"
                        title="Remove item"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-sm font-semibold">
                Delivery Fee / Cost (₱)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={deliveryCost}
                onChange={(e) => setDeliveryCost(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
              <p className="mt-1 text-xs text-slate-500">
                Delivery charge includes the company default markup of{' '}
                {defaultMarkup}%.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold">Notes</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Additional quotation notes..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold">
                Terms & Conditions
              </label>
              <textarea
                rows={3}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                placeholder="Enter quotation terms..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 p-5">
            <div className="flex justify-between py-2 text-sm">
              <span className="text-slate-500">Product Subtotal</span>
              <span className="font-semibold">{money(productSubtotal)}</span>
            </div>

            {deliveryCostAmount > 0 && (
              <div className="flex justify-between py-2 text-sm">
                <span className="text-slate-500">Delivery Charge</span>
                <span className="font-semibold">{money(deliveryCharge)}</span>
              </div>
            )}

            <div className="flex justify-between py-2 text-sm">
              <span className="text-slate-500">Subtotal</span>
              <span className="font-semibold">{money(subtotal)}</span>
            </div>

            <div className="flex items-center justify-between gap-3 py-2 text-sm">
              <label htmlFor="quotation-discount" className="text-slate-500">
                Discount (₱)
              </label>
              <input
                id="quotation-discount"
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-2 text-right"
              />
            </div>

            <div className="my-3 border-t border-slate-200" />

            <div className="flex justify-between text-lg font-bold text-[#101D32]">
              <span>Total</span>
              <span>{money(total)}</span>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                onClick={saveQuotation}
                disabled={saving || items.length === 0}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#101D32] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Save size={17} />
                {saving ? 'Saving...' : 'Save Quotation'}
              </button>

              <button
                onClick={resetForm}
                disabled={saving}
                className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-600"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-[#101D32]">Quotation History</h2>
            <p className="text-sm text-slate-500">
              View and print previously saved quotations.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {quotations.length} records
          </span>
        </div>

        {quotations.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            No quotations available yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                  <th className="px-3 py-3">Quotation No.</th>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {quotations.map((quotation) => (
                  <tr
                    key={quotation.id}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="px-3 py-4 text-sm font-semibold text-[#101D32]">
                      {quotation.quotation_number}
                    </td>
                    <td className="px-3 py-4 text-sm">
                      {quotation.customer_name}
                    </td>
                    <td className="px-3 py-4 text-sm text-slate-500">
                      {quotation.quotation_date}
                    </td>
                    <td className="px-3 py-4">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                        {quotation.status}
                      </span>
                    </td>
                    <td className="px-3 py-4 text-right text-sm font-semibold">
                      {money(Number(quotation.total_amount) || 0)}
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openQuotationDocument(quotation)}
                          className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50"
                        >
                          <Eye size={14} />
                          View PDF
                        </button>
                        <button
                          onClick={() => openQuotationDocument(quotation, true)}
                          className="flex items-center gap-1 rounded-lg bg-[#101D32] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                        >
                          <Printer size={14} />
                          Print
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
