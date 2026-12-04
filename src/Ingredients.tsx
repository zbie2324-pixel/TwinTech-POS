
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Package,
  AlertTriangle,
  Loader2,
  X,
  RefreshCw,
  Save,
  Leaf,
} from 'lucide-react';
import { supabase } from './supabase';

type Ingredient = {
  id: string;
  organization_id: string;
  ingredient_name: string;
  category: string | null;
  unit: string;
  purchase_unit: string | null;
  purchase_conversion: number;
  purchase_cost: number;
  cost_per_unit: number;
  stock: number;
  reorder_level: number;
  supplier: string | null;
  is_active: boolean;
  created_at: string;
};

type IngredientForm = {
  ingredient_name: string;
  category: string;
  unit: string;
  purchase_unit: string;
  purchase_conversion: string;
  purchase_cost: string;
  stock: string;
  reorder_level: string;
  supplier: string;
};

type Props = {
  organizationId: string;
};

const emptyForm: IngredientForm = {
  ingredient_name: '',
  category: '',
  unit: 'pcs',
  purchase_unit: 'pcs',
  purchase_conversion: '1',
  purchase_cost: '0',
  stock: '0',
  reorder_level: '0',
  supplier: '',
};

// Units used for inventory and recipe quantities
const stockUnits = [
  'pcs',
  'slice',
  'slices',
  'piece',
  'pieces',
  'portion',
  'portions',
  'serving',
  'servings',
  'leaf',
  'leaves',
  'scoop',
  'scoops',
  'kg',
  'g',
  'mg',
  'L',
  'ml',
  'oz',
  'lb',
  'cup',
  'tbsp',
  'tsp',
  'meter',
  'cm',
];

// Units used when purchasing from suppliers
const purchaseUnits = [
  'pcs',
  'pack',
  'box',
  'bottle',
  'can',
  'sachet',
  'bag',
  'sack',
  'roll',
  'tray',
  'dozen',
  'case',
  'gallon',
  'kg',
  'g',
  'L',
  'ml',
];

const categories = [
  'Meat & Poultry',
  'Seafood',
  'Vegetables',
  'Fruits',
  'Dairy',
  'Beverages',
  'Dry Goods',
  'Condiments & Sauces',
  'Packaging',
  'Other',
];

export default function Ingredients({ organizationId }: Props) {
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<IngredientForm>(emptyForm);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (organizationId) {
      void loadIngredients();
    }
  }, [organizationId]);

  async function loadIngredients() {
    setLoading(true);
    setErrorMessage('');

    const { data, error } = await supabase
      .from('ingredients')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('ingredient_name', { ascending: true });

    if (error) {
      setErrorMessage(error.message);
      setIngredients([]);
    } else {
      setIngredients((data || []) as Ingredient[]);
    }

    setLoading(false);
  }

  function openAddForm() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage('');
    setErrorMessage('');
    setShowForm(true);
  }

  function openEditForm(item: Ingredient) {
    const conversion = Number(item.purchase_conversion) || 1;

    setEditingId(item.id);
    setForm({
      ingredient_name: item.ingredient_name,
      category: item.category || '',
      unit: item.unit,
      purchase_unit: item.purchase_unit || item.unit,
      purchase_conversion: String(conversion),
      purchase_cost: String(
        Number(item.purchase_cost) > 0
          ? item.purchase_cost
          : Number(item.cost_per_unit) * conversion
      ),
      stock: String(item.stock),
      reorder_level: String(item.reorder_level),
      supplier: item.supplier || '',
    });

    setMessage('');
    setErrorMessage('');
    setShowForm(true);
  }

  async function saveIngredient(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!form.ingredient_name.trim()) {
      setErrorMessage('Please enter an ingredient name.');
      return;
    }

    const conversion = Number(form.purchase_conversion);
    const purchaseCost = Number(form.purchase_cost);
    const stock = Number(form.stock);
    const reorder = Number(form.reorder_level);

    if (
      !Number.isFinite(conversion) ||
      !Number.isFinite(purchaseCost) ||
      !Number.isFinite(stock) ||
      !Number.isFinite(reorder) ||
      conversion <= 0 ||
      purchaseCost < 0 ||
      stock < 0 ||
      reorder < 0
    ) {
      setErrorMessage(
        'Please enter valid values. Conversion must be greater than zero.'
      );
      return;
    }

    // Convert purchase cost into the cost of one stock unit.
    const costPerStockUnit = purchaseCost / conversion;

    setSaving(true);
    setErrorMessage('');
    setMessage('');

    const payload = {
      organization_id: organizationId,
      ingredient_name: form.ingredient_name.trim(),
      category: form.category || null,
      unit: form.unit,
      purchase_unit: form.purchase_unit,
      purchase_conversion: conversion,
      purchase_cost: purchaseCost,
      cost_per_unit: costPerStockUnit,
      stock,
      reorder_level: reorder,
      supplier: form.supplier.trim() || null,
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    const result = editingId
      ? await supabase
          .from('ingredients')
          .update(payload)
          .eq('id', editingId)
          .eq('organization_id', organizationId)
      : await supabase.from('ingredients').insert(payload);

    if (result.error) {
      setErrorMessage(result.error.message);
      setSaving(false);
      return;
    }

    const wasEditing = Boolean(editingId);

    setSaving(false);
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setMessage(
      wasEditing
        ? 'Ingredient updated successfully.'
        : 'Ingredient added successfully.'
    );

    await loadIngredients();
  }

  async function deleteIngredient(id: string) {
    setSaving(true);
    setErrorMessage('');

    const { error } = await supabase
      .from('ingredients')
      .update({
        is_active: false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('organization_id', organizationId);

    if (error) {
      setErrorMessage(error.message);
    } else {
      setDeleteId(null);
      setMessage('Ingredient removed successfully.');
      await loadIngredients();
    }

    setSaving(false);
  }

  const filteredIngredients = useMemo(() => {
    return ingredients.filter((item) => {
      const term = search.toLowerCase();

      const matchesSearch =
        item.ingredient_name.toLowerCase().includes(term) ||
        (item.category || '').toLowerCase().includes(term) ||
        (item.supplier || '').toLowerCase().includes(term);

      const matchesCategory =
        categoryFilter === 'All' || item.category === categoryFilter;

      return matchesSearch && matchesCategory;
    });
  }, [ingredients, search, categoryFilter]);

  const lowStockCount = ingredients.filter(
    (item) => Number(item.stock) <= Number(item.reorder_level)
  ).length;

  const totalInventoryValue = ingredients.reduce(
    (sum, item) =>
      sum + Number(item.stock) * Number(item.cost_per_unit),
    0
  );

  const formatMoney = (value: number) =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(value);

  const conversion = Number(form.purchase_conversion) || 0;
  const purchaseCost = Number(form.purchase_cost) || 0;
  const previewCostPerUnit =
    conversion > 0 ? purchaseCost / conversion : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Leaf className="h-6 w-6 text-emerald-600" />
            <h1 className="text-2xl font-bold text-slate-800">
              Ingredients Management
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Manage ready-to-use ingredients, supplies, and inventory units.
          </p>
        </div>

        <button
          onClick={openAddForm}
          className="flex items-center justify-center gap-2 rounded-lg bg-[#101D32] px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
        >
          <Plus size={18} />
          Add Ingredient
        </button>
      </div>

      {message && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
          <button onClick={() => setMessage('')}>
            <X size={16} />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage('')}>
            <X size={16} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Total Ingredients</p>
            <Package className="text-blue-600" size={21} />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-800">
            {ingredients.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">Active ingredients</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Low Stock Items</p>
            <AlertTriangle className="text-amber-500" size={21} />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-600">
            {lowStockCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            At or below reorder level
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Inventory Value</p>
            <Package className="text-emerald-600" size={21} />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-800">
            {formatMoney(totalInventoryValue)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Based on current stock and stock-unit cost
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ingredient, category, or supplier..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
        >
          <option value="All">All Categories</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>

        <button
          onClick={loadIngredients}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-800">Ingredient List</h2>
          <span className="text-xs text-slate-500">
            {filteredIngredients.length} records
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
            <Loader2 className="animate-spin" size={20} />
            Loading ingredients...
          </div>
        ) : filteredIngredients.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
            <Package size={42} className="mb-3 text-slate-300" />
            <p className="font-medium text-slate-700">No ingredients found</p>
            <p className="mt-1 text-sm text-slate-400">
              Add your first ingredient to start managing inventory.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Ingredient</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Stock Unit</th>
                  <th className="px-5 py-3">Purchase Unit</th>
                  <th className="px-5 py-3 text-right">Cost / Stock Unit</th>
                  <th className="px-5 py-3 text-right">Stock</th>
                  <th className="px-5 py-3 text-right">Reorder Level</th>
                  <th className="px-5 py-3">Supplier</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIngredients.map((item) => {
                  const isLow =
                    Number(item.stock) <= Number(item.reorder_level);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 font-semibold text-slate-800">
                        {item.ingredient_name}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {item.category || 'Uncategorized'}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {item.unit}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {item.purchase_unit || item.unit}
                        {' = '}
                        {Number(item.purchase_conversion || 1).toLocaleString()}
                        {' '}
                        {item.unit}
                      </td>
                      <td className="px-5 py-4 text-right text-slate-700">
                        {formatMoney(Number(item.cost_per_unit))}
                      </td>
                      <td className="px-5 py-4 text-right font-semibold text-slate-800">
                        {Number(item.stock).toLocaleString()} {item.unit}
                      </td>
                      <td className="px-5 py-4 text-right text-slate-600">
                        {Number(item.reorder_level).toLocaleString()} {item.unit}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {item.supplier || '—'}
                      </td>
                      <td className="px-5 py-4">
                        {isLow ? (
                          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700">
                            Low Stock
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-700">
                            In Stock
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditForm(item)}
                            title="Edit ingredient"
                            className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            onClick={() => setDeleteId(item.id)}
                            title="Remove ingredient"
                            className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 size={16} />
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
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  {editingId ? 'Edit Ingredient' : 'Add Ingredient'}
                </h2>
                <p className="text-xs text-slate-500">
                  Set how this ingredient is purchased and tracked in stock.
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveIngredient} className="space-y-5 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Ingredient Name *
                  </label>
                  <input
                    required
                    value={form.ingredient_name}
                    onChange={(e) =>
                      setForm({ ...form, ingredient_name: e.target.value })
                    }
                    placeholder="e.g. Burger Patty, Milk, Cheese Slice"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="">Select category</option>
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Stock Unit *
                  </label>
                  <select
                    required
                    value={form.unit}
                    onChange={(e) =>
                      setForm({ ...form, unit: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                  >
                    {stockUnits.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-400">
                    Used for stock tracking and recipe usage.
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Purchase Unit *
                  </label>
                  <select
                    required
                    value={form.purchase_unit}
                    onChange={(e) =>
                      setForm({ ...form, purchase_unit: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                  >
                    {purchaseUnits.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-400">
                    How you buy it from your supplier.
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Conversion to Stock Unit *
                  </label>
                  <input
                    required
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={form.purchase_conversion}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        purchase_conversion: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                  <p className="mt-1 text-xs text-slate-400">
                    How many {form.unit} in one {form.purchase_unit}.
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Purchase Cost (₱) *
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.purchase_cost}
                    onChange={(e) =>
                      setForm({ ...form, purchase_cost: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                  <p className="mt-1 text-xs text-slate-400">
                    Cost of one {form.purchase_unit}.
                  </p>
                </div>

                <div className="sm:col-span-2 rounded-lg border border-blue-100 bg-blue-50 p-3">
                  <p className="text-sm font-semibold text-blue-900">
                    Cost per Stock Unit: {formatMoney(previewCostPerUnit)}
                  </p>
                  <p className="mt-1 text-xs text-blue-700">
                    {formatMoney(purchaseCost)} ÷ {conversion || 0} {form.unit}
                    {' per '}
                    {form.purchase_unit}
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Current Stock ({form.unit})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={form.stock}
                    onChange={(e) =>
                      setForm({ ...form, stock: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Reorder Level ({form.unit})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={form.reorder_level}
                    onChange={(e) =>
                      setForm({ ...form, reorder_level: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Supplier
                  </label>
                  <input
                    value={form.supplier}
                    onChange={(e) =>
                      setForm({ ...form, supplier: e.target.value })
                    }
                    placeholder="Supplier name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {errorMessage && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {errorMessage}
                </div>
              )}

              <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center justify-center gap-2 rounded-lg bg-[#101D32] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <Save size={17} />
                  )}
                  {saving ? 'Saving...' : 'Save Ingredient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600">
              <Trash2 size={21} />
            </div>
            <h3 className="text-lg font-bold text-slate-800">
              Remove Ingredient?
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              This ingredient will be hidden from the active ingredient list.
              You can keep its historical record in the database.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setDeleteId(null)}
                disabled={saving}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={() => deleteIngredient(deleteId)}
                disabled={saving}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {saving ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
