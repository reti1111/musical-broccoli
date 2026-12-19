import { createClient } from '@supabase/supabase-js';

// Publishable keys are intended for browser use. Database access is still protected by RLS.
export const SUPABASE_URL = 'https://rksfgxgrmcwsulkmmnmk.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_83zA8RdoEwqVaMKFvC-frg_6IRcjjqk';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
  realtime: {
    params: { eventsPerSecond: 8 },
  },
});
