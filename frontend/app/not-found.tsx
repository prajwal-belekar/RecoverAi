import Link from "next/link";
import { Button } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <h1 className="text-4xl font-bold text-foreground">404</h1>
      <p className="text-muted-foreground">This page doesn&apos;t exist (or may have moved).</p>
      <div className="flex gap-3">
        <Link href="/dashboard"><Button>Go to dashboard</Button></Link>
        <Link href="/"><Button variant="outline">Home</Button></Link>
      </div>
    </main>
  );
}
