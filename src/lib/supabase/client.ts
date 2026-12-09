import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Supabase publishable keys are intended for browser clients.
// Keep these public project settings as fallbacks when Cloudflare Pages
// does not inject build-time variables into Vite.
const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  'https://vhwoehyydvgkkooozzrt.supabase.co';

const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_g0jgql2b6ZgKnym2GrVINw_OAU2b1Pk';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseKey &&
  supabaseUrl !== 'https://your-project-id.supabase.co' &&
  !supabaseUrl.includes('placeholder')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
