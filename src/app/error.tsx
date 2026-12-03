"use client";

import Link from "next/link";
import { AlertCircle, RotateCcw } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full border-recording/30 bg-card">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-recording/15 text-recording">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-semibold">Something went wrong</h1>
            <p className="max-w-md text-sm text-muted-foreground">
              {error.message || "An unexpected error occurred."}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={reset}
                className="gap-1.5 rounded-xl"
              >
                <RotateCcw className="h-4 w-4" />
                Try again
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <Link href="/">Dashboard</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
