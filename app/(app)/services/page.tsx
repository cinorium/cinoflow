"use client";
import { Card, Form, options, Title } from "@/components/ui";
import { useStore } from "@/lib/store";

export default function Services() {
  const { data, add, edit, toast } = useStore();
  const unique = (rows: { name?: string }[], name: string) => {
    if (rows.some((r) => r.name?.toLowerCase() === name.toLowerCase())) throw new Error("That name already exists");
  };
  const rename = async (table: "services" | "service_categories", row: { id?: string; name?: string }) => {
    const name = prompt("New name", row.name)?.trim();
    if (!name || name === row.name) return;
    if (data[table].some((r) => r.id !== row.id && r.name.toLowerCase() === name.toLowerCase())) return toast("That name already exists");
    await edit(table, { id: row.id, name });
  };
  return (
    <>
      <Title>Services</Title>
      <div className="grid md:grid-cols-2 gap-4 mb-4">
        <Card title="Add service">
          <Form submit="Add service" fields={[{ name: "name", required: true }, { name: "category_id", label: "Category", type: "select", options: options(data.service_categories), required: true }]}
            onSubmit={async (v) => { unique(data.services, v.name); await add("services", { ...v, is_active: true }); toast("Service added"); }} />
        </Card>
        <Card title="Add category">
          <Form submit="Add category" fields={[{ name: "name", required: true, wide: true }]}
            onSubmit={async (v) => { unique(data.service_categories, v.name); await add("service_categories", v); toast("Category added"); }} />
        </Card>
      </div>
      <div className="grid md:grid-cols-2 gap-4 items-start">
        {data.service_categories.map((cat) => (
          <Card key={cat.id} title={<>{cat.name} <button className="underline text-sm font-normal cursor-pointer" onClick={() => rename("service_categories", cat)}>Rename</button></>}>
            <ul className="grid gap-2">
              {data.services.filter((s) => s.category_id === cat.id).sort((a, b) => a.name.localeCompare(b.name)).map((s) => (
                <li key={s.id} className="flex items-center gap-2 text-sm">
                  <span className={`flex-1 ${s.is_active === false ? "line-through text-muted" : ""}`}>{s.name}</span>
                  <button className="btn" onClick={() => rename("services", s)}>Rename</button>
                  <button className="btn" onClick={() => edit("services", { id: s.id, is_active: s.is_active === false })}>{s.is_active === false ? "Activate" : "Deactivate"}</button>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
