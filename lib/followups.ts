import { safeUrl, waLink } from "./domain";
import type { Row } from "./types";

export const SENDER_EMAIL = "contact@cinorium.com";
const SIGNATURE = `\n\nCinorium\n0317-2149342\n${SENDER_EMAIL}`;
export const CHANNELS = [["whatsapp", "WhatsApp"], ["email", "Email"]] as const;
export const SLOTS = [1, 2, 3];

const DEFAULTS = [
  "Assalam o Alaikum {name}, main Cinorium se baat kar raha hoon. {business} ki online presence behtar karne ke liye aap se baat karni thi. Kya aap ke paas kuch minute hain?",
  "Assalam o Alaikum {name}, pichle message ka follow-up hai. Kya aap ko {business} ke liye hamari services ke baare mein maloomat chahiye?",
  "Assalam o Alaikum {name}, aakhri dafa follow-up kar raha hoon. Jab bhi {business} ke liye zaroorat ho, hum se rabta karein.",
];

/** The saved message, or the default for that slot, with the lead's names filled in. */
export const messageFor = (lead: Row, seq: number, saved?: string) =>
  (saved || DEFAULTS[seq - 1] + SIGNATURE)
    .replaceAll("{name}", lead.contact_person || lead.name)
    .replaceAll("{business}", lead.name);

export const subjectFor = (lead: Row, saved?: string) => saved || `${lead.name} - Cinorium follow-up`;

export function sendLink(channel: string, lead: Row, message: string, subject: string) {
  if (channel === "whatsapp") {
    const base = waLink(lead.whatsapp || lead.phone);
    return base && `${base}?text=${encodeURIComponent(message)}`;
  }
  if (!lead.email) return undefined;
  const q = new URLSearchParams({ view: "cm", fs: "1", authuser: SENDER_EMAIL, to: lead.email, su: subject, body: message });
  return safeUrl(`https://mail.google.com/mail/?${q}`);
}

export function calendarLink(title: string, iso: string, details: string) {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const start = Date.parse(iso);
  const q = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${stamp(start)}/${stamp(start + 15 * 60_000)}`, details });
  return `https://calendar.google.com/calendar/render?${q}`;
}
