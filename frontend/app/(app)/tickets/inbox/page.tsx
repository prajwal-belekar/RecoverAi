"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/EmptyState";
import { CreateTicketModal } from "@/components/tickets/CreateTicketModal";
import { useToast } from "@/components/ui/Toast";
import { cn, formatRelativeTime } from "@/lib/utils";

interface Ticket {
  id: number;
  title: string;
  status: string;
  priority: string;
  category?: string;
  customer_name?: string;
  created_at: string;
}

const PAGE_SIZE = 10;

function priorityClass(priority: string) {
  return priority === "Critical" ? "text-danger" :
    priority === "High" ? "text-warning" :
    priority === "Medium" ? "text-accent" : "text-success";
}

function TicketCard({ ticket }: { ticket: Ticket }) {
  return (
    <Link
      href={`/tickets/${ticket.id}`}
      className="block rounded-lg border bg-card p-4 transition-shadow hover:shadow-md focus-ring"
      style={{
        borderColor: ticket.priority === "Critical" ? "var(--danger)" :
          ticket.priority === "High" ? "var(--warning)" :
          ticket.priority === "Medium" ? "var(--accent)" : "var(--success)",
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-foreground truncate">#{ticket.id}: {ticket.title}</h3>
          <p className="text-sm text-muted-foreground mt-1 truncate">
            {ticket.customer_name || "Unknown customer"}{ticket.category ? ` • ${ticket.category}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="outline" className={cn("text-xs font-medium", priorityClass(ticket.priority))}>{ticket.priority}</Badge>
          <span className="text-xs text-muted-foreground">{formatRelativeTime(ticket.created_at)}</span>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{ticket.status}</p>
    </Link>
  );
}

function TicketInboxInner() {
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (status !== "all") params.append("status", status);
        if (priority !== "all") params.append("priority", priority);
        if (category !== "all") params.append("category", category);
        if (debouncedSearch) params.append("search", debouncedSearch);
        params.append("limit", String(PAGE_SIZE));
        params.append("offset", String((page - 1) * PAGE_SIZE));
        const { items, total: tot } = await api.getPage<Ticket>(`/tickets/?${params.toString()}`);
        if (!cancelled) {
          setTickets(items);
          setTotal(tot);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load tickets");
          toast({ title: "Error", description: "Failed to load tickets", variant: "danger" });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [status, priority, category, debouncedSearch, page, toast]);

  const resetToFirstPage = (apply: () => void) => { apply(); setPage(1); };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Ticket Inbox</h1>
          <p className="text-muted-foreground mt-1">{total} ticket{total === 1 ? "" : "s"} in this view</p>
        </div>
        <Button onClick={() => setShowCreate(true)}>New Ticket</Button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-48">
          <Select label="Status" value={status} onChange={(e) => resetToFirstPage(() => setStatus(e.target.value))}
            options={[
              { value: "all", label: "All Statuses" },
              { value: "Open", label: "Open" },
              { value: "In Progress", label: "In Progress" },
              { value: "Resolved", label: "Resolved" },
              { value: "Closed", label: "Closed" },
            ]} />
        </div>
        <div className="w-full sm:w-48">
          <Select label="Priority" value={priority} onChange={(e) => resetToFirstPage(() => setPriority(e.target.value))}
            options={[
              { value: "all", label: "All Priorities" },
              { value: "Critical", label: "Critical" },
              { value: "High", label: "High" },
              { value: "Medium", label: "Medium" },
              { value: "Low", label: "Low" },
            ]} />
        </div>
        <div className="w-full sm:w-48">
          <Select label="Category" value={category} onChange={(e) => resetToFirstPage(() => setCategory(e.target.value))}
            options={[
              { value: "all", label: "All Categories" },
              { value: "billing", label: "Billing" },
              { value: "technical", label: "Technical" },
              { value: "account", label: "Account" },
              { value: "general", label: "General" },
            ]} />
        </div>
        <div className="w-full sm:w-72">
          <Input label="Search" placeholder="Search tickets, customers..." value={search}
            onChange={(e) => resetToFirstPage(() => setSearch(e.target.value))} />
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-danger/10 border border-danger/30 p-4 text-danger" role="alert">{error}</div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
        </div>
      ) : tickets.length === 0 ? (
        <EmptyState
          title="No tickets found"
          description="Try adjusting your filters, or create a new ticket."
          action={{ label: "New Ticket", onClick: () => setShowCreate(true) }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tickets.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} />)}
        </div>
      )}

      {!loading && total > PAGE_SIZE && (
        <Pagination
          currentPage={page}
          totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          onPageChange={setPage}
        />
      )}

      <CreateTicketModal open={showCreate} onClose={() => setShowCreate(false)} onCreated={() => setPage(1)} />
    </div>
  );
}

export default function TicketInboxPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-lg" />}>
      <TicketInboxInner />
    </Suspense>
  );
}
