import React, { useState } from 'react';
import { KeyRound, Eye, EyeOff } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { AdminUser } from '../types.ts';

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  rto_officer: 'RTO Officer',
  inspector: 'Inspector',
  clerk: 'RTO Clerk',
};

export function SettingsView({
  admin,
  onToast,
}: {
  admin: AdminUser;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      onToast('error', 'New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      onToast('success', 'Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Account Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review your profile information and update your account password.
        </p>
      </div>

      <div className="max-w-xl space-y-4">
        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">Profile Information</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-b border-slate-200 pb-5">
            <div>
              <span className="text-slate-500 block">Full Name</span>
              <span className="font-semibold text-slate-900">{admin.full_name}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Username</span>
              <span className="font-mono text-blue-700">{admin.username}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Email</span>
              <span className="text-slate-800">{admin.email}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Role</span>
              <span className="font-medium text-slate-800">{ROLE_LABELS[admin.role] ?? admin.role}</span>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-800">Change Password</div>
              <button
                type="button"
                onClick={() => setShowPasswords((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800"
              >
                {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{showPasswords ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">New Password (min 8 chars)</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Confirm New Password</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
