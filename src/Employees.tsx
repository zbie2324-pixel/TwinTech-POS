import { useEffect, useState } from 'react';
import {
  UserPlus,
  Users,
  RefreshCw,
  ShieldCheck,
  Pencil,
  KeyRound,
  Power,
  Copy,
  Check,
  Loader2,
} from 'lucide-react';
import { supabase } from './supabase';

type EmployeeRole = 'administrator' | 'manager' | 'cashier' | 'inventory_staff';

type Employee = {
  user_id: string;
  display_name: string;
  login_identifier: string;
  role: EmployeeRole;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
};

type Props = {
  organizationId: string;
};

const roles: { value: EmployeeRole; label: string }[] = [
  { value: 'administrator', label: 'Administrator' },
  { value: 'manager', label: 'Manager' },
  { value: 'cashier', label: 'Cashier' },
  { value: 'inventory_staff', label: 'Inventory Staff' },
];

export default function Employees({ organizationId }: Props) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [loginId, setLoginId] = useState('');
  const [role, setRole] = useState<EmployeeRole>('cashier');

  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [passwordEmployee, setPasswordEmployee] = useState('');

  const [copied, setCopied] = useState(false);
  const [search, setSearch] = useState('');

  const loadEmployees = async () => {
    setLoading(true);

    try {
      const [profilesResult, membersResult] = await Promise.all([
        supabase
          .from('employee_profiles')
          .select(
            'user_id, display_name, login_identifier, is_active, must_change_password, created_at'
          )
          .eq('organization_id', organizationId)
          .eq('account_type', 'employee')
          .order('created_at', { ascending: false }),

        supabase
          .from('organization_members')
          .select('user_id, role')
          .eq('organization_id', organizationId),
      ]);

      if (profilesResult.error) throw profilesResult.error;
      if (membersResult.error) throw membersResult.error;

      const roleMap = new Map(
        (membersResult.data || []).map((member) => [
          member.user_id,
          member.role,
        ])
      );

      const list: Employee[] = (profilesResult.data || []).map((item) => ({
        ...item,
        role: (roleMap.get(item.user_id) || 'cashier') as EmployeeRole,
      }));

      setEmployees(list);
    } catch (error: any) {
      alert(error.message || 'Unable to load employees.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (organizationId) {
      loadEmployees();
    }
  }, [organizationId]);

  const callEmployeeAdmin = async (body: Record<string, any>) => {
    const { data, error } = await supabase.functions.invoke('employee-admin', {
      body,
    });

    if (error) throw error;
    if (!data?.success) {
      throw new Error(data?.message || 'Employee operation failed.');
    }

    return data;
  };

  const createEmployee = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!displayName.trim() || !loginId.trim()) {
      alert('Please complete the employee name and Login ID.');
      return;
    }

    setSaving(true);
    setTemporaryPassword('');
    setPasswordEmployee('');

    try {
      const data = await callEmployeeAdmin({
        action: 'create_employee',
        organization_id: organizationId,
        display_name: displayName.trim(),
        login_identifier: loginId.trim(),
        role,
      });

      setTemporaryPassword(data.temporary_password);
      setPasswordEmployee(data.employee?.display_name || displayName);

      setDisplayName('');
      setLoginId('');
      setRole('cashier');

      await loadEmployees();
      alert('Employee account created successfully!');
    } catch (error: any) {
      alert(error.message || 'Unable to create employee.');
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async (employee: Employee) => {
    if (!window.confirm(`Reset the password for ${employee.display_name}?`)) {
      return;
    }

    setSaving(true);

    try {
      const data = await callEmployeeAdmin({
        action: 'reset_password',
        organization_id: organizationId,
        employee_user_id: employee.user_id,
      });

      setTemporaryPassword(data.temporary_password);
      setPasswordEmployee(employee.display_name);

      await loadEmployees();
      alert('Temporary password generated successfully.');
    } catch (error: any) {
      alert(error.message || 'Unable to reset password.');
    } finally {
      setSaving(false);
    }
  };

  const updateEmployee = async (employee: Employee) => {
    const newName = window.prompt(
      'Enter employee name:',
      employee.display_name
    );

    if (newName === null) return;

    const newRole = window.prompt(
      'Enter role: administrator, manager, cashier, inventory_staff',
      employee.role
    );

    if (newRole === null) return;

    const validRole = roles.find(
      (item) => item.value === newRole.trim().toLowerCase()
    );

    if (!validRole) {
      alert('Invalid role. Please use one of the listed role values.');
      return;
    }

    if (!newName.trim()) {
      alert('Employee name cannot be empty.');
      return;
    }

    setSaving(true);

    try {
      await callEmployeeAdmin({
        action: 'update_employee',
        organization_id: organizationId,
        employee_user_id: employee.user_id,
        display_name: newName.trim(),
        role: validRole.value,
      });

      await loadEmployees();
      alert('Employee details updated.');
    } catch (error: any) {
      alert(error.message || 'Unable to update employee.');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (employee: Employee) => {
    const nextStatus = !employee.is_active;

    if (
      !window.confirm(
        `${nextStatus ? 'Activate' : 'Deactivate'} ${employee.display_name}?`
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      await callEmployeeAdmin({
        action: 'set_employee_status',
        organization_id: organizationId,
        employee_user_id: employee.user_id,
        is_active: nextStatus,
      });

      await loadEmployees();
      alert(`Employee ${nextStatus ? 'activated' : 'deactivated'}.`);
    } catch (error: any) {
      alert(error.message || 'Unable to update employee status.');
    } finally {
      setSaving(false);
    }
  };

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert('Unable to copy. Please select and copy the password manually.');
    }
  };

  const filteredEmployees = employees.filter((employee) => {
    const term = search.toLowerCase();

    return (
      employee.display_name.toLowerCase().includes(term) ||
      employee.login_identifier.toLowerCase().includes(term) ||
      employee.role.toLowerCase().includes(term)
    );
  });

  const activeCount = employees.filter((item) => item.is_active).length;

  return (
    <div className="space-y-6 text-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Employee Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage employee accounts, access roles, and passwords.
          </p>
        </div>

        <button
          onClick={loadEmployees}
          disabled={loading || saving}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500">Total Employees</span>
            <Users className="text-slate-400" size={20} />
          </div>
          <p className="mt-3 text-3xl font-bold">{employees.length}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500">Active Accounts</span>
            <ShieldCheck className="text-emerald-500" size={20} />
          </div>
          <p className="mt-3 text-3xl font-bold">{activeCount}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500">Inactive Accounts</span>
            <Users className="text-slate-400" size={20} />
          </div>
          <p className="mt-3 text-3xl font-bold">
            {employees.length - activeCount}
          </p>
        </div>
      </div>

      {temporaryPassword && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-amber-900">
                Temporary Password Generated
              </h3>
              <p className="mt-1 text-sm text-amber-800">
                Give this password securely to {passwordEmployee}. It will be
                required to change the password on first login.
              </p>
            </div>

            <button
              onClick={() => {
                setTemporaryPassword('');
                setPasswordEmployee('');
              }}
              className="text-sm font-semibold text-amber-900 underline"
            >
              Close
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <code className="rounded-lg border border-amber-200 bg-white px-4 py-3 text-lg font-bold tracking-wider text-slate-900">
              {temporaryPassword}
            </code>

            <button
              onClick={copyPassword}
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-700"
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'Copied' : 'Copy Password'}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-1">
          <div className="mb-5 flex items-center gap-2">
            <UserPlus size={20} className="text-slate-600" />
            <h2 className="font-bold text-slate-900">Add New Employee</h2>
          </div>

          <form onSubmit={createEmployee} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Employee Name
              </label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Enter full name"
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-slate-500"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Employee Login ID
              </label>
              <input
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="Example: cashier01"
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-slate-500"
                required
              />
              <p className="mt-1 text-xs text-slate-400">
                Owner-defined ID. No automatic NEXO prefix.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Employee Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as EmployeeRole)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-slate-500"
              >
                {roles.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="animate-spin" size={17} />
              ) : (
                <UserPlus size={17} />
              )}
              Create Employee Account
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-2">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900">Employee Accounts</h2>

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-500 sm:w-56"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="animate-spin" size={18} />
              Loading employees...
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No employee accounts found.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEmployees.map((employee) => (
                <div
                  key={employee.user_id}
                  className="rounded-lg border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-900">
                        {employee.display_name}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        Login ID: {employee.login_identifier}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Role:{' '}
                        {roles.find((r) => r.value === employee.role)?.label ||
                          employee.role}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          employee.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {employee.is_active ? 'Active' : 'Inactive'}
                      </span>

                      {employee.must_change_password && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                          Password Change Required
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <button
                      onClick={() => updateEmployee(employee)}
                      disabled={saving}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Pencil size={14} />
                      Edit
                    </button>

                    <button
                      onClick={() => resetPassword(employee)}
                      disabled={saving || !employee.is_active}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
                    >
                      <KeyRound size={14} />
                      Reset Password
                    </button>

                    <button
                      onClick={() => toggleStatus(employee)}
                      disabled={saving}
                      className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium disabled:opacity-50 ${
                        employee.is_active
                          ? 'border-red-200 text-red-600 hover:bg-red-50'
                          : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      <Power size={14} />
                      {employee.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
