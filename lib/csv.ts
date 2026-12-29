import type { Row } from "./types";

export function toCsv(rows: Row[], cols: string[]) {
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    // stop spreadsheets from running a cell as a formula
    if (/^[=+\-@\t\r]/.test(s) && !/^\+?[\d\s()-]+$/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
}

export function parseCsv(text: string): Row[] {
  const lines: string[][] = [[]];
  let cur = "", quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') cur += s[++i];
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"' && cur === "") quoted = true;
    else if (c === "," || c === "\n") {
      lines[lines.length - 1].push(cur.replace(/\r$/, ""));
      cur = "";
      if (c === "\n") lines.push([]);
    } else cur += c;
  }
  lines[lines.length - 1].push(cur.replace(/\r$/, ""));
  const [head, ...body] = lines.filter((l) => l.some((v) => v.trim()));
  if (!head) return [];
  const cols = head.map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  return body.map((l) => Object.fromEntries(cols.map((c, i) => [c, (l[i] ?? "").trim()])));
}
