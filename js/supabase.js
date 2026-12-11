window.AppSupabase = (() => {
  const config = window.APP_CONFIG;
  if (!window.supabase) throw new Error("Supabase-Bibliothek konnte nicht geladen werden.");
  if (config.supabaseUrl.includes("YOUR_PROJECT") || config.supabasePublishableKey.includes("YOUR_")) {
    return { client: null, configured: false };
  }
  return {
    client: window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey),
    configured: true
  };
})();
