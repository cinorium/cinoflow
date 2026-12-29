"use client";
import { Card, Empty, Title } from "@/components/ui";
import { GBP, label, STATUSES } from "@/lib/domain";
import { useStore } from "@/lib/store";

export default function Reports() {
  const { data } = useStore();
  const all = data.businesses.filter((b) => !b.archived_at);
  const by = (keys: { key: string; name: string }[], field: string) =>
    keys.map((k) => ({ name: k.name, n: all.filter((b) => b[field] === k.key).length })).filter((r) => r.n).sort((a, b) => b.n - a.n);
  const named = (rows: { id?: string; name?: string }[]) => rows.map((r) => ({ key: r.id!, name: r.name! }));
  const plain = (values: string[]) => values.map((v) => ({ key: v, name: label(v) }));
  const chart = (title: string, rows: { name: string; n: number }[]) => (
    <Card title={title}>
      {!rows.length && <Empty>No data yet.</Empty>}
      {rows.map((r) => (
        <div key={r.name} className="mb-2 text-sm">
          <div className="flex justify-between gap-2"><span>{r.name}</span><span>{r.n}</span></div>
          <div className="h-2 rounded bg-line"><div className="h-2 rounded bg-accent" style={{ width: `${(r.n / all.length) * 100}%` }} /></div>
        </div>
      ))}
    </Card>
  );
  const converted = all.filter((b) => b.status === "converted").length;
  return (
    <>
      <Title>Reports & Analytics</Title>
      <p className="mb-4 text-sm">Conversion rate: <b>{all.length ? Math.round((converted / all.length) * 100) : 0}%</b> ({converted} of {all.length} active records)</p>
      <div className="grid md:grid-cols-2 gap-4 items-start">
        {chart("By lead status", by(plain(STATUSES), "status"))}
        {chart("By profile status", by(plain(GBP), "gbp_status"))}
        {chart("By market", by(named(data.markets), "market_id"))}
        {chart("By category", by(named(data.business_categories), "category_id"))}
      </div>
    </>
  );
}
