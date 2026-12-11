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
  errorCode(error) {
    const message = error?.message || "";
    const match = message.match(/([A-Z_]{4,})$/);
    return match ? match[1] : "UNEXPECTED";
  },
  errorText(code) {
    return {
      EVENT_NOT_FOUND: "Die Veranstaltung wurde nicht gefunden.",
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
      UNEXPECTED: "Es ist ein unerwarteter Fehler aufgetreten."
    }[code] || "Es ist ein Fehler aufgetreten.";
  }
};
