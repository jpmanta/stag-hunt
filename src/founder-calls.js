// Founder calls (Dec 6). A member who took the call offers a few times; the founder picks one on a
// private link (/call/#<token>), and Stag Hunt's own Google calendar makes the event with a Meet link
// and invites both. These helpers are pure so they can be tested without Google or the database.

export const CALL_MINUTES = [15, 30, 45];
export const MAX_SLOTS = 5;
export const MIN_LEAD = 60 * 60;            // a time must be at least an hour away when offered
export const MAX_AHEAD = 30 * 86400;        // and no more than 30 days out
export const GCAL_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
export const CALENDAR_NAME = "Stag Hunt calls";

// The times a member offers: whole minutes, in the future, de-duplicated, sorted. Returns an error string or the list.
export function checkSlots(slots, t) {
  if (!Array.isArray(slots)) return "Pick at least one time.";
  const out = [...new Set(slots.map(Number).filter((s) => Number.isInteger(s)).map((s) => s - (s % 60)))].sort((a, b) => a - b);
  if (!out.length) return "Pick at least one time.";
  if (out.length > MAX_SLOTS) return `Offer up to ${MAX_SLOTS} times.`;
  if (out.some((s) => s < t + MIN_LEAD)) return "Each time needs to be at least an hour from now.";
  if (out.some((s) => s > t + MAX_AHEAD)) return "Offer times within the next 30 days.";
  return out;
}

// The founder's pick must be one of the offered times, and still at least 15 minutes away.
export function checkPick(slots, pick, t) {
  const s = Number(pick);
  if (!slots.includes(s)) return "That time isn't one of the offered times.";
  if (s < t + 15 * 60) return "That time has passed. Pick a later one.";
  return null;
}

// Offered times still open to pick.
export const openSlots = (slots, t) => slots.filter((s) => s >= t + 15 * 60);

// "Tuesday, December 8 at 2:00 PM EST" in a given time zone.
export function when(unix, tz = "America/New_York") {
  let zone = tz;
  try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); } catch { zone = "America/New_York"; }
  const d = new Date(unix * 1000);
  const day = d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: zone });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone, timeZoneName: "short" });
  return `${day} at ${time}`;
}

export const validZone = (tz) => { try { if (!tz) return null; new Intl.DateTimeFormat("en-US", { timeZone: String(tz) }); return String(tz).slice(0, 64); } catch { return null; } };

// The Google event for a booked call. Both people are guests; Google sends the invites and any change.
export function eventBody({ id, start, minutes, company, founderName, founderEmail, memberName, memberEmail }) {
  return {
    summary: `${company}: ${founderName} and ${memberName}`,
    description: `A call set up through Stag Hunt (staghunts.com).\n\n${memberName} read ${founderName}'s application for ${company}.`,
    start: { dateTime: new Date(start * 1000).toISOString() },
    end: { dateTime: new Date((start + minutes * 60) * 1000).toISOString() },
    attendees: [{ email: founderEmail, displayName: founderName }, { email: memberEmail, displayName: memberName }],
    guestsCanInviteOthers: false,
    guestsCanModify: false,
    reminders: { useDefault: true },
    conferenceData: { createRequest: { requestId: id, conferenceSolutionKey: { type: "hangoutsMeet" } } },
  };
}

export const meetLink = (ev) => ev?.hangoutLink || ev?.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")?.uri || null;

// The calendar's refresh token is kept encrypted in the database (AES-GCM, key from AUTH_SECRET),
// so the monthly database backup never carries a usable Google token.
async function key(secret) {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`gcal:${secret}`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const toB64 = (u8) => btoa(String.fromCharCode(...u8));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function encryptToken(secret, text) {
  if (!secret) throw new Error("no secret");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret), new TextEncoder().encode(text)));
  return `${toB64(iv)}.${toB64(ct)}`;
}
export async function decryptToken(secret, box) {
  const [iv, ct] = String(box).split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, await key(secret), fromB64(ct)));
}
