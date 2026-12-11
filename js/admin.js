(async () => {
  const supabase = window.AppSupabase;
  if (!supabase.configured) {
    document.querySelector("#admin-status").textContent = "Supabase ist noch nicht konfiguriert.";
    document.querySelector("#admin-status").className = "notice error";
    return;
  }
  const session = await window.AdminAuth.requireAdmin();
  if (!session) return;

  const status = document.querySelector("#admin-status");
  const eventList = document.querySelector("#event-list");
  const dashboard = document.querySelector("#dashboard");
  let events = [];
  let selectedEvent = null;

  document.querySelector("#logout").addEventListener("click", async () => {
    await supabase.client.auth.signOut();
    location.replace("./login.html");
  });

  async function rpc(name, params = {}) {
    const { data, error } = await supabase.client.rpc(name, params);
    if (error) throw error;
    return data;
  }
  function showError(error) {
    status.hidden = false;
    status.className = "notice error";
    status.textContent = window.AppUtils.errorText(window.AppUtils.errorCode(error));
  }

  async function loadEvents() {
    try {
      events = await rpc("admin_list_events");
      eventList.innerHTML = events.map(event =>
        `<button type="button" data-event-id="${event.id}">${window.AppUtils.escapeHtml(event.name)}</button>`
      ).join("");
      status.hidden = true;
      if (!selectedEvent && events.length) await loadEvent(events[0].id);
    } catch (error) { showError(error); }
  }

  async function loadEvent(id) {
    selectedEvent = id;
    try {
      const data = await rpc("admin_get_event_details", { p_event_id:id });
      const registrations = await rpc("admin_list_registrations", { p_event_id:id });
      const donations = await rpc("admin_list_donations", { p_event_id:id });
      if (data) data.days = window.AppUtils.earliestDateFirst(data.days);
      renderDashboard(data, registrations, window.AppUtils.earliestDateFirst(donations));
      status.hidden = true;
    } catch (error) { showError(error); }
  }

  function publicUrl(event) {
    const url = new URL("./", document.baseURI);
    url.searchParams.set("event", event.slug);
    return url.toString();
  }

  function renderDashboard(data, registrations, donations) {
    if (!data) { dashboard.innerHTML = "<p>Veranstaltung nicht gefunden.</p>"; return; }
    const event = data.event;
    const dayCount = data.days.length;
    const shiftCount = data.days.reduce((sum,day) => sum + day.shifts.length,0);
    const registrationCount = registrations.length;
    const donationCount = donations.reduce((sum, donation) => sum + donation.pledges.length, 0);
    const capacity = data.days.reduce((sum,day) =>
      sum + day.shifts.reduce((shiftSum,shift) => shiftSum + shift.capacity,0),0);
    dashboard.innerHTML = `
      <section class="admin-section">
        <h1>${window.AppUtils.escapeHtml(event.name)}</h1>
        <p>${window.AppUtils.escapeHtml(event.description)}</p>
        <p><strong>Veranstaltungstage:</strong> ${dayCount} · <strong>Schichten:</strong> ${shiftCount} ·
        <strong>Anmeldungen:</strong> ${registrationCount} · <strong>Freie Plätze:</strong> ${Math.max(0,capacity-registrationCount)}</p>
        <p><strong>Spenden zugesagt:</strong> ${donationCount}</p>
        <div class="button-row">
          <button type="button" id="edit-event">Veranstaltung bearbeiten</button>
          <button type="button" id="delete-event" class="danger">Veranstaltung löschen</button>
          <button type="button" id="export-csv">CSV exportieren</button>
          <a class="button" target="_blank" href="${window.AppUtils.escapeHtml(publicUrl(event))}">Öffentliche Seite</a>
        </div>
        <p><label>Ziel-URL<input readonly value="${window.AppUtils.escapeHtml(publicUrl(event))}"></label></p>
        <div id="qr-code" aria-label="QR-Code zur öffentlichen Veranstaltung"></div>
        <p id="qr-status" role="status"></p>
        <button type="button" id="download-qr" disabled>QR-Code als PNG herunterladen</button>
      </section>
      <section class="admin-section">
        <h2>Anmeldungen</h2>
        ${registrations.length ? `<table><thead><tr><th>Helfer</th><th>Datum</th><th>Schicht</th><th>Aktion</th></tr></thead><tbody>
          ${registrations.map(row => `<tr>
            <td>${window.AppUtils.escapeHtml(row.first_name)} ${window.AppUtils.escapeHtml(row.last_name)}</td>
            <td>${window.AppUtils.formatDate(row.date)}</td>
            <td>${window.AppUtils.escapeHtml(row.shift_name)}</td>
            <td><button type="button" class="delete-registration" data-id="${row.id}">Löschen</button></td>
          </tr>`).join("")}</tbody></table>` : "<p>Keine Anmeldungen vorhanden.</p>"}
      </section>
      <section class="admin-section">
        <h2>Veranstaltungstage und Schichten</h2>
        ${data.days.map(day => `
          <article>
            <h3>${window.AppUtils.formatDate(day.date)}${day.label ? ` – ${window.AppUtils.escapeHtml(day.label)}` : ""}</h3>
            <button type="button" class="edit-day" data-id="${day.id}">Tag bearbeiten</button>
            ${day.shifts.map(shift => `<p>${window.AppUtils.escapeHtml(shift.name)} ·
              ${window.AppUtils.formatTime(shift.start_time)}–${window.AppUtils.formatTime(shift.end_time)} ·
              ${shift.count}/${shift.capacity}
              <button type="button" class="edit-shift" data-id="${shift.id}">Schicht bearbeiten</button>
              <button type="button" class="delete-shift" data-id="${shift.id}" ${shift.count ? "disabled" : ""}>Schicht löschen</button></p>`).join("")}
            <div class="button-row">
              <button type="button" class="add-shift" data-day-id="${day.id}">Schicht hinzufügen</button>
              <button type="button" class="generate-shifts" data-day-id="${day.id}">Schichten automatisch erzeugen</button>
              <button type="button" class="add-donation" data-day-id="${day.id}">Spendenangebot hinzufügen</button>
            </div>
          </article>
        `).join("")}
        <button type="button" id="add-day">Veranstaltungstag hinzufügen</button>
      </section>
      <section class="admin-section">
        <h2>Spendenliste</h2>
        ${donations.length ? donations.map(donation => `
          <article>
            <h3>${window.AppUtils.escapeHtml(donation.name)}</h3>
            <p>${window.AppUtils.escapeHtml(donation.description)}</p>
            <p>${window.AppUtils.formatDate(donation.date)} · Abgabe:
              ${window.AppUtils.formatTime(donation.start_time)}–${window.AppUtils.formatTime(donation.end_time)} Uhr</p>
            <p>${donation.pledges.length} / ${donation.capacity} Spenden zugesagt ·
              ${donation.registration_open ? "Zusagen geöffnet" : "Zusagen geschlossen"}</p>
            <div class="button-row">
              <button type="button" class="edit-donation" data-id="${donation.id}">Bearbeiten / sperren</button>
              <button type="button" class="delete-donation" data-id="${donation.id}">Angebot löschen</button>
            </div>
            ${donation.pledges.length ? `<table><thead><tr><th>Spender</th><th>Spende</th><th>Aktion</th></tr></thead><tbody>
              ${donation.pledges.map(pledge => `<tr>
                <td>${window.AppUtils.escapeHtml(pledge.first_name)} ${window.AppUtils.escapeHtml(pledge.last_name)}</td>
                <td>${window.AppUtils.escapeHtml(pledge.item_description)}</td>
                <td><button type="button" class="delete-donation-pledge" data-id="${pledge.id}">Zusage löschen</button></td>
              </tr>`).join("")}</tbody></table>` : "<p>Noch keine Spendenzusagen.</p>"}
          </article>`).join("") : "<p>Noch keine Spendenangebote. Lege zunächst einen Veranstaltungstag an und füge dort ein Spendenangebot hinzu.</p>"}
      </section>`;

    const dayDialog = document.querySelector("#day-dialog");
    const dayForm = document.querySelector("#day-form");
    const dayError = document.querySelector("#day-error");
    document.querySelector("#day-close").onclick = () => dayDialog.close();
    dashboard.querySelectorAll(".edit-day").forEach(button => button.addEventListener("click", () => {
      const day = data.days.find(item => item.id === button.dataset.id);
      dayForm.elements.day_id.value = day.id;
      dayForm.elements.date.value = day.date;
      dayForm.elements.label.value = day.label || "";
      dayForm.elements.sort_order.value = day.sort_order;
      dayError.textContent = "";
      dayDialog.showModal();
    }));
    dayForm.onsubmit = async submitEvent => {
      submitEvent.preventDefault();
      const button = dayForm.querySelector("[type=submit]");
      button.disabled = true;
      dayError.textContent = "";
      try {
        await rpc("admin_upsert_day", {
          p_id: dayForm.elements.day_id.value,
          p_event_id: event.id,
          p_date: dayForm.elements.date.value,
          p_label: dayForm.elements.label.value.trim(),
          p_sort_order: Number(dayForm.elements.sort_order.value)
        });
        dayDialog.close();
        await loadEvent(event.id);
      } catch (error) {
        dayError.textContent = window.AppUtils.errorText(window.AppUtils.errorCode(error));
      } finally {
        button.disabled = false;
      }
    };

    const shiftDialog = document.querySelector("#shift-dialog");
    const shiftForm = document.querySelector("#shift-form");
    const shiftError = document.querySelector("#shift-error");
    document.querySelector("#shift-close").onclick = () => shiftDialog.close();
    dashboard.querySelectorAll(".edit-shift").forEach(button => button.addEventListener("click", () => {
      const day = data.days.find(item => item.shifts.some(shift => shift.id === button.dataset.id));
      const shift = day.shifts.find(item => item.id === button.dataset.id);
      shiftForm.elements.shift_id.value = shift.id;
      shiftForm.elements.event_day_id.innerHTML = data.days.map(item =>
        `<option value="${item.id}">${window.AppUtils.formatDate(item.date)}${item.label ? ` – ${window.AppUtils.escapeHtml(item.label)}` : ""}</option>`
      ).join("");
      shiftForm.elements.event_day_id.value = day.id;
      shiftForm.elements.name.value = shift.name;
      shiftForm.elements.start_time.value = shift.start_time.slice(0,5);
      shiftForm.elements.end_time.value = shift.end_time.slice(0,5);
      shiftForm.elements.capacity.value = shift.capacity;
      shiftForm.elements.sort_order.value = shift.sort_order;
      shiftForm.elements.active.checked = shift.active;
      shiftForm.elements.registration_open.checked = shift.registration_open;
      shiftError.textContent = "";
      shiftDialog.showModal();
    }));
    shiftForm.onsubmit = async submitEvent => {
      submitEvent.preventDefault();
      shiftError.textContent = "";
      if (shiftForm.elements.end_time.value <= shiftForm.elements.start_time.value) {
        shiftError.textContent = "Das Schichtende muss nach dem Beginn liegen.";
        return;
      }
      const button = shiftForm.querySelector("[type=submit]");
      button.disabled = true;
      try {
        await rpc("admin_upsert_shift", {
          p_id: shiftForm.elements.shift_id.value,
          p_day_id: shiftForm.elements.event_day_id.value,
          p_name: shiftForm.elements.name.value.trim(),
          p_start: shiftForm.elements.start_time.value,
          p_end: shiftForm.elements.end_time.value,
          p_capacity: Number(shiftForm.elements.capacity.value),
          p_active: shiftForm.elements.active.checked,
          p_registration_open: shiftForm.elements.registration_open.checked,
          p_sort_order: Number(shiftForm.elements.sort_order.value)
        });
        shiftDialog.close();
        await loadEvent(event.id);
      } catch (error) {
        shiftError.textContent = window.AppUtils.errorText(window.AppUtils.errorCode(error));
      } finally {
        button.disabled = false;
      }
    };

    const donationDialog = document.querySelector("#donation-dialog");
    const donationForm = document.querySelector("#donation-form");
    const donationError = document.querySelector("#donation-error");
    function openDonationEditor(dayId, donation) {
      donationForm.reset();
      donationError.textContent = "";
      donationForm.elements.event_day_id.innerHTML = data.days.map(day =>
        `<option value="${day.id}">${window.AppUtils.formatDate(day.date)}${day.label ? ` – ${window.AppUtils.escapeHtml(day.label)}` : ""}</option>`
      ).join("");
      donationForm.elements.event_day_id.value = dayId;
      donationForm.elements.event_day_id.disabled = Boolean(donation);
      donationForm.elements.donation_id.value = donation?.id || "";
      if (donation) {
        donationForm.elements.name.value = donation.name;
        donationForm.elements.description.value = donation.description;
        donationForm.elements.capacity.value = donation.capacity;
        donationForm.elements.start_time.value = donation.start_time.slice(0,5);
        donationForm.elements.end_time.value = donation.end_time.slice(0,5);
        donationForm.elements.registration_open.checked = donation.registration_open;
      }
      donationDialog.showModal();
    }
    document.querySelector("#donation-close").onclick = () => donationDialog.close();
    donationForm.onsubmit = async submitEvent => {
      submitEvent.preventDefault();
      const button = donationForm.querySelector("[type=submit]");
      const start = donationForm.elements.start_time.value;
      const end = donationForm.elements.end_time.value;
      donationError.textContent = "";
      if (end <= start) {
        donationError.textContent = "Das Ende des Abgabezeitfensters muss nach dem Beginn liegen.";
        return;
      }
      button.disabled = true;
      try {
        await rpc("admin_upsert_donation", {
          p_id: donationForm.elements.donation_id.value || null,
          p_day_id: donationForm.elements.event_day_id.value,
          p_name: donationForm.elements.name.value.trim(),
          p_description: donationForm.elements.description.value,
          p_start: start, p_end: end,
          p_capacity: Number(donationForm.elements.capacity.value),
          p_registration_open: donationForm.elements.registration_open.checked
        });
        donationDialog.close();
        await loadEvent(event.id);
      } catch (error) {
        donationError.textContent = window.AppUtils.errorText(window.AppUtils.errorCode(error));
      } finally {
        button.disabled = false;
      }
    };
    dashboard.querySelectorAll(".add-donation").forEach(button => button.addEventListener("click", () => {
      openDonationEditor(button.dataset.dayId);
    }));
    dashboard.querySelectorAll(".edit-donation").forEach(button => button.addEventListener("click", () => {
      const donation = donations.find(item => item.id === button.dataset.id);
      openDonationEditor(donation.event_day_id, donation);
    }));
    dashboard.querySelectorAll(".delete-donation, .delete-donation-pledge").forEach(button =>
      button.addEventListener("click", async () => {
        const pledge = button.classList.contains("delete-donation-pledge");
        if (!confirm(pledge ? "Diese Spendenzusage wirklich löschen?" :
          "Dieses Spendenangebot wirklich löschen? Angebote mit bestehenden Zusagen können nicht gelöscht werden.")) return;
        button.disabled = true;
        try {
          await rpc(pledge ? "admin_delete_donation_pledge" : "admin_delete_donation", { p_id:button.dataset.id });
          await loadEvent(event.id);
        } catch (error) {
          showError(error);
        } finally {
          button.disabled = false;
        }
      })
    );

    document.querySelector("#edit-event").addEventListener("click", openEventEditor);
    document.querySelector("#delete-event").addEventListener("click", async eventClick => {
      const message = `Veranstaltung „${event.name}“ wirklich löschen?\n\n` +
        `Sie wird aus der Übersicht entfernt und ist nicht mehr öffentlich erreichbar. ` +
        `Veranstaltungstage, Schichten und ${registrationCount} bestehende Anmeldung(en) ` +
        `sowie ${donationCount} Spendenzusage(n) bleiben in der Datenbank erhalten. ` +
        `Die Löschung kann nicht im Adminbereich rückgängig gemacht werden.`;
      if (!confirm(message)) return;
      const button = eventClick.currentTarget;
      button.disabled = true;
      try {
        await rpc("admin_delete_event", { p_event_id:event.id });
        if (selectedEvent === event.id) {
          selectedEvent = null;
          dashboard.innerHTML = "";
        }
        await loadEvents();
        if (!events.length) dashboard.textContent = "Keine Veranstaltungen vorhanden.";
      } catch (error) {
        showError(error);
      } finally {
        button.disabled = false;
      }
    });
    const qrContainer = document.querySelector("#qr-code");
    const qrStatus = document.querySelector("#qr-status");
    const qrDownload = document.querySelector("#download-qr");
    if (typeof window.qrcode !== "function") {
      qrStatus.textContent = "Die QR-Code-Bibliothek konnte nicht geladen werden. Bitte lade die Seite erneut.";
    } else {
      try {
        const code = window.qrcode(0, "M");
        code.addData(publicUrl(event));
        code.make();
        const modules = code.getModuleCount();
        const scale = Math.max(1, Math.ceil(512 / (modules + 8)));
        const canvas = document.createElement("canvas");
        canvas.width = (modules + 8) * scale;
        canvas.height = canvas.width;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas ist nicht verfügbar.");
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = "#000";
        for (let row = 0; row < modules; row++) {
          for (let col = 0; col < modules; col++) {
            if (code.isDark(row, col)) context.fillRect((col + 4) * scale, (row + 4) * scale, scale, scale);
          }
        }
        canvas.style.maxWidth = "320px";
        canvas.style.width = "100%";
        qrContainer.appendChild(canvas);
        qrDownload.disabled = false;
        qrDownload.addEventListener("click", () => {
          const link = document.createElement("a");
          link.download = `qr-${event.slug}.png`;
          link.href = canvas.toDataURL("image/png");
          link.click();
        });
      } catch (error) {
        console.error("QR-Code konnte nicht erstellt werden:", error);
        qrStatus.textContent = "Der QR-Code konnte nicht erstellt werden.";
      }
    }
    document.querySelector("#export-csv").addEventListener("click", () => exportCsv(registrations, event));
    document.querySelector("#add-day").addEventListener("click", async () => {
      const date = prompt("Datum (JJJJ-MM-TT)");
      if (!date) return;
      const label = prompt("Optionales Tageslabel") || "";
      try {
        await rpc("admin_upsert_day",{p_id:null,p_event_id:event.id,p_date:date,p_label:label,p_sort_order:dayCount});
        await loadEvent(event.id);
      } catch (error) { showError(error); }
    });
    dashboard.querySelectorAll(".delete-registration").forEach(button => button.addEventListener("click", async () => {
      if (!confirm("Anmeldung wirklich löschen?")) return;
      try { await rpc("admin_delete_registration",{p_id:button.dataset.id}); await loadEvent(event.id); }
      catch (error) { showError(error); }
    }));
    dashboard.querySelectorAll(".delete-shift").forEach(button => button.addEventListener("click", async () => {
      if (!confirm("Schicht wirklich löschen?")) return;
      try { await rpc("admin_soft_delete_shift",{p_id:button.dataset.id}); await loadEvent(event.id); }
      catch (error) { showError(error); }
    }));
    dashboard.querySelectorAll(".add-shift").forEach(button => button.addEventListener("click", async () => {
      const name = prompt("Schichtname");
      if (!name) return;
      const start = prompt("Beginn (HH:MM)");
      const end = prompt("Ende (HH:MM)");
      const capacity = Number(prompt("Kapazität", "4"));
      if (!start || !end || !Number.isInteger(capacity)) return;
      try {
        await rpc("admin_upsert_shift",{p_id:null,p_day_id:button.dataset.dayId,p_name:name,
          p_start:start,p_end:end,p_capacity:capacity,p_active:true,p_registration_open:true,p_sort_order:0});
        await loadEvent(event.id);
      } catch (error) { showError(error); }
    }));
    dashboard.querySelectorAll(".generate-shifts").forEach(button => button.addEventListener("click", async () => {
      const start = prompt("Beginn der ersten Schicht (HH:MM)");
      const end = prompt("Ende der letzten Schicht (HH:MM)");
      const duration = Number(prompt("Dauer einer Schicht in Minuten"));
      const pause = Number(prompt("Pause in Minuten", "0"));
      const capacity = Number(prompt("Helfer pro Schicht", "4"));
      const namePrefix = prompt("Namensschema", "Schicht");
      if (!start || !end || !duration || pause < 0 || !capacity || !namePrefix) return;
      try {
        let cursor = toMinutes(start);
        const finalMinute = toMinutes(end);
        let index = 1;
        while (cursor + duration <= finalMinute) {
          const shiftEnd = cursor + duration;
          await rpc("admin_upsert_shift",{p_id:null,p_day_id:button.dataset.dayId,
            p_name:`${namePrefix} ${index}`,p_start:toTime(cursor),p_end:toTime(shiftEnd),
            p_capacity:capacity,p_active:true,p_registration_open:true,p_sort_order:index-1});
          cursor = shiftEnd + pause;
          index++;
        }
        await loadEvent(event.id);
      } catch (error) { showError(error); }
    }));
  }

  function toMinutes(time) {
    const [hours,minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }
  function toTime(minutes) {
    return `${String(Math.floor(minutes/60)).padStart(2,"0")}:${String(minutes%60).padStart(2,"0")}`;
  }

  function openEventEditor() {
    const event = events.find(item => item.id === selectedEvent);
    const form = document.querySelector("#event-form");
    form.elements.id.value = event.id;
    form.elements.name.value = event.name;
    form.elements.slug.value = event.slug;
    form.elements.description.value = event.description || "";
    form.elements.status.value = event.status;
    form.elements.active.checked = event.active;
    form.elements.registration_open.checked = event.registration_open;
    document.querySelector("#event-error").textContent = "";
    document.querySelector("#event-dialog").showModal();
  }

  document.querySelector("#new-event").addEventListener("click", () => {
    document.querySelector("#event-form").reset();
    document.querySelector("#event-form").elements.id.value = "";
    document.querySelector("#event-error").textContent = "";
    document.querySelector("#event-dialog").showModal();
  });
  document.querySelector("#event-close").addEventListener("click", () => document.querySelector("#event-dialog").close());
  document.querySelector("#event-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("[type=submit]");
    const errorNode = document.querySelector("#event-error");
    errorNode.textContent = "";
    button.disabled = true;
    try {
      const id = await rpc("admin_upsert_event",{
        p_id: form.get("id") || null,
        p_name: form.get("name"),
        p_slug: form.get("slug"),
        p_description: form.get("description"),
        p_status: form.get("status"),
        p_active: form.has("active"),
        p_registration_open: form.has("registration_open")
      });
      document.querySelector("#event-dialog").close();
      await loadEvents();
      await loadEvent(id);
    } catch (error) {
      const code = error.code === "23505" ? "EVENT_SLUG_EXISTS" : window.AppUtils.errorCode(error);
      errorNode.textContent = window.AppUtils.errorText(code);
    } finally {
      button.disabled = false;
    }
  });

  eventList.addEventListener("click", event => {
    const button = event.target.closest("[data-event-id]");
    if (button) loadEvent(button.dataset.eventId);
  });

  function excelSafe(value) {
    let text = String(value ?? "");
    if (/^[=+\-@]/.test(text)) text = "'" + text;
    return `"${text.replace(/"/g,'""')}"`;
  }
  function exportCsv(registrations, event) {
    const rows = [["Veranstaltung","Datum","Schicht","Beginn","Ende","Vorname","Nachname","Anmeldedatum"]];
    registrations.forEach(row => rows.push([
      event.name,row.date,row.shift_name,row.start_time,row.end_time,row.first_name,row.last_name,row.created_at
    ]));
    const csv = "\ufeff" + rows.map(row => row.map(excelSafe).join(";")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
    link.download = `anmeldungen-${event.slug}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  await loadEvents();
})();
