"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { LeadForm } from "@/components/lead-form";
import { Card, Empty, Title } from "@/components/ui";
import { useStore } from "@/lib/store";

function Edit() {
  const id = useSearchParams().get("id");
  const lead = useStore().data.businesses.find((b) => b.id === id);
  if (!lead) return <Empty>Lead not found.</Empty>;
  return (
    <>
      <Title>Edit {lead.name}</Title>
      <Card><LeadForm key={lead.id} lead={lead} /></Card>
    </>
  );
}
export default function Page() {
  return <Suspense><Edit /></Suspense>;
}
