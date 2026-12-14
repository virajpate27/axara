// Untyped handle on the same Supabase client, used for tables/functions added after types.ts was generated
// (site_settings, audit_log, dev_* RPCs ...). Same session, same RLS - this does not bypass anything.
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './client';

export const sb = supabase as unknown as SupabaseClient<any, 'public', any>;
