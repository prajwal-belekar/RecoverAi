"use client";

import { Button } from "@/components/ui/Button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-danger/10 border border-danger/30 p-6" role="alert">
        <h2 className="font-semibold text-danger">Something went wrong</h2>
        <p className="mt-1 text-sm text-muted-foreground">{error.message || "An unexpected error occurred."}</p>
      </div>
      <Button onClick={() => reset()}>Try again</Button>
    </div>
  );
}
