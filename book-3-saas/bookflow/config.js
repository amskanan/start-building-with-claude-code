// Your Supabase project details.
// Find them in Supabase: Project Settings > API Keys (publishable key) and Data API (project URL).
// The publishable key is safe to put in a website. NEVER put the secret key here.
export const SUPABASE_URL = "https://YOUR-PROJECT.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_YOUR-KEY";

// While the values above are placeholders, the app runs in DEMO MODE:
// sample data saved in your browser only, so you can look around.
export const DEMO_MODE = SUPABASE_URL.includes("YOUR-PROJECT");
