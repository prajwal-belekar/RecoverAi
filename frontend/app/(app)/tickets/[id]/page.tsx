"use client";

import { Suspense, use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Select } from "@/components/ui/Select";
import { ConfirmModal } from "@/components/ui/Modal";
import { formatRelativeTime } from "@/lib/utils";

interface Ticket {
  id: number;
  title: string;
  description?: string;
  status: string;
  priority: string;
  category?: string;
  sentiment?: string;
  department?: string;
  customer_name?: string;
  customer_email?: string;
  agent_id?: number | null;
  created_at?: string;
  updated_at?: string;
}

interface AIClassification {
  category: string;
  urgency: string;
  sentiment: string;
  department: string;
  confidence: number;
  suggested_action: string;
}

interface Citation {
  doc_title: string;
  title?: string;
  content: string;
  similarity: number;
}

interface SuggestedResponse {
  response: string;
  confidence: number;
  citations: Citation[];
  sources?: Array<{ title: string; snippet: string }>;
  requires_approval: boolean;
  has_sufficient_context?: boolean;
  response_id?: number | null;
}

interface TimelineEvent {
  id?: string;
  ticketId?: string;
  type: string;
  user_name: string;
  message: string;
  timestamp: string;
}

interface TeamMember { id: number; name: string; email: string }

function confidencePct(v: number | undefined | null): number {
  if (v === null || v === undefined) return 0;
  return Math.round((v > 1 ? v : v * 100));
}

function TicketDetailInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const ticketId = Number(id);
  const router = useRouter();
  const { toast } = useToast();

  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [classification, setClassification] = useState<AIClassification | null>(null);
  const [priorityResult, setPriorityResult] = useState<{ priority_level: string; score: number; rationale: string } | null>(null);
  const [draft, setDraft] = useState<SuggestedResponse | null>(null);
  const [draftText, setDraftText] = useState("");
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);

  const [classifying, setClassifying] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [acting, setActing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [savingFields, setSavingFields] = useState(false);
  const [newMessage, setNewMessage] = useState("");
  const [postingMessage, setPostingMessage] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Editable field values
  const [editStatus, setEditStatus] = useState("Open");
  const [editPriority, setEditPriority] = useState("Medium");
  const [editAgent, setEditAgent] = useState("");

  const loadTimeline = useCallback(async () => {
    try {
      setTimeline(await api.get<TimelineEvent[]>(`/activity/ticket/${ticketId}`));
    } catch { /* timeline is supplementary */ }
  }, [ticketId]);

  const loadTicket = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const t = await api.get<Ticket>(`/tickets/${ticketId}`);
      setTicket(t);
      setEditStatus(t.status);
      setEditPriority(t.priority);
      setEditAgent(t.agent_id ? String(t.agent_id) : "");
      void loadTimeline();
      // Latest generated response (if any) becomes the current draft — no auto-generation.
      api.get<Array<{ id: number; status: string; generated_response: string; edited_response?: string; citations?: Citation[]; confidence?: number }>>(`/ai/response/${ticketId}/history`)
        .then((history) => {
          const latest = history.find((h) => ["generated", "edited", "approved"].includes(h.status));
          if (latest) {
            setDraft({
              response: latest.edited_response || latest.generated_response,
              confidence: latest.confidence ?? 0,
              citations: latest.citations ?? [],
              requires_approval: true,
              response_id: latest.id,
            });
            setDraftText(latest.edited_response || latest.generated_response);
          }
        }).catch(() => {});
      api.get<TeamMember[]>("/team/").then(setTeam).catch(() => setTeam([]));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load ticket");
    } finally {
      setLoading(false);
    }
  }, [ticketId, loadTimeline]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadTicket();
  }, [loadTicket]);

  async function handleClassify() {
    setClassifying(true);
    try {
      const c = await api.post<AIClassification>("/ai/classify", { ticket_id: ticketId });
      setClassification(c);
      const p = await api.post<{ priority_level: string; score: number; rationale: string }>(`/ai/priority/${ticketId}`, {});
      setPriorityResult(p);
      setEditPriority(p.priority_level);
      toast({ title: "Classified", description: `${c.category} • ${c.urgency} • ${c.sentiment}`, variant: "success" });
    } catch (e) {
      toast({ title: "Classification failed", description: e instanceof Error ? e.message : "Try again", variant: "danger" });
    } finally {
      setClassifying(false);
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    try {
      const r = await api.post<SuggestedResponse>(`/ai/respond/${ticketId}`, {});
      setDraft(r);
      setDraftText(r.response);
      toast({ title: "Draft generated", description: r.has_sufficient_context === false ? "Not enough KB context — review carefully." : "Review before sending.", variant: "success" });
    } catch (e) {
      toast({ title: "Generation failed", description: e instanceof Error ? e.message : "Try again", variant: "danger" });
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveEdit() {
    if (!draft?.response_id) return;
    setSavingEdit(true);
    try {
      await api.post(`/ai/response/${draft.response_id}/edit`, { edited_response: draftText });
      toast({ title: "Draft saved", variant: "success" });
    } catch (e) {
      toast({ title: "Error", description: e instanceof Error ? e.message : "Failed to save edit", variant: "danger" });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleAction(action: "approve" | "reject" | "send") {
    if (!draft?.response_id) return;
    setActing(true);
    try {
      // Backend requires approve (or an edit) before send — chain edit/approve → send, tolerating already-approved state.
      if (action === "send") {
        await api.post(`/ai/response/${draft.response_id}/edit`, { edited_response: draftText }).catch(() => {});
        await api.post(`/ai/response/${draft.response_id}/action`, { action: "approve" }).catch(() => {});
        const sent = await api.post<{ status: string; message: string }>(`/ai/response/${draft.response_id}/action`, { action: "send" });
        toast({ title: "Sent", description: sent.message, variant: "success" });
        setTicket((t) => (t ? { ...t, status: "Resolved" } : t));
        setEditStatus("Resolved");
        return;
      }
      const res = await api.post<{ status: string; message: string }>(
        `/ai/response/${draft.response_id}/action`,
        { action },
      );
      toast({ title: action === "approve" ? "Approved" : "Response rejected", description: res.message, variant: action === "reject" ? "warning" : "success" });
      if (action === "reject") { setDraft(null); setDraftText(""); }
    } catch (e) {
      toast({ title: "Error", description: e instanceof Error ? e.message : "Action failed", variant: "danger" });
    } finally {
      setActing(false);
    }
  }

  async function handleSaveFields() {
    setSavingFields(true);
    try {
      const updated = await api.patch<Ticket>(`/tickets/${ticketId}`, {
        status: editStatus,
        priority: editPriority,
        agent_id: editAgent ? Number(editAgent) : null,
      });
      setTicket(updated);
      toast({ title: "Ticket updated", variant: "success" });
    } catch (e) {
      toast({ title: "Error", description: e instanceof Error ? e.message : "Failed to update ticket", variant: "danger" });
    } finally {
      setSavingFields(false);
    }
  }

  async function handlePostMessage() {
    if (!newMessage.trim()) return;
    setPostingMessage(true);
    try {
      await api.post(`/tickets/${ticketId}/updates`, { message: newMessage.trim() });
      setNewMessage("");
      await loadTimeline();
      toast({ title: "Message added", variant: "success" });
    } catch (e) {
      toast({ title: "Error", description: e instanceof Error ? e.message : "Failed to post message", variant: "danger" });
    } finally {
      setPostingMessage(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.delete(`/tickets/${ticketId}`);
      toast({ title: "Ticket deleted", variant: "success" });
      router.push("/tickets/inbox");
    } catch (e) {
      toast({ title: "Error", description: e instanceof Error ? e.message : "Failed to delete ticket", variant: "danger" });
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/3" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-64 rounded-lg" />
          <Skeleton className="h-64 rounded-lg" />
        </div>
      </div>
    );
  }

  if (loadError || !ticket) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg bg-danger/10 border border-danger/30 p-6 text-danger" role="alert">
          {loadError || "Ticket not found"}
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => void loadTicket()}>Retry</Button>
          <Link href="/tickets/inbox"><Button variant="ghost">Back to inbox</Button></Link>
        </div>
      </div>
    );
  }

  const citations: Citation[] = draft?.citations?.length
    ? draft.citations
    : (draft?.sources ?? []).map((s) => ({ doc_title: s.title, content: s.snippet, similarity: 0 }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/tickets/inbox" className="text-sm text-primary hover:underline">← Inbox</Link>
          <h1 className="text-2xl font-bold text-foreground mt-1 truncate">#{ticket.id}: {ticket.title}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {ticket.customer_name || "Unknown customer"}{ticket.customer_email ? ` • ${ticket.customer_email}` : ""}
            {ticket.created_at ? ` • ${formatRelativeTime(ticket.created_at)}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{ticket.status}</Badge>
          <Badge variant="outline">{ticket.priority}</Badge>
          {ticket.category && <Badge variant="secondary">{ticket.category}</Badge>}
          <Button variant="ghost" size="sm" className="text-danger" onClick={() => setShowDelete(true)}>Delete</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Ticket</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-foreground whitespace-pre-wrap">{ticket.description || "No description provided."}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select label="Status" value={editStatus} onChange={(e) => setEditStatus(e.target.value)}
                  options={["Open", "In Progress", "Resolved", "Closed"].map((s) => ({ value: s, label: s }))} />
                <Select label="Priority" value={editPriority} onChange={(e) => setEditPriority(e.target.value)}
                  options={["Low", "Medium", "High", "Critical"].map((s) => ({ value: s, label: s }))} />
                <Select label="Assignee" value={editAgent} onChange={(e) => setEditAgent(e.target.value)}
                  options={[{ value: "", label: "Unassigned" }, ...team.map((m) => ({ value: String(m.id), label: m.name }))]} />
              </div>
              <Button onClick={() => void handleSaveFields()} loading={savingFields}>Save changes</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>AI Classification</CardTitle>
                <Button size="sm" variant="outline" onClick={() => void handleClassify()} loading={classifying}>
                  {classification ? "Re-classify" : "Classify with AI"}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {classification ? (
                <div className="space-y-3 text-sm">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                    <dt className="text-muted-foreground">Category</dt><dd className="font-medium text-foreground capitalize">{classification.category}</dd>
                    <dt className="text-muted-foreground">Urgency</dt><dd className="font-medium text-foreground capitalize">{classification.urgency}</dd>
                    <dt className="text-muted-foreground">Sentiment</dt><dd className="font-medium text-foreground capitalize">{classification.sentiment}</dd>
                    <dt className="text-muted-foreground">Department</dt><dd className="font-medium text-foreground">{classification.department}</dd>
                  </dl>
                  <div>
                    <p className="text-muted-foreground mb-1">Confidence ({confidencePct(classification.confidence)}%)</p>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-primary transition-all" style={{ width: `${confidencePct(classification.confidence)}%` }} />
                    </div>
                  </div>
                  <p className="text-foreground"><span className="text-muted-foreground">Suggested action:</span> {classification.suggested_action}</p>
                  {priorityResult && (
                    <p className="rounded-lg bg-muted/50 p-3 text-foreground">
                      <span className="font-medium">{priorityResult.priority_level} ({Math.round(priorityResult.score)}/100)</span> — {priorityResult.rationale}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Not classified yet. Run classification to determine category, urgency, sentiment and priority.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Conversation</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {timeline.length === 0 ? (
                <p className="text-sm text-muted-foreground">No activity yet. Agent messages you post will appear here.</p>
              ) : (
                <ol className="space-y-3">
                  {timeline.map((event, i) => (
                    <li key={event.id || `${event.timestamp}-${i}`} className="rounded-lg border border-border p-3">
                      <p className="text-xs text-muted-foreground">{event.user_name} • {formatRelativeTime(event.timestamp)} • {event.type}</p>
                      <p className="mt-1 text-sm text-foreground whitespace-pre-wrap">{event.message}</p>
                    </li>
                  ))}
                </ol>
              )}
              <div>
                <label htmlFor="ticket-message" className="block text-sm font-medium text-foreground mb-1.5">Add a message / internal note</label>
                <textarea id="ticket-message" value={newMessage} onChange={(e) => setNewMessage(e.target.value)} rows={3}
                  placeholder="Write a reply for the customer or a note for the team…"
                  className="flex w-full rounded-lg border border-border bg-input px-3 py-2 text-sm focus-ring" />
              </div>
              <Button onClick={() => void handlePostMessage()} loading={postingMessage} disabled={!newMessage.trim()}>Post message</Button>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>AI Suggested Response</CardTitle>
              <Button size="sm" variant="outline" onClick={() => void handleGenerate()} loading={generating}>
                {draft ? "Regenerate" : "Generate draft"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {draft ? (
              <>
                {draft.has_sufficient_context === false && (
                  <p className="rounded-lg bg-warning/10 border border-warning/30 p-3 text-sm text-warning" role="note">
                    Low KB context — this draft may not answer the customer accurately. Review or write your own reply below.
                  </p>
                )}
                <div>
                  <label htmlFor="ai-draft" className="block text-sm font-medium text-foreground mb-1.5">
                    Draft (editable before sending) {draft.response_id ? "" : "— generated this session"}
                  </label>
                  <textarea id="ai-draft" value={draftText} onChange={(e) => setDraftText(e.target.value)} rows={12}
                    className="flex w-full rounded-lg border border-border bg-input px-3 py-2 text-sm focus-ring" />
                  <p className="mt-1 text-xs text-muted-foreground">Confidence: {confidencePct(draft.confidence)}% · Human approval required before sending</p>
                </div>

                {citations.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-foreground mb-2">Sources</h3>
                    <ul className="space-y-2">
                      {citations.map((c, i) => (
                        <li key={i} className="rounded-lg border border-border p-3 text-sm">
                          <p className="font-medium text-foreground">{c.doc_title || c.title}</p>
                          <p className="mt-1 text-muted-foreground line-clamp-3">{c.content}</p>
                          {c.similarity > 0 && <p className="mt-1 text-xs text-muted-foreground">Relevance {Math.round(c.similarity * 100)}%</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => void handleSaveEdit()} loading={savingEdit} disabled={acting || !draft.response_id}>Save edits</Button>
                  <Button variant="secondary" onClick={() => void handleAction("approve")} loading={acting} disabled={!draft.response_id}>Approve</Button>
                  <Button onClick={() => void handleAction("send")} loading={acting} disabled={!draft.response_id}>Approve &amp; send</Button>
                  <Button variant="ghost" className="text-danger" onClick={() => void handleAction("reject")} loading={acting} disabled={!draft.response_id}>Reject draft</Button>
                </div>
                <p className="text-xs text-muted-foreground">Approve &amp; send applies any saved edits. Use Save edits first if you changed the text.</p>
              </>
            ) : (
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>No draft yet. Generate one from the knowledge base, edit it, then approve before sending — nothing is sent automatically.</p>
                <p>Prefer to write your own? Use the Conversation composer on the left.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmModal isOpen={showDelete} onClose={() => setShowDelete(false)} onConfirm={() => void handleDelete()}
        title="Delete ticket?" message={`Ticket #${ticket.id} will be permanently deleted.`}
        confirmText="Delete" variant="danger" loading={deleting} />
    </div>
  );
}

export default function TicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-lg" />}>
      <TicketDetailInner params={params} />
    </Suspense>
  );
}
