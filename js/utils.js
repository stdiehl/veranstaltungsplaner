window.AppUtils = {
  escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    })[char]);
  },
  formatDate(value) {
    if (!value) return "";
    return new Intl.DateTimeFormat("de-DE", { weekday:"long", day:"2-digit", month:"2-digit", year:"numeric" })
      .format(new Date(`${value}T12:00:00`));
  },
  formatTime(value) {
    if (!value) return "";
    return String(value).slice(0,5);
  },
  earliestDateFirst(items) {
    return [...items].sort((a, b) => a.date.localeCompare(b.date));
  },
  createToken() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  },
  async tokenHash(token) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2,"0")).join("");
  },
  errorCode(error) {
    if (error?.code === "PGRST202") return "MIGRATION_REQUIRED";
    const message = error?.message || "";
    const match = message.match(/([A-Z_]{4,})$/);
    return match ? match[1] : "UNEXPECTED";
  },
  errorText(code) {
    return {
      EVENT_NOT_FOUND: "Die Veranstaltung wurde nicht gefunden.",
      EVENT_SLUG_EXISTS: "Diese URL-Kennung wird bereits von einer bestehenden oder gelöschten Veranstaltung verwendet. Bitte wähle eine andere Kennung, zum Beispiel mit Jahreszahl.",
      EVENT_NOT_PUBLISHED: "Diese Veranstaltung ist nicht veröffentlicht.",
      EVENT_NOT_ACTIVE: "Diese Veranstaltung ist deaktiviert.",
      REGISTRATION_CLOSED: "Anmeldungen sind für diese Veranstaltung oder Schicht geschlossen.",
      SHIFT_NOT_ACTIVE: "Diese Schicht ist nicht aktiv.",
      SHIFT_FULL: "Leider ist diese Schicht inzwischen vollständig belegt.",
      DUPLICATE_REGISTRATION: "Du bist für diese Schicht bereits angemeldet.",
      INVALID_TOKEN: "Dieser Abmeldelink ist ungültig.",
      TOKEN_ALREADY_USED: "Dieser Abmeldelink wurde bereits verwendet.",
      UNAUTHORIZED: "Du bist für diese Aktion nicht berechtigt.",
      RATE_LIMITED: "Zu viele Anfragen. Bitte versuche es später erneut.",
      INVALID_INPUT: "Bitte überprüfe deine Eingaben.",
      DONATION_NOT_FOUND: "Dieses Spendenangebot ist nicht mehr verfügbar.",
      DONATION_FULL: "Für dieses Angebot sind inzwischen alle benötigten Spenden zugesagt.",
      DONATION_HAS_PLEDGES: "Dieses Angebot hat bereits Spendenzusagen. Entferne diese zuerst oder schließe das Angebot.",
      CAPACITY_BELOW_REGISTRATIONS: "Die benötigte Anzahl darf nicht kleiner als die Anzahl bestehender Anmeldungen oder Zusagen sein.",
      DAY_DATE_EXISTS: "Für diese Veranstaltung gibt es bereits einen Tag mit diesem Datum.",
      MIGRATION_REQUIRED: "Eine Datenbankfunktion fehlt. Bitte wende die neuen Supabase-Migrationen an.",
      NOT_FOUND: "Der Eintrag wurde nicht gefunden.",
      UNEXPECTED: "Es ist ein unerwarteter Fehler aufgetreten."
    }[code] || "Es ist ein Fehler aufgetreten.";
  }
};
