import Link from "next/link";

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <Link href="/" className="text-sm text-primary hover:underline">← Back to ResolveAI</Link>
      <h1 className="mt-6 text-3xl font-bold text-foreground">Terms of Service</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: December 2026</p>
      <div className="mt-8 space-y-6 text-muted-foreground leading-relaxed">
        <section>
          <h2 className="text-lg font-semibold text-foreground">1. The service</h2>
          <p className="mt-2">ResolveAI provides AI-assisted customer-support tooling: ticket management, classification, knowledge-base search and suggested responses. Suggestions are always reviewed by a human agent before being sent to a customer.</p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">2. Your account</h2>
          <p className="mt-2">You are responsible for keeping your credentials confidential and for activity under your workspace. Notify us immediately of any unauthorized use.</p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">3. Your content</h2>
          <p className="mt-2">Tickets and documents you upload remain yours. You grant us the rights needed to operate the service (including sending content to the configured AI provider for classification, embedding and response drafting).</p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">4. Acceptable use</h2>
          <p className="mt-2">Do not misuse the service, attempt to access other workspaces, or upload unlawful content. We may suspend accounts that violate these terms.</p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">5. Availability</h2>
          <p className="mt-2">The service is provided “as is” without warranties. AI features degrade gracefully to rule-based fallbacks when a provider is unavailable.</p>
        </section>
      </div>
    </main>
  );
}
