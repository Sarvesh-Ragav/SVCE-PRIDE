import { createClient } from "@supabase/supabase-js";
import { CONFIG } from "./config";

export const supabase = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: typeof window !== "undefined" ? window.localStorage : undefined,
    // Avoid rare Web Lock deadlocks that can leave getSession / INITIAL_SESSION hanging.
    lock: async (_name, _acquireTimeout, fn) => fn()
  }
});
