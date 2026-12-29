"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { LeadList, type Filters } from "@/components/lead-list";
import { Title } from "@/components/ui";
import { useStore } from "@/lib/store";

function Leads() {
  const params = useSearchParams();
  const { data } = useStore();
  const initial = Object.fromEntries(params) as Filters;
  return (
    <>
      <Title action={<Link href="/leads/new" className="btn btn-primary">+ New lead</Link>}>Leads</Title>
      <LeadList key={params.toString()} rows={data.businesses} initial={initial} />
    </>
  );
}
export default function Page() {
  return <Suspense><Leads /></Suspense>;
}
