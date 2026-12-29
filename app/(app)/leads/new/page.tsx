"use client";
import { LeadForm } from "@/components/lead-form";
import { Card, Title } from "@/components/ui";

export default function NewLead() {
  return (
    <>
      <Title>New lead</Title>
      <Card><LeadForm /></Card>
    </>
  );
}
