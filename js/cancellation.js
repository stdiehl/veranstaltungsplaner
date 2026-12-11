(async () => {
  const supabase = window.AppSupabase;
  const status = document.querySelector("#status");
  const section = document.querySelector("#cancellation");
  if (!supabase.configured) {
    status.textContent = "Die Anwendung ist noch nicht konfiguriert.";
    status.className = "notice error";
    return;
  }
  const params = new URLSearchParams(location.hash.slice(1));
  const token = params.get("token");
  const kind = params.get("kind");
  const donation = kind === "donation";
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token) || (kind !== null && !donation)) {
    status.textContent = "Dieser Abmeldelink ist ungültig.";
    status.className = "notice error";
    return;
  }

  try {
    const hash = await window.AppUtils.tokenHash(token);
    const { data, error } = await supabase.client.rpc(
      donation ? "get_donation_cancellation_details" : "get_cancellation_details", { p_token_hash: hash });
    if (error) throw error;
    if (donation) {
      section.querySelector("h1").textContent = "Spendenzusage zurücknehmen";
      document.querySelector("#cancel-confirm").textContent = "Spendenzusage zurücknehmen";
      section.querySelector("p").textContent = "Möchtest du deine Spendenzusage wirklich zurücknehmen?";
    }
    document.querySelector("#details").innerHTML = `
      <strong>${window.AppUtils.escapeHtml(data.event_name)}</strong>
      <br>${window.AppUtils.formatDate(data.date)}
      ${data.label ? ` – ${window.AppUtils.escapeHtml(data.label)}` : ""}
      <br>${window.AppUtils.escapeHtml(data.shift_name)}
      ${donation ? `<br>Deine Spende: ${window.AppUtils.escapeHtml(data.item_description)}` : ""}
      <br>${window.AppUtils.formatTime(data.start_time)}–${window.AppUtils.formatTime(data.end_time)} Uhr`;
    status.hidden = true;
    section.hidden = false;

    document.querySelector("#cancel-confirm").addEventListener("click", async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const { error: cancelError } = await supabase.client.rpc(
          donation ? "cancel_donation" : "cancel_registration", { p_token_hash: hash });
        if (cancelError) throw cancelError;
        section.innerHTML = donation ?
          "<h1>Spendenzusage gelöscht</h1><p>Deine Spendenzusage wurde zurückgenommen. Vielen Dank für deine Rückmeldung!</p>" :
          "<h1>Anmeldung gelöscht</h1><p>Deine Anmeldung wurde erfolgreich zurückgenommen. Vielen Dank für deine Rückmeldung!</p>";
      } catch (cancelError) {
        status.hidden = false;
        status.className = "notice error";
        status.textContent = window.AppUtils.errorText(window.AppUtils.errorCode(cancelError));
        button.disabled = false;
      }
    });
  } catch (error) {
    status.className = "notice error";
    status.textContent = window.AppUtils.errorText(window.AppUtils.errorCode(error));
  }
})();
