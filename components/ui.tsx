"use client";
import { useState } from "react";
import { label } from "@/lib/domain";
import type { Row } from "@/lib/types";

export type Field = {
  name: string;
  label?: string;
  type?: "text" | "textarea" | "select" | "date" | "datetime-local" | "number" | "tel" | "email" | "url";
  options?: (string | { value: string; label: string })[];
  required?: boolean;
  wide?: boolean;
  heading?: string;
  placeholder?: string;
};

export const options = (rows: Row[]) => rows.map((r) => ({ value: r.id, label: r.name })).sort((a, b) => a.label.localeCompare(b.label));

const toInput = (f: Field, v: unknown) => {
  if (v == null) return "";
  if (f.type === "datetime-local") {
    const d = new Date(String(v));
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  return String(v);
};

/** Uncontrolled form. Empty inputs become null; datetimes become ISO strings. */
export function Form({ fields, initial = {}, submit = "Save", onSubmit, onCancel, children }: {
  fields: Field[];
  initial?: Row;
  submit?: string;
  onSubmit: (values: Row) => Promise<unknown> | unknown;
  onCancel?: () => void;
  children?: React.ReactNode;
}) {
  const [error, setError] = useState("");
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        const values: Row = {};
        for (const f of fields) {
          const v = String(data.get(f.name) ?? "").trim();
          if (f.required && !v) return setError(`${f.label ?? label(f.name)} is required`);
          values[f.name] = !v ? null : f.type === "datetime-local" ? new Date(v).toISOString() : f.type === "number" ? Number(v) : v;
        }
        setError("");
        try {
          if ((await onSubmit(values)) !== false && !onCancel) form.reset();
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      {fields.map((f) => {
        const common = { name: f.name, required: f.required, placeholder: f.placeholder, defaultValue: toInput(f, initial[f.name]), className: "input" };
        const field = (
          <label key={f.name} className={`block text-sm ${f.wide || f.type === "textarea" ? "sm:col-span-2" : ""}`}>
            <span className="text-muted">{f.label ?? label(f.name)}{f.required && " *"}</span>
            {f.type === "textarea" ? <textarea rows={3} {...common} />
              : f.type === "select" ? (
                <select {...common}>
                  {!f.required && <option value="">—</option>}
                  {f.options?.map((o) => typeof o === "string" ? <option key={o} value={o}>{label(o)}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : <input type={f.type ?? "text"} step={f.type === "number" ? "any" : undefined} min={f.type === "number" ? 0 : undefined} {...common} />}
          </label>
        );
        return f.heading ? [<h3 key={`${f.name}-heading`} className="font-semibold sm:col-span-2 mt-2">{f.heading}</h3>, field] : field;
      })}
      {children}
      {error && <p role="alert" className="text-red-600 text-sm sm:col-span-2">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn btn-primary">{submit}</button>
        {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

export const Title = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
    <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
    {action}
  </div>
);

export const Card = ({ title, children, className = "" }: { title?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={`card p-4 min-w-0 ${className}`}>
    {title && <h2 className="font-semibold mb-3">{title}</h2>}
    {children}
  </section>
);

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-muted text-sm py-4 text-center">{children}</p>;

export const Badge = ({ value }: { value?: string }) => value ? <span className="inline-block rounded-full border border-line px-2 py-0.5 text-xs whitespace-nowrap">{label(value)}</span> : null;
