import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <Link href="/" className="text-sm text-primary hover:underline">← Back to ResolveAI</Link>
      <h1 className="mt-6 text-3xl font-bold text-foreground">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: December 2026</p>
      <div className="mt-8 space-y-6 text-muted-foreground leading-relaxed">
        <section>
          <h2 className="text-lg font-semibold text-foreground">1. What we collect</h2>
          <p className="mt-2">Account data (name, email), workspace data, support tickets, knowledge-base documents you upload, and AI interaction records (classifications, generated drafts, approvals). Passwords are stored only as bcrypt hashes; API keys are provided via environment variables and never stored in the database.</p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">2. How it is used</h2>
          <p className="mt-2">To operate your workspace: triage tickets, search your knowledge base, draft responses for agent approval, and compute analytics from your own records. Workspaces are isolated — one workspace cannot access another&apos;s data.</p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">3. AI providers</h2>
          <p className="mt-2">Ticket text and knowledge-base chunks are sent to the configured AI provider (OpenAI by default) for classification, embeddings and draft generation. Configure your own provider keys in deployment.</p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">4. Your choices</h2>
          <p className="mt-2">You may delete tickets and documents at any time from the product, and deactivate accounts via workspace settings. Contact support to request export or erasure of your data.</p>
        </section>
      </div>
    </main>
  );
}
