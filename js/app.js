(async () => {
  const status = document.querySelector("#status");
  const eventNode = document.querySelector("#event");
  const dialog = document.querySelector("#registration-dialog");
  const form = document.querySelector("#registration-form");
  const supabase = window.AppSupabase;
  let selectedShift = null;
  let eventData = null;

  function showError(message) {
    status.textContent = message;
    status.className = "notice error";
  }

  if (!supabase.configured) {
    showError("Die Anwendung ist noch nicht konfiguriert. Bitte trage die Supabase-Daten in js/config.js ein.");
    return;
  }

  const slug = new URLSearchParams(location.search).get("event");
  if (!slug) {
    showError("Keine Veranstaltungskennung angegeben.");
    return;
  }

  try {
    const { data, error } = await supabase.client.rpc("get_public_event", { p_slug: slug });
    if (error) throw error;
    eventData = data;
    renderEvent();
  } catch (error) {
    showError(window.AppUtils.errorText(window.AppUtils.errorCode(error)));
  }

  function renderEvent() {
    const event = eventData.event;
    status.textContent = "";
    status.hidden = true;
    eventNode.innerHTML = `
      <header class="event-header">
        <h1>${window.AppUtils.escapeHtml(event.name)}</h1>
        <p>${window.AppUtils.escapeHtml(event.description)}</p>
      </header>
      ${eventData.days.map(day => `
        <section class="day">
          <h2>${window.AppUtils.formatDate(day.date)}${day.label ? ` – ${window.AppUtils.escapeHtml(day.label)}` : ""}</h2>
          <div class="shift-grid">
            ${day.shifts.map(shift => renderShift(shift)).join("")}
          </div>
        </section>
      `).join("")}`;
  }

  function renderShift(shift) {
    const count = Number(shift.count || 0);
    const remaining = shift.capacity - count;
    let statusClass = "closed";
    let statusText = "Geschlossen";
    if (shift.active && shift.registration_open) {
      if (remaining <= 0) { statusClass = "full"; statusText = "Vollständig belegt"; }
      else if (remaining <= Math.max(1, Math.floor(shift.capacity / 3))) { statusClass = "few"; statusText = `Nur noch ${remaining} Platz/Plätze frei`; }
      else { statusClass = "free"; statusText = `${remaining} Plätze frei`; }
    }
    const helpers = shift.helpers?.length
      ? `<ul>${shift.helpers.map(helper => `<li>${window.AppUtils.escapeHtml(helper.first_name)} ${window.AppUtils.escapeHtml(helper.last_name)}</li>`).join("")}</ul>`
      : "<p>Noch keine Helfer angemeldet.</p>";
    const canRegister = shift.active && shift.registration_open && remaining > 0 && eventData.event.registration_open;
    return `
      <article class="shift-card">
        <h3>${window.AppUtils.escapeHtml(shift.name)}</h3>
        <p>${window.AppUtils.formatTime(shift.start_time)}–${window.AppUtils.formatTime(shift.end_time)} Uhr</p>
        <p><strong>${count} / ${shift.capacity}</strong> Helfer</p>
        <p class="status ${statusClass}">${statusText}</p>
        <div class="helpers"><strong>Angemeldet</strong>${helpers}</div>
        <button type="button" data-shift-id="${shift.id}" ${canRegister ? "" : "disabled"}>
          ${canRegister ? "Ich helfe mit" : "Nicht verfügbar"}
        </button>
      </article>`;
  }

  eventNode.addEventListener("click", event => {
    const button = event.target.closest("[data-shift-id]");
    if (!button) return;
    const shiftId = button.dataset.shiftId;
    for (const day of eventData.days) {
      selectedShift = day.shifts.find(shift => shift.id === shiftId);
      if (selectedShift) break;
    }
    document.querySelector("#registration-shift").textContent =
      `${selectedShift.name}, ${window.AppUtils.formatTime(selectedShift.start_time)}–${window.AppUtils.formatTime(selectedShift.end_time)} Uhr`;
    dialog.showModal();
  });

  document.querySelector("#registration-close").addEventListener("click", () => dialog.close());

  async function randomBytes(length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  }

  async function sha256Hex(text) {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2,"0")).join("");
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    try {
      const values = new FormData(form);
      const firstName = String(values.get("first_name")).trim();
      const lastName = String(values.get("last_name")).trim();
      if (!firstName || !lastName) throw new Error("INVALID_INPUT");
      if (/[\\u0000-\\u001F]/.test(firstName + lastName)) throw new Error("INVALID_INPUT");
      const token = await randomBytes(32);
      const hash = await sha256Hex(token);
      const { error } = await supabase.client.rpc("register_for_shift", {
        p_shift_id: selectedShift.id,
        p_first_name: firstName,
        p_last_name: lastName,
        p_cancel_token_hash: hash
      });
      if (error) throw error;
      dialog.close();
      const cancelLink = new URL("./cancel.html", document.baseURI);
      cancelLink.hash = `token=${token}`;
      document.querySelector("#cancel-link").value = cancelLink.toString();
      document.querySelector("#success-text").textContent =
        `Du wurdest erfolgreich für die Schicht ${selectedShift.name} eingetragen.`;
      document.querySelector("#success-dialog").showModal();
      form.reset();
      const { data } = await supabase.client.rpc("get_public_event", { p_slug: slug });
      if (data) { eventData = data; renderEvent(); }
    } catch (error) {
      const code = error.message?.match(/([A-Z_]{4,})$/)?.[1] || "UNEXPECTED";
      showError(window.AppUtils.errorText(code));
    } finally {
      submit.disabled = false;
    }
  });

  document.querySelector("#success-close").addEventListener("click", () => document.querySelector("#success-dialog").close());
  document.querySelector("#copy-link").addEventListener("click", async () => {
    await navigator.clipboard.writeText(document.querySelector("#cancel-link").value);
  });
  document.querySelector("#share-link").addEventListener("click", async () => {
    if (!navigator.share) return;
    await navigator.share({ title: "Persönlicher Abmeldelink", url: document.querySelector("#cancel-link").value });
  });
})();
