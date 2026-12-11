(async () => {
  const supabase = window.AppSupabase;
  const status = document.querySelector("#status");
  const section = document.querySelector("#cancellation");
  if (!supabase.configured) {
    status.textContent = "Die Anwendung ist noch nicht konfiguriert.";
    status.className = "notice error";
    return;
  }
  const token = new URLSearchParams(location.hash.slice(1)).get("token");
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    status.textContent = "Dieser Abmeldelink ist ungültig.";
    status.className = "notice error";
    return;
  }

  async function sha256Hex(text) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2,"0")).join("");
  }

  try {
    const hash = await sha256Hex(token);
    const { data, error } = await supabase.client.rpc("get_cancellation_details", { p_token_hash: hash });
    if (error) throw error;
    document.querySelector("#details").innerHTML = `
      <strong>${window.AppUtils.escapeHtml(data.event_name)}</strong>
      <br>${window.AppUtils.formatDate(data.date)}
      ${data.label ? ` – ${window.AppUtils.escapeHtml(data.label)}` : ""}
      <br>${window.AppUtils.escapeHtml(data.shift_name)}
      <br>${window.AppUtils.formatTime(data.start_time)}–${window.AppUtils.formatTime(data.end_time)} Uhr`;
    status.hidden = true;
    section.hidden = false;

    document.querySelector("#cancel-confirm").addEventListener("click", async event => {
      event.currentTarget.disabled = true;
      try {
        const { error: cancelError } = await supabase.client.rpc("cancel_registration", { p_token_hash: hash });
        if (cancelError) throw cancelError;
        section.innerHTML = "<h1>Anmeldung gelöscht</h1><p>Deine Anmeldung wurde erfolgreich zurückgenommen. Vielen Dank für deine Rückmeldung!</p>";
      } catch (cancelError) {
        status.hidden = false;
        status.className = "notice error";
        status.textContent = window.AppUtils.errorText(window.AppUtils.errorCode(cancelError));
      }
    });
  } catch (error) {
    status.className = "notice error";
    status.textContent = window.AppUtils.errorText(window.AppUtils.errorCode(error));
  }
})();
