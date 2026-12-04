import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Search,
  Plus,
  Truck,
  Pencil,
  X,
  RefreshCw,
  Loader2,
  Mail,
  Phone,
  MapPin,
  Users,
  Power,
} from 'lucide-react';
import { supabase } from './supabase';
import { useNexoPopup } from './NexoPopup';

type Supplier = {
  id: string;
  organization_id: string;
  supplier_code: string | null;
  supplier_name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
};

type Props = {
  organizationId: string;
};

type SupplierForm = {
  supplier_code: string;
  supplier_name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
};

const emptyForm: SupplierForm = {
  supplier_code: '',
  supplier_name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
};

export default function Suppliers({ organizationId }: Props) {
  const { showPopup } = useNexoPopup();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [form, setForm] = useState<SupplierForm>(emptyForm);

  async function loadSuppliers() {
    if (!organizationId) return;

    setLoading(true);

    try {
      const { data, error } = await supabase
        .from('suppliers')
        .select('*')
        .eq('organization_id', organizationId)
        .order('supplier_name', { ascending: true });

      if (error) throw error;

      setSuppliers((data || []) as Supplier[]);
    } catch (error) {
      console.error('Suppliers loading error:', error);
      showPopup({
        title: 'Unable to Load Suppliers',
        message: error instanceof Error ? error.message : 'Please try again.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSuppliers();
  }, [organizationId]);

  const filteredSuppliers = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return suppliers.filter((supplier) => {
      const matchesSearch = [
        supplier.supplier_code,
        supplier.supplier_name,
        supplier.contact_person,
        supplier.phone,
        supplier.email,
      ].some((value) =>
        String(value || '')
          .toLowerCase()
          .includes(keyword)
      );

      return matchesSearch && (showInactive || supplier.is_active);
    });
  }, [suppliers, search, showInactive]);

  const activeCount = suppliers.filter((s) => s.is_active).length;
  const inactiveCount = suppliers.filter((s) => !s.is_active).length;

  function openAddForm() {
    setEditingSupplier(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function openEditForm(supplier: Supplier) {
    setEditingSupplier(supplier);
    setForm({
      supplier_code: supplier.supplier_code || '',
      supplier_name: supplier.supplier_name,
      contact_person: supplier.contact_person || '',
      phone: supplier.phone || '',
      email: supplier.email || '',
      address: supplier.address || '',
      notes: supplier.notes || '',
    });
    setShowForm(true);
  }

  async function saveSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const supplierName = form.supplier_name.trim();

    if (!supplierName) {
      showPopup({
        title: 'Required Field',
        message: 'Please enter the supplier name.',
        type: 'warning',
      });
      return;
    }

    setSaving(true);

    try {
      const supplierData = {
        organization_id: organizationId,
        supplier_code: form.supplier_code.trim() || null,
        supplier_name: supplierName,
        contact_person: form.contact_person.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        notes: form.notes.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (editingSupplier) {
        const { error } = await supabase
          .from('suppliers')
          .update(supplierData)
          .eq('id', editingSupplier.id)
          .eq('organization_id', organizationId);

        if (error) throw error;

        showPopup({
          title: 'Supplier Updated',
          message: `${supplierName} has been updated successfully.`,
          type: 'success',
        });
      } else {
        const { error } = await supabase.from('suppliers').insert({
          ...supplierData,
          is_active: true,
        });

        if (error) throw error;

        showPopup({
          title: 'Supplier Added',
          message: `${supplierName} has been added successfully.`,
          type: 'success',
        });
      }

      setShowForm(false);
      setEditingSupplier(null);
      setForm(emptyForm);
      await loadSuppliers();
    } catch (error) {
      console.error('Save supplier error:', error);
      showPopup({
        title: 'Unable to Save Supplier',
        message: error instanceof Error ? error.message : 'Please try again.',
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleSupplierStatus(supplier: Supplier) {
    const nextStatus = !supplier.is_active;

    const confirmed = window.confirm(
      nextStatus
        ? `Reactivate ${supplier.supplier_name}?`
        : `Deactivate ${supplier.supplier_name}?`
    );

    if (!confirmed) return;

    setSaving(true);

    try {
      const { error } = await supabase
        .from('suppliers')
        .update({
          is_active: nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', supplier.id)
        .eq('organization_id', organizationId);

      if (error) throw error;

      showPopup({
        title: nextStatus ? 'Supplier Reactivated' : 'Supplier Deactivated',
        message: `${supplier.supplier_name} status has been updated.`,
        type: 'success',
      });

      await loadSuppliers();
    } catch (error) {
      showPopup({
        title: 'Unable to Update Status',
        message: error instanceof Error ? error.message : 'Please try again.',
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101D32]">
            Supplier Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your company's suppliers and contact information.
          </p>
        </div>

        <button
          onClick={openAddForm}
          className="flex items-center justify-center gap-2 rounded-xl bg-[#101D32] px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:bg-[#243b5c]"
        >
          <Plus size={18} />
          Add Supplier
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Total Suppliers</p>
              <p className="mt-2 text-2xl font-bold text-[#101D32]">
                {suppliers.length}
              </p>
            </div>
            <Truck size={24} className="text-blue-600" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Active Suppliers</p>
              <p className="mt-2 text-2xl font-bold text-emerald-600">
                {activeCount}
              </p>
            </div>
            <Users size={24} className="text-emerald-600" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Inactive Suppliers</p>
              <p className="mt-2 text-2xl font-bold text-slate-500">
                {inactiveCount}
              </p>
            </div>
            <Power size={24} className="text-slate-400" />
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-bold text-[#101D32]">Supplier Directory</h2>
            <p className="mt-1 text-xs text-slate-400">
              Registered suppliers for your organization
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1 sm:w-64">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search suppliers..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#8795A8]"
              />
            </div>

            <button
              onClick={() => setShowInactive((previous) => !previous)}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                showInactive
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              {showInactive ? 'Show Active Only' : 'Include Inactive'}
            </button>

            <button
              onClick={loadSuppliers}
              disabled={loading}
              title="Refresh suppliers"
              className="rounded-xl border border-slate-200 px-3 text-slate-500 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 size={28} className="animate-spin text-[#101D32]" />
            <p className="text-sm">Loading suppliers...</p>
          </div>
        ) : filteredSuppliers.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
            <Truck size={34} className="mb-3 text-slate-300" />
            <h3 className="font-semibold text-[#101D32]">
              {search ? 'No matching suppliers' : 'No suppliers yet'}
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              Add your first supplier to build your supplier directory.
            </p>
            {!search && (
              <button
                onClick={openAddForm}
                className="mt-4 flex items-center gap-2 rounded-xl bg-[#101D32] px-4 py-2.5 text-sm font-semibold text-white"
              >
                <Plus size={17} />
                Add First Supplier
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Supplier</th>
                  <th className="px-4 py-4 font-semibold">Contact Person</th>
                  <th className="px-4 py-4 font-semibold">Contact Details</th>
                  <th className="px-4 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSuppliers.map((supplier) => (
                  <tr key={supplier.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#101D32]">
                        {supplier.supplier_name}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {supplier.supplier_code || 'No supplier code'}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-600">
                      {supplier.contact_person || '—'}
                    </td>
                    <td className="px-4 py-4">
                      <div className="space-y-1 text-xs text-slate-500">
                        {supplier.phone && (
                          <p className="flex items-center gap-2">
                            <Phone size={13} />
                            {supplier.phone}
                          </p>
                        )}
                        {supplier.email && (
                          <p className="flex items-center gap-2">
                            <Mail size={13} />
                            {supplier.email}
                          </p>
                        )}
                        {!supplier.phone && !supplier.email && '—'}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                          supplier.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {supplier.is_active ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openEditForm(supplier)}
                          title="Edit supplier"
                          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => toggleSupplierStatus(supplier)}
                          disabled={saving}
                          title={
                            supplier.is_active ? 'Deactivate' : 'Reactivate'
                          }
                          className={`rounded-lg border p-2 ${
                            supplier.is_active
                              ? 'border-red-200 text-red-600 hover:bg-red-50'
                              : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                          }`}
                        >
                          <Power size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
          Showing {filteredSuppliers.length} of {suppliers.length} suppliers
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#07111f]/60 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-bold text-[#101D32]">
                  {editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Enter the supplier's business and contact information.
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveSupplier}>
              <div className="max-h-[70vh] space-y-4 overflow-y-auto p-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Supplier Code
                    </label>
                    <input
                      value={form.supplier_code}
                      onChange={(event) =>
                        setForm({ ...form, supplier_code: event.target.value })
                      }
                      placeholder="e.g. SUP-001"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Supplier / Company Name *
                    </label>
                    <input
                      required
                      value={form.supplier_name}
                      onChange={(event) =>
                        setForm({ ...form, supplier_name: event.target.value })
                      }
                      placeholder="Enter supplier name"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Contact Person
                    </label>
                    <input
                      value={form.contact_person}
                      onChange={(event) =>
                        setForm({ ...form, contact_person: event.target.value })
                      }
                      placeholder="Contact person's name"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Phone Number
                    </label>
                    <input
                      value={form.phone}
                      onChange={(event) =>
                        setForm({ ...form, phone: event.target.value })
                      }
                      placeholder="09XX XXX XXXX"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(event) =>
                        setForm({ ...form, email: event.target.value })
                      }
                      placeholder="supplier@example.com"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Business Address
                    </label>
                    <textarea
                      rows={2}
                      value={form.address}
                      onChange={(event) =>
                        setForm({ ...form, address: event.target.value })
                      }
                      placeholder="Complete supplier address"
                      className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Notes / Remarks
                    </label>
                    <textarea
                      rows={3}
                      value={form.notes}
                      onChange={(event) =>
                        setForm({ ...form, notes: event.target.value })
                      }
                      placeholder="Additional information..."
                      className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-[#8795A8]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#101D32] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#243b5c] disabled:opacity-60"
                >
                  {saving && <Loader2 size={16} className="animate-spin" />}
                  {saving
                    ? 'Saving...'
                    : editingSupplier
                    ? 'Update Supplier'
                    : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
