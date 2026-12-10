import Link from "next/link";

const FEATURES = [
  {
    title: "AI ticket classification",
    text: "Every ticket is analyzed for category, urgency, sentiment and department — with a confidence score and a suggested next action. Rule-based fallbacks keep it working offline.",
  },
  {
    title: "Knowledge-grounded replies",
    text: "Upload your FAQs and policies once. Suggested responses are drafted from your own documents with inline citations — and nothing is sent without a human clicking approve.",
  },
  {
    title: "Root-cause insights",
    text: "Recurring complaint patterns are detected from real ticket data. AI hypotheses and recommended corrective actions are clearly labeled as hypotheses, never as facts.",
  },
  {
    title: "Analytics that adds up",
    text: "Totals, resolution trends, sentiment and AI performance — all computed from actual database records in your workspace, exportable to CSV.",
  },
];

const STEPS = [
  { n: "1", title: "Create your workspace", text: "Sign up, name your business, and invite your team." },
  { n: "2", title: "Upload your knowledge base", text: "FAQs, policies and guides become searchable, citable context." },
  { n: "3", title: "Tickets get classified", text: "Category, urgency, sentiment and priority — explained, not just scored." },
  { n: "4", title: "Agents approve every reply", text: "Edit the AI draft, check its sources, then send. Humans stay in control." },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <span className="flex items-center gap-2 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground" aria-hidden="true">✓</span>
            ResolveAI
          </span>
          <nav className="flex items-center gap-3" aria-label="Account">
            <Link href="/auth/login" className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Log in</Link>
            <Link href="/auth/register" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity">Get started</Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-20 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Customer support, resolved with AI — approved by humans
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
          ResolveAI classifies tickets, retrieves answers from your own knowledge base, and drafts replies
          with citations. Your agents edit and approve every response before it reaches a customer.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/auth/register" className="rounded-lg bg-primary px-8 py-3 font-medium text-primary-foreground hover:opacity-90 transition-opacity">
            Create your workspace
          </Link>
          <Link href="/auth/login" className="rounded-lg border border-border px-8 py-3 font-medium hover:bg-muted transition-colors">
            Sign in
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16" aria-label="Features">
        <div className="grid gap-6 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <article key={f.title} className="rounded-xl border border-border bg-card p-6">
              <h2 className="font-semibold">{f.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-t border-border" aria-label="How it works">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="text-center text-2xl font-bold">How it works</h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-xl border border-border bg-card p-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-primary font-bold" aria-hidden="true">{s.n}</span>
                <h3 className="mt-3 font-medium">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-8 text-sm text-muted-foreground sm:flex-row">
          <p>ResolveAI — AI-assisted support with human approval.</p>
          <nav className="flex gap-5" aria-label="Legal">
            <Link href="/terms" className="hover:text-foreground transition-colors">Terms</Link>
            <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
