"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, authApi } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

interface Me { workspace_id: number | null }

export default function OnboardingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [checking, setChecking] = useState(true);
  const [hasWorkspace, setHasWorkspace] = useState(false);
  const [name, setName] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [nameError, setNameError] = useState("");
  const [subdomainError, setSubdomainError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const me = await api.get<Me>("/users/me");
        setHasWorkspace(Boolean(me.workspace_id));
      } catch {
        setHasWorkspace(false);
      } finally {
        setChecking(false);
      }
    })();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setNameError("");
    setSubdomainError("");
    if (!name.trim()) { setNameError("Workspace name is required"); return; }
    if (!/^[a-z0-9-]+$/.test(subdomain.trim().toLowerCase())) {
      setSubdomainError("Only lowercase letters, numbers and hyphens");
      return;
    }
    setSubmitting(true);
    try {
      await authApi.createWorkspace(name.trim(), subdomain.trim().toLowerCase());
      toast({ title: "Workspace created", description: "Welcome to ResolveAI!", variant: "success" });
      router.replace("/dashboard");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create workspace";
      setSubdomainError(msg);
      toast({ title: "Error", description: msg, variant: "danger" });
    } finally {
      setSubmitting(false);
    }
  }

  if (checking) return <Skeleton className="h-64 rounded-lg" />;

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Get started</h1>
        <p className="text-muted-foreground mt-1 text-sm">One workspace per business. Everything — tickets, knowledge base, analytics — lives inside it.</p>
      </div>

      {hasWorkspace ? (
        <Card>
          <CardHeader><CardTitle>You already have a workspace</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">You&apos;re all set. Head to your dashboard, or upload a knowledge-base document and create your first ticket.</p>
            <div className="flex gap-3">
              <Link href="/dashboard"><Button>Go to dashboard</Button></Link>
              <Link href="/knowledge-base"><Button variant="outline">Upload docs</Button></Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader><CardTitle>Create your workspace</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <Input label="Workspace name" value={name} onChange={(e) => setName(e.target.value)}
                placeholder="Acme Corp" error={nameError || undefined} required disabled={submitting} />
              <Input label="Subdomain" value={subdomain} onChange={(e) => setSubdomain(e.target.value)}
                placeholder="acme" error={subdomainError || undefined} required disabled={submitting}
                helperText="Lowercase letters, numbers and hyphens. Must be unique." />
              <Button type="submit" loading={submitting} className="w-full">Create workspace</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <ol className="space-y-2 text-sm text-muted-foreground list-decimal list-inside">
        <li>Create your workspace (above)</li>
        <li>Upload a FAQ or policy document in the <Link href="/knowledge-base" className="text-primary hover:underline">Knowledge Base</Link></li>
        <li>Create a ticket in the <Link href="/tickets/inbox" className="text-primary hover:underline">Inbox</Link> and try AI classification</li>
      </ol>
    </div>
  );
}
