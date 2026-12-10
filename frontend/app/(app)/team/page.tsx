"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { ConfirmModal } from "@/components/ui/Modal";

interface Member {
  id: number;
  name: string;
  email: string;
  role?: string;
  is_active?: boolean;
  workspace_id: number | null;
}

export default function TeamPage() {
  const { toast } = useToast();
  const [members, setMembers] = useState<Member[]>([]);
  const [me, setMe] = useState<Member | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Member | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [teamRes, meRes] = await Promise.allSettled([
        api.get<Member[]>("/team/"),
        api.get<Member>("/users/me"),
      ]);
      if (teamRes.status === "fulfilled") setMembers(teamRes.value);
      else throw teamRes.reason;
      if (meRes.status === "fulfilled") setMe(meRes.value);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load team");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function toggleActive(member: Member) {
    const next = !(member.is_active ?? true);
    setBusyId(member.id);
    try {
      await api.patchQuery(`/team/${member.id}?is_active=${next}`);
      toast({ title: next ? "Member reactivated" : "Member deactivated", description: member.name, variant: "success" });
      await load();
    } catch (e) {
      toast({ title: "Error", description: e instanceof Error ? e.message : "Action failed", variant: "danger" });
    } finally {
      setBusyId(null);
    }
  }

  async function confirmRemove() {
    if (!removeTarget) return;
    setBusyId(removeTarget.id);
    try {
      await api.delete(`/team/${removeTarget.id}`);
      toast({ title: "Member removed", description: removeTarget.name, variant: "success" });
      setRemoveTarget(null);
      await load();
    } catch (e) {
      toast({ title: "Error", description: e instanceof Error ? e.message : "Failed to remove member", variant: "danger" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Team</h1>
        <p className="text-muted-foreground mt-1 text-sm">Members of your workspace. Teammates join by registering and being assigned to this workspace.</p>
      </div>

      {error && <div className="rounded-lg bg-danger/10 border border-danger/30 p-4 text-danger" role="alert">{error}</div>}

      <Card>
        <CardHeader><CardTitle>Members ({members.length})</CardTitle></CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : members.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No team members found in this workspace yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {members.map((member) => {
                const isSelf = me?.id === member.id;
                return (
                  <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 text-primary font-medium shrink-0">
                        {member.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-foreground truncate">{member.name} {isSelf && <Badge variant="secondary" className="ml-1">You</Badge>} {member.is_active === false && <Badge variant="outline" className="ml-1 text-danger">Inactive</Badge>}</p>
                        <p className="text-sm text-muted-foreground truncate">{member.email}</p>
                      </div>
                    </div>
                    {!isSelf && (
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" loading={busyId === member.id} onClick={() => void toggleActive(member)}>{member.is_active === false ? "Reactivate" : "Deactivate"}</Button>
                        <Button variant="ghost" size="sm" className="text-danger" onClick={() => setRemoveTarget(member)}>Remove</Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmModal isOpen={removeTarget !== null} onClose={() => setRemoveTarget(null)}
        onConfirm={() => void confirmRemove()} title="Remove team member?"
        message={removeTarget ? `${removeTarget.name} will lose access to this workspace.` : ""}
        confirmText="Remove" variant="danger" loading={busyId !== null} />
    </div>
  );
}
