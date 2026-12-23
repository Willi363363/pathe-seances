/**
 * Pathé donne les heures en heure de Paris, sans fuseau (« 2026-12-03 22:15:00 »).
 * On compare donc des textes « AAAA-MM-JJ HH:MM:SS » entre eux, ce qui reste juste
 * même si l'ordinateur est réglé sur un autre fuseau.
 */
const PARIS = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris",
  dateStyle: "short",
  timeStyle: "medium",
});

/** Instant → « 2026-12-03 22:15:00 » à Paris. */
export function parisDateTime(ms: number): string {
  return PARIS.format(ms);
}

/** Instant → « 2026-12-03 » à Paris. */
export function parisDay(ms: number): string {
  return parisDateTime(ms).slice(0, 10);
}

/** « 2026-12-03 22:15:00 » → « 22:15 ». */
export function hourMinute(dateTime: string): string {
  return dateTime.slice(11, 16);
}

/** Libellé d'un onglet de jour : « Aujourd'hui », « Demain », puis « Ven. 4 déc. ». */
export function dayLabel(day: string, today: string): string {
  const utc = Date.parse(`${day}T00:00:00Z`);
  const offset = Math.round((utc - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (offset === 0) return "Aujourd'hui";
  if (offset === 1) return "Demain";
  const label = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(utc);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** « à l'instant », « il y a 30 s », « il y a 2 min ». */
export function agoLabel(fromMs: number, nowMs: number): string {
  const seconds = Math.max(0, Math.round((nowMs - fromMs) / 1000));
  if (seconds < 10) return "à l'instant";
  if (seconds < 60) return `il y a ${Math.floor(seconds / 10) * 10} s`;
  return `il y a ${Math.floor(seconds / 60)} min`;
}
