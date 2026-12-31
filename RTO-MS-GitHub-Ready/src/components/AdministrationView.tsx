import React, { useEffect, useMemo, useState } from 'react';
import { UserPlus, Download, Upload, Database, ShieldCheck, Search, X, Pencil, Trash2 } from 'lucide-react';
import { apiDownload, apiRequest } from '../api/client.ts';
import type { ActivityLog, AdminRole, AdminUser } from '../types.ts';
import { Modal } from './ui/Modal.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { StatusTag } from './ui/StatusTag.tsx';

interface AdministrationViewProps {
  currentAdmin: AdminUser;
  onAdminUpdated?: (admin: AdminUser) => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin',
  rto_officer: 'RTO Officer',
  inspector: 'Inspector',
  clerk: 'Clerk',
};

export function AdministrationView({ currentAdmin, onAdminUpdated, onToast }: AdministrationViewProps) {
  const [tab, setTab] = useState<'users' | 'logs' | 'database'>(
    currentAdmin.role === 'super_admin' ? 'users' : 'logs'
  );
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [dbStats, setDbStats] = useState<{
    dbSizeBytes: number;
    tables: Array<{ table: string; count: number }>;
  } | null>(null);

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AdminRole>('rto_officer');

  const [editTarget, setEditTarget] = useState<AdminUser | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<AdminRole>('rto_officer');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [loadingUsers, setLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [loadingDb, setLoadingDb] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [pendingRestoreJson, setPendingRestoreJson] = useState<unknown | null>(null);
  const [restoring, setRestoring] = useState(false);

  const isSuperAdmin = currentAdmin.role === 'super_admin';
  const canViewLogs = currentAdmin.role === 'super_admin' || currentAdmin.role === 'rto_officer';

  const loadUsers = async () => {
    if (!isSuperAdmin) return;
    setLoadingUsers(true);
    setUsersError(null);
    try {
      const res = await apiRequest<{ users: AdminUser[] }>('/api/admin/users');
      setUsers(res.users);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load user accounts.';
      setUsersError(msg);
      onToast('error', msg);
    } finally {
      setLoadingUsers(false);
    }
  };

  const loadLogs = async () => {
    if (!canViewLogs) return;
    setLoadingLogs(true);
    setLogsError(null);
    try {
      const res = await apiRequest<{ logs: ActivityLog[] }>('/api/admin/activity-logs');
      setLogs(res.logs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load activity logs.';
      setLogsError(msg);
      onToast('error', msg);
    } finally {
      setLoadingLogs(false);
    }
  };

  const loadDbStats = async () => {
    if (!isSuperAdmin) return;
    setLoadingDb(true);
    setDbError(null);
    try {
      const res = await apiRequest<{ dbSizeBytes: number; tables: Array<{ table: string; count: number }> }>(
        '/api/admin/database/stats'
      );
      setDbStats(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load database statistics.';
      setDbError(msg);
      onToast('error', msg);
    } finally {
      setLoadingDb(false);
    }
  };

  useEffect(() => {
    if (tab === 'users') loadUsers();
    if (tab === 'logs') loadLogs();
    if (tab === 'database') loadDbStats();
  }, [tab]);

  const activeSuperAdminCount = useMemo(
    () => users.filter((u) => u.role === 'super_admin' && u.is_active === 1).length,
    [users]
  );

  const filteredUsers = useMemo(() => {
    const term = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (!term) return true;
      return (
        u.username.toLowerCase().includes(term) ||
        u.full_name.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term) ||
        (ROLE_LABELS[u.role] ?? u.role).toLowerCase().includes(term)
      );
    });
  }, [users, userSearch, roleFilter]);

  const hasActiveFilters = userSearch.trim().length > 0 || roleFilter !== '';

  const clearFilters = () => {
    setUserSearch('');
    setRoleFilter('');
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ username, full_name: fullName, email, password, role }),
      });
      onToast('success', `Created user account ${username}.`);
      setCreateOpen(false);
      setUsername('');
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('rto_officer');
      loadUsers();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create user.');
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (u: AdminUser) => {
    setEditTarget(u);
    setEditUsername(u.username);
    setEditFullName(u.full_name);
    setEditEmail(u.email);
    setEditRole(u.role);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      const res = await apiRequest<{ user: AdminUser }>(`/api/admin/users/${editTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          username: editUsername.trim().toLowerCase(),
          full_name: editFullName.trim(),
          email: editEmail.trim().toLowerCase(),
          role: editRole,
        }),
      });
      onToast('success', `Updated user account ${res.user.username}.`);
      if (res.user.id === currentAdmin.id) {
        onAdminUpdated?.(res.user);
      }
      setEditTarget(null);
      loadUsers();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update user.');
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleUserActive = async (u: AdminUser) => {
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: u.is_active === 1 ? 0 : 1 }),
      });
      onToast('success', `${u.is_active === 1 ? 'Disabled' : 'Enabled'} account ${u.username}.`);
      loadUsers();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const confirmDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/users/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', `Deleted user account ${deleteTarget.username}.`);
      setDeleteTarget(null);
      loadUsers();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete user.');
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadSqlite = async () => {
    try {
      await apiDownload('/api/admin/database/backup-sqlite', `rto_ms_${new Date().toISOString().slice(0, 10)}.db`);
      onToast('success', 'SQLite database backup downloaded.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'SQLite backup failed.');
    }
  };

  const handleDownloadJson = async () => {
    try {
      await apiDownload('/api/admin/database/backup-json', `rto_ms_backup_${new Date().toISOString().slice(0, 10)}.json`);
      onToast('success', 'JSON backup snapshot downloaded.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'JSON backup failed.');
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        setPendingRestoreJson(parsed);
      } catch {
        onToast('error', 'Selected file is not valid JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmRestore = async () => {
    if (!pendingRestoreJson) return;
    setRestoring(true);
    try {
      await apiRequest('/api/admin/database/restore-json', {
        method: 'POST',
        body: JSON.stringify(pendingRestoreJson),
      });
      onToast('success', 'Database restored successfully from backup.');
      setPendingRestoreJson(null);
      loadDbStats();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setRestoring(false);
    }
  };

  if (!isSuperAdmin && !canViewLogs) {
    return (
      <div className="rounded-lg border border-amber-200 bg-white p-6 text-sm text-amber-900">
        Administrative controls require RTO Officer or Super Admin role permissions.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">System Administration</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage staff user accounts, inspect activity audit logs, and perform database backups &amp; restores.
          </p>
        </div>
        {isSuperAdmin && tab === 'users' && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap self-start sm:self-auto"
          >
            <UserPlus className="h-4 w-4" />
            <span>Create User</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-200/70 p-1 w-fit">
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
              tab === 'users' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            User Management
          </button>
        )}
        {canViewLogs && (
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
              tab === 'logs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Activity Audit Logs
          </button>
        )}
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setTab('database')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
              tab === 'database' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Database Backup &amp; Restore
          </button>
        )}
      </div>

      {tab === 'users' && isSuperAdmin && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by username, full name, email, or role..."
                className="w-full rounded-md border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="">All Roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="rto_officer">RTO Officer</option>
              <option value="inspector">Inspector</option>
              <option value="clerk">Clerk</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <tr>
                    <th className="px-5 py-3">Username</th>
                    <th className="px-4 py-3">Full Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Account Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingUsers ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                        Loading user accounts...
                      </td>
                    </tr>
                  ) : usersError ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center">
                        <div className="text-red-700 font-medium mb-2">{usersError}</div>
                        <button
                          type="button"
                          onClick={loadUsers}
                          className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Retry
                        </button>
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                        <div>{hasActiveFilters ? 'No user accounts match your search.' : 'No user accounts found.'}</div>
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={clearFilters}
                            className="mt-2 inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Clear Filters
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isSelf = u.id === currentAdmin.id;
                      const isLastSuper = u.role === 'super_admin' && u.is_active === 1 && activeSuperAdminCount <= 1;
                      const deleteDisabled = isSelf || isLastSuper;
                      const deleteTitle = isSelf
                        ? 'You cannot delete your own account'
                        : isLastSuper
                          ? 'Cannot delete the last active Super Admin'
                          : `Delete ${u.username}`;

                      return (
                        <tr key={u.id} className="hover:bg-slate-50/80">
                          <td className="px-5 py-3 font-mono font-medium text-blue-700 whitespace-nowrap">
                            <span>{u.username}</span>
                            {isSelf && <span className="ml-1.5 text-[11px] font-sans text-slate-400">(you)</span>}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">{u.full_name}</td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{u.email}</td>
                          <td className="px-4 py-3 text-slate-800 whitespace-nowrap">
                            {ROLE_LABELS[u.role] ?? u.role}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <StatusTag status={u.is_active === 1 ? 'Active' : 'Disabled'} />
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Edit</span>
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => toggleUserActive(u)}
                                  className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                                >
                                  {u.is_active === 1 ? 'Disable' : 'Enable'}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={deleteDisabled}
                                title={deleteTitle}
                                onClick={() => setDeleteTarget(u)}
                                className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'logs' && canViewLogs && (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-5 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingLogs ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                      Loading activity logs...
                    </td>
                  </tr>
                ) : logsError ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center">
                      <div className="text-red-700 font-medium mb-2">{logsError}</div>
                      <button
                        type="button"
                        onClick={loadLogs}
                        className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Retry
                      </button>
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                      No activity logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">{l.created_at}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{l.admin_username}</td>
                      <td className="px-4 py-3 text-slate-600">{l.module}</td>
                      <td className="px-4 py-3 text-slate-900">{l.action}</td>
                      <td className="px-4 py-3 font-mono text-blue-700">{l.entity_ref ?? '—'}</td>
                      <td className="px-5 py-3 text-slate-600">{l.details ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'database' && isSuperAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center gap-2.5">
              <Database className="h-5 w-5 text-blue-700" />
              <h2 className="text-base font-semibold text-slate-900">Backup &amp; Restore Controls</h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Download a full binary database snapshot (<code className="font-mono">.db</code>) or a structured JSON backup, or restore domain records from a verified JSON backup file.
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleDownloadSqlite}
                className="w-full flex items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-800"
              >
                <Download className="h-4 w-4" />
                <span>Download Database Backup (.db)</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadJson}
                className="w-full flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                <span>Export JSON Snapshot (.json)</span>
              </button>

              <label className="w-full flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer">
                <Upload className="h-4 w-4" />
                <span>Restore from JSON Backup</span>
                <input type="file" accept=".json,application/json" onChange={handleFilePick} className="hidden" />
              </label>
            </div>

            {dbStats && (
              <div className="border-t border-slate-200 pt-4 text-xs text-slate-600 flex items-center justify-between">
                <span>Database File Size</span>
                <span className="font-mono font-semibold text-slate-900">
                  {(dbStats.dbSizeBytes / 1024).toFixed(1)} KB
                </span>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <h2 className="text-base font-semibold text-slate-900">System Data Tables (14 Core Tables)</h2>
            </div>
            {loadingDb ? (
              <div className="p-6 text-center text-xs text-slate-500">Loading table counts...</div>
            ) : dbError ? (
              <div className="p-6 text-center text-xs">
                <div className="text-red-700 font-medium mb-2">{dbError}</div>
                <button
                  type="button"
                  onClick={loadDbStats}
                  className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Retry
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px bg-slate-200">
                {dbStats?.tables.map((t) => (
                  <div key={t.table} className="bg-white px-5 py-3 flex items-center justify-between text-xs">
                    <span className="font-mono text-slate-800">{t.table}</span>
                    <span className="font-mono font-semibold tabular-nums text-blue-700">{t.count} rows</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create User Modal */}
      <Modal open={createOpen} title="Create Staff User Account" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as AdminRole)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="rto_officer">RTO Officer</option>
                <option value="inspector">Inspector</option>
                <option value="clerk">Clerk</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Initial Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={creating}
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {creating ? 'Creating...' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editTarget)}
        title="Edit User Account"
        subtitle="Update account identity and role permissions. Existing password remains unchanged."
        onClose={() => !savingEdit && setEditTarget(null)}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <select
                value={editRole}
                disabled={
                  Boolean(editTarget) &&
                  editTarget!.role === 'super_admin' &&
                  editTarget!.is_active === 1 &&
                  activeSuperAdminCount <= 1
                }
                onChange={(e) => setEditRole(e.target.value as AdminRole)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="super_admin">Super Admin</option>
                <option value="rto_officer">RTO Officer</option>
                <option value="inspector">Inspector</option>
                <option value="clerk">Clerk</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={editFullName}
              onChange={(e) => setEditFullName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={savingEdit}
              onClick={() => setEditTarget(null)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete User Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete User Account"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete user "${deleteTarget.username}" (${deleteTarget.full_name})? All active sessions for this user will be revoked immediately and the deletion will be recorded in Activity Audit Logs.`
            : ''
        }
        confirmLabel="Delete User"
        loading={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDeleteUser}
      />

      <ConfirmDialog
        open={Boolean(pendingRestoreJson)}
        title="Restore Database from JSON Backup"
        message="Restoring a backup replaces all current applicant, licence, vehicle, insurance, PUC, fine, and payment records with the contents of the uploaded snapshot. Administrator accounts remain preserved."
        confirmLabel="Restore Snapshot"
        loading={restoring}
        onCancel={() => setPendingRestoreJson(null)}
        onConfirm={confirmRestore}
      />
    </div>
  );
}
