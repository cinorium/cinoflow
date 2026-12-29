import type { Row } from "./types";

export const STATUSES = ["new", "not_contacted", "contacted", "interested", "follow_up_required", "proposal_sent", "negotiation", "converted", "not_interested", "lost"];
export const GBP = ["unknown", "missing", "existing", "needs_improvement"];
export const PRIORITIES = ["low", "medium", "high"];
export const ACTIVITY_TYPES = ["phone_call", "whatsapp", "visit", "meeting", "email", "proposal_sent", "follow_up", "note"];
export const GBP_ISSUES = ["Incomplete business information", "Missing website link", "Incomplete description", "Not enough photos", "Missing attributes", "Inconsistent information", "Low review activity", "Incomplete profile details"];

export const label = (v?: string) =>
  v === "gbp" ? "GBP" : (v ?? "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export const uid = () => crypto.randomUUID();

export const digits = (v?: string) => (v ?? "").replace(/\D/g, "");
export const phoneKey = (v?: string) => digits(v).slice(-10);
export const webKey = (v?: string) =>
  (v ?? "").trim().toLowerCase().replace(/^(https?:\/\/)?(www\.)?|\/+$/g, "");
export const nameKey = (v?: string) => (v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const gbpKey = (v?: string) => (v ?? "").trim().replace(/\/+$/, "");

/** Records that might be the same business, with the reason. Warn only, never merge. */
export function duplicates(candidate: Row, all: Row[]) {
  return all.flatMap((b) => {
    if (b.id === candidate.id) return [];
    const why = [
      phoneKey(candidate.phone).length >= 7 && phoneKey(b.phone) === phoneKey(candidate.phone) && "phone",
      webKey(candidate.website_url) && webKey(b.website_url) === webKey(candidate.website_url) && "website",
      nameKey(candidate.name) && nameKey(b.name) === nameKey(candidate.name) && "name",
      gbpKey(candidate.gbp_url) && gbpKey(b.gbp_url) === gbpKey(candidate.gbp_url) && "profile URL",
    ].filter(Boolean) as string[];
    return why.length ? [{ row: b, why }] : [];
  });
}

/** Only http(s) links are ever rendered as links. */
export function safeUrl(v?: string) {
  if (!v) return undefined;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);
    return /^https?:$/.test(u.protocol) ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** wa.me needs the country code; local Pakistani numbers start with 0. */
export const waLink = (v?: string) => {
  const d = digits(v).replace(/^00/, "").replace(/^0/, "92");
  return d ? `https://wa.me/${d}` : undefined;
};

export const RULES = [
  { key: "no_gbp", label: "No Google Business Profile", points: 35, test: (b: Row) => b.gbp_status === "missing" },
  { key: "gbp_weak", label: "Profile needs improvement", points: 25, test: (b: Row) => b.gbp_status === "needs_improvement" },
  { key: "no_website", label: "No website", points: 30, test: (b: Row) => b.has_website === false },
  { key: "seo", label: "Has a website: check whether SEO is needed", points: 10, test: (b: Row) => b.has_website === true },
  { key: "incomplete", label: "Phone or address missing from record", points: 5, test: (b: Row) => !b.phone || !b.address },
] as const;

export function score(b: Row, weights: Row = {}) {
  const reasons = RULES.filter((r) => r.test(b))
    .map((r) => ({ label: r.label, points: Number(weights[r.key] ?? r.points) }))
    .filter((r) => r.points > 0);
  return { total: Math.min(100, reasons.reduce((n, r) => n + r.points, 0)), reasons };
}

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export function due(iso?: string): "overdue" | "today" | "upcoming" | null {
  if (!iso) return null;
  const diff = day(new Date(iso)) - day(new Date());
  return diff < 0 ? "overdue" : diff === 0 ? "today" : "upcoming";
}
export const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
