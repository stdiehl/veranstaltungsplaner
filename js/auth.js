window.AdminAuth = (() => {
  const supabase = window.AppSupabase;
  async function getSession() {
    if (!supabase.configured) return null;
    const { data } = await supabase.client.auth.getSession();
    return data.session;
  }
  async function requireAdmin() {
    const session = await getSession();
    if (!session) {
      location.replace("./login.html");
      return null;
    }
    const { data, error } = await supabase.client.rpc("is_admin");
    if (error || data !== true) {
      await supabase.client.auth.signOut();
      location.replace("./login.html");
      return null;
    }
    return session;
  }
  return { getSession, requireAdmin };
})();

if (document.querySelector("#login-form")) {
  document.querySelector("#login-form").addEventListener("submit", async event => {
    event.preventDefault();
    const supabase = window.AppSupabase;
    const status = document.querySelector("#login-status");
    const values = new FormData(event.currentTarget);
    if (!supabase.configured) {
      status.textContent = "Supabase ist noch nicht konfiguriert.";
      return;
    }
    const { error } = await supabase.client.auth.signInWithPassword({
      email: String(values.get("email")),
      password: String(values.get("password"))
    });
    if (error) {
      status.textContent = "Anmeldung fehlgeschlagen.";
      return;
    }
    const { data } = await supabase.client.rpc("is_admin");
    if (data !== true) {
      await supabase.client.auth.signOut();
      status.textContent = "Dieses Konto ist kein Administrator.";
      return;
    }
    location.replace("./admin.html");
  });
}
