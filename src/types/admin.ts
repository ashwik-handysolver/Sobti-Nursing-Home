import type { ClientLead, MeetingRecording } from './meeting';

export type AccountRole = 'staff' | 'admin';

// Someone who has signed up to the app (a row of the profiles table)
export interface Account {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: AccountRole;
  joined: string; // YYYY-MM-DD
}

// Rows read across every account carry the id of the account they belong to
export type Owned<T> = T & { ownerId: string };
export type OwnedLead = Owned<ClientLead>;
export type OwnedRecording = Owned<MeetingRecording>;

// Everything the admin console shows
export interface AdminData {
  accounts: Account[];
  leads: OwnedLead[];
  recordings: OwnedRecording[];
}
