// Supabase client (project "voyage", Seoul). The publishable key is meant to ship in the page:
// what each player can read or write is enforced by row-level security on the database.
import { createClient } from '@supabase/supabase-js';

const ENV = import.meta.env || {}; // Vite fills this in; plain Node (the tests) has none
export const SUPABASE_URL = ENV.VITE_SUPABASE_URL || 'https://vlrbzvcypflcemxvygzw.supabase.co';
const KEY = ENV.VITE_SUPABASE_KEY || 'sb_publishable_tQLxRRHW3i92l7ZPNOyxXA_zqY9eoca';

export const supabase = createClient(SUPABASE_URL, KEY, {
  auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
});
