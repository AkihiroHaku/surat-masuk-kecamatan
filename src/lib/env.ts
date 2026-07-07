export const env = {
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? "SIPERSUM AI",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  storageBucket: process.env.SUPABASE_STORAGE_BUCKET ?? "surat-masuk",
  sessionSecret: process.env.SESSION_SECRET ?? (() => {
    if (typeof process !== "undefined" && process.env.NODE_ENV !== "production") {
      console.warn("[env] SESSION_SECRET tidak diatur, menggunakan fallback development (tidak aman untuk production)");
    }
    return "development-secret-change-me";
  })(),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  googleVisionApiKey: process.env.GOOGLE_VISION_API_KEY ?? "",
  openRouterApiKey: process.env.OPENROUTER_API_KEY ?? "",
};

export const hasSupabase = Boolean(env.supabaseUrl && env.supabaseAnonKey);
