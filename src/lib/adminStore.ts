import type { Account, AccountRole, AdminData } from '../types/admin';
import { fetchAllLeads } from './leadsStore';
import { fetchAllRecordings } from './recordingsStore';
import { supabase } from './supabase';

// Reads for the admin console. Everything here is read-only: the database lets the admin read
// every account's rows (supabase/admin.sql) but change none of them.

const db = () => {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
};

// The signed-in user's role. Anything unexpected (admin.sql not run yet, offline) means staff.
export async function fetchRole(userId: string): Promise<AccountRole> {
  try {
    const { data, error } = await db().from('profiles').select('role').eq('id', userId).maybeSingle();
    if (error) throw error;
    return data?.role === 'admin' ? 'admin' : 'staff';
  } catch (err) {
    console.warn('Could not read the account role; continuing as staff.', err);
    return 'staff';
  }
}

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  role: string | null;
  created_at: string;
}

async function fetchAccounts(): Promise<Account[]> {
  const { data, error } = await db()
    .from('profiles')
    .select('id, full_name, email, phone, role, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data as ProfileRow[]).map((row) => ({
    id: row.id,
    name: row.full_name?.trim() || row.email || 'Unnamed account',
    email: row.email || '',
    phone: row.phone || undefined,
    role: row.role === 'admin' ? 'admin' : 'staff',
    joined: row.created_at.slice(0, 10),
  }));
}

export async function fetchAdminData(): Promise<AdminData> {
  const [accounts, leads, recordings] = await Promise.all([fetchAccounts(), fetchAllLeads(), fetchAllRecordings()]);

  // Rows whose account has no profile (removed by hand) still show, under a placeholder
  const known = new Set(accounts.map((a) => a.id));
  const orphans = [...new Set([...leads, ...recordings].map((row) => row.ownerId))].filter((id) => !known.has(id));
  orphans.forEach((id) => accounts.push({ id, name: 'Deleted account', email: '', role: 'staff', joined: '' }));

  return { accounts, leads, recordings };
}
