// Public Supabase settings (safe to commit: the anon key is designed for browsers; RLS protects the data).
// Leave empty to run in PREVIEW mode (nothing is saved anywhere).
// Never put the service_role key or the database password here.
window.DAFTER_CONFIG = {
  SUPABASE_URL: "https://qeqndicpzvziqgurjckz.supabase.co",       // e.g. https://xxxx.supabase.co
  SUPABASE_ANON_KEY: "sb_publishable_W9lS5zCUe9eRLkY_2Vn5DQ_eeLhT6i0",   // Project Settings > API > anon public
  VAPID_PUBLIC_KEY: "BC8d0XaT0634PhYC0bh0qKvGivYOlWCM1cLTE8Zc0Q0VsEs-N45KlpSIqEV_te-cqcpkuhEkmmJ1b0r_a6GoxUM"   // public key for phone notifications (made with tools/make-vapid-keys.html). Safe to commit. NEVER put the private key here.
};
