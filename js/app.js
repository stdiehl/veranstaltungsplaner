(async () => {
  const status = document.querySelector("#status");
  const eventNode = document.querySelector("#event");
  const dialog = document.querySelector("#registration-dialog");
  const form = document.querySelector("#registration-form");
  const supabase = window.AppSupabase;
  let selectedShift = null;
  let selectedDonation = null;
  let eventData = null;
  let donations = [];

  function showError(message) {
    status.hidden = false;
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
    await loadEvent();
    renderEvent();
  } catch (error) {
    showError(window.AppUtils.errorText(window.AppUtils.errorCode(error)));
  }

  async function loadEvent() {
    const [eventResult, donationResult] = await Promise.all([
      supabase.client.rpc("get_public_event", { p_slug: slug }),
      supabase.client.rpc("get_public_donations", { p_slug: slug })
    ]);
    if (eventResult.error) throw eventResult.error;
    if (donationResult.error) throw donationResult.error;
    eventData = eventResult.data;
    eventData.days = window.AppUtils.earliestDateFirst(eventData.days);
    donations = donationResult.data;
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
          ${donations.some(donation => donation.event_day_id === day.id) ? `
            <h3>Spenden gesucht</h3>
            <div class="shift-grid">
              ${donations.filter(donation => donation.event_day_id === day.id).map(renderDonation).join("")}
            </div>` : ""}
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

  function renderDonation(donation) {
    const remaining = Math.max(0, donation.capacity - donation.count);
    const open = eventData.event.registration_open && donation.registration_open;
    const canRegister = open && remaining > 0;
    const statusClass = !open ? "closed" : remaining === 0 ? "full" : "free";
    const statusText = !open ? "Zusagen geschlossen" : remaining === 0 ? "Alle Spenden zugesagt" : `${remaining} Spende(n) fehlen noch`;
    return `
      <article class="shift-card">
        <h3>${window.AppUtils.escapeHtml(donation.name)}</h3>
        <p>${window.AppUtils.escapeHtml(donation.description)}</p>
        <p>Abgabe: ${window.AppUtils.formatTime(donation.start_time)}–${window.AppUtils.formatTime(donation.end_time)} Uhr</p>
        <p><strong>${donation.count} / ${donation.capacity}</strong> Spenden zugesagt</p>
        <p class="status ${statusClass}">${statusText}</p>
        <div class="helpers"><strong>Spendenzusagen</strong>
          ${donation.donors.length ? `<ul>${donation.donors.map(donor =>
            `<li>${window.AppUtils.escapeHtml(donor.first_name)} ${window.AppUtils.escapeHtml(donor.last_name)}:
            ${window.AppUtils.escapeHtml(donor.item_description)}</li>`).join("")}</ul>` : "<p>Noch keine Spenden zugesagt.</p>"}
        </div>
        <button type="button" data-donation-id="${donation.id}" ${canRegister ? "" : "disabled"}>Ich spende</button>
      </article>`;
  }

  eventNode.addEventListener("click", event => {
    const button = event.target.closest("[data-shift-id], [data-donation-id]");
    if (!button) return;
    selectedShift = null;
    selectedDonation = null;
    const shiftId = button.dataset.shiftId;
    if (button.dataset.donationId) {
      selectedDonation = donations.find(donation => donation.id === button.dataset.donationId);
    } else {
      for (const day of eventData.days) {
        selectedShift = day.shifts.find(shift => shift.id === shiftId);
        if (selectedShift) break;
      }
    }
    const selection = selectedDonation || selectedShift;
    if (!selection) { showError("Dieses Angebot ist nicht mehr verfügbar. Bitte lade die Seite erneut."); return; }
    form.reset();
    document.querySelector("#registration-error").textContent = "";
    document.querySelector("#registration-title").textContent = selectedDonation ? "Ich spende" : "Ich helfe mit";
    document.querySelector("#donation-item-label").hidden = !selectedDonation;
    document.querySelector("#donation-quantity-hint").hidden = !selectedDonation;
    form.elements.item_description.disabled = !selectedDonation;
    form.elements.item_description.required = Boolean(selectedDonation);
    document.querySelector("#registration-shift").textContent =
      `${selection.name}, ${window.AppUtils.formatTime(selection.start_time)}–${window.AppUtils.formatTime(selection.end_time)} Uhr`;
    dialog.showModal();
  });

  document.querySelector("#registration-close").addEventListener("click", () => dialog.close());

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    try {
      const values = new FormData(form);
      const firstName = String(values.get("first_name")).trim();
      const lastName = String(values.get("last_name")).trim();
      if (!firstName || !lastName) throw new Error("INVALID_INPUT");
      const itemDescription = String(values.get("item_description") || "").trim();
      if (selectedDonation && !itemDescription) throw new Error("INVALID_INPUT");
      if (/[\u0000-\u001F\u007F]/.test(firstName + lastName + itemDescription)) throw new Error("INVALID_INPUT");
      const token = window.AppUtils.createToken();
      const hash = await window.AppUtils.tokenHash(token);
      const donation = selectedDonation;
      const { error } = await supabase.client.rpc(donation ? "register_donation" : "register_for_shift", donation ? {
        p_request_id: donation.id,
        p_first_name: firstName,
        p_last_name: lastName,
        p_item_description: itemDescription,
        p_cancel_token_hash: hash
      } : {
        p_shift_id: selectedShift.id,
        p_first_name: firstName,
        p_last_name: lastName,
        p_cancel_token_hash: hash
      });
      if (error) throw error;
      dialog.close();
      const cancelLink = new URL("./cancel.html", document.baseURI);
      cancelLink.hash = `token=${token}${donation ? "&kind=donation" : ""}`;
      document.querySelector("#cancel-link").value = cancelLink.toString();
      document.querySelector("#success-text").textContent =
        donation ? `Vielen Dank! Deine Spende „${itemDescription}“ für ${donation.name} wurde zugesagt.` :
          `Du wurdest erfolgreich für die Schicht ${selectedShift.name} eingetragen.`;
      document.querySelector("#success-dialog").showModal();
      form.reset();
      await loadEvent();
      renderEvent();
    } catch (error) {
      const message = window.AppUtils.errorText(window.AppUtils.errorCode(error));
      document.querySelector("#registration-error").textContent = message;
      showError(message);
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
