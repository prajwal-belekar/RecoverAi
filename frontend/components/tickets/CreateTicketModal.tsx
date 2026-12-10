"use client";

import { FormEvent, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";

export interface CreatedTicket {
  id: number;
  title: string;
  status: string;
  priority: string;
}

const CATEGORIES = [
  { value: "billing", label: "Billing" },
  { value: "technical", label: "Technical" },
  { value: "account", label: "Account" },
  { value: "general", label: "General" },
];

export function CreateTicketModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (ticket: CreatedTicket) => void;
}) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("general");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [titleError, setTitleError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError("Title is required");
      return;
    }
    setTitleError("");
    setSubmitting(true);
    try {
      const ticket = await api.post<CreatedTicket>("/tickets/", {
        title: title.trim(),
        description: description.trim() || null,
        category,
        customer_name: customerName.trim() || null,
        customer_email: customerEmail.trim() || null,
      });
      toast({ title: "Ticket created", description: `#${ticket.id} ${ticket.title}`, variant: "success" });
      setTitle("");
      setDescription("");
      setCustomerName("");
      setCustomerEmail("");
      setCategory("general");
      onClose();
      onCreated?.(ticket);
    } catch (err) {
      toast({ title: "Error", description: err instanceof Error ? err.message : "Failed to create ticket", variant: "danger" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal isOpen={open} onClose={onClose} title="New ticket" description="Create a support ticket. AI classification runs on demand from the ticket page.">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Payment failure on checkout"
          error={titleError || undefined}
          required
          disabled={submitting}
        />
        <div>
          <label htmlFor="ticket-description" className="block text-sm font-medium text-foreground mb-1.5">Description</label>
          <textarea
            id="ticket-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the customer's issue…"
            rows={4}
            disabled={submitting}
            className="flex w-full rounded-lg border border-border bg-input px-3 py-2 text-sm focus-ring disabled:opacity-50"
          />
        </div>
        <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)} options={CATEGORIES} disabled={submitting} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Customer name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Jane Smith" disabled={submitting} />
          <Input label="Customer email" type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="jane@example.com" disabled={submitting} />
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="submit" loading={submitting}>Create ticket</Button>
        </div>
      </form>
    </Modal>
  );
}
