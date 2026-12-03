import Link from "next/link";
import { Mic, Plus } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Meetings</h1>
            <p className="text-sm text-muted-foreground">
              Record live meetings, track speaker transcripts, and extract
              decisions and action items.
            </p>
          </div>
          <Button asChild className="gap-2 rounded-xl">
            <Link href="/meetings/new">
              <Plus className="h-4 w-4" />
              New meeting
            </Link>
          </Button>
        </div>

        <Card className="border-border bg-card">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Mic className="h-6 w-6" />
            </div>
            <h2 className="text-base font-medium">No meetings recorded yet</h2>
            <p className="max-w-md text-sm text-muted-foreground">
              Start a new meeting to capture microphone or browser tab audio
              with real-time speaker diarization.
            </p>
            <Button asChild variant="secondary" className="mt-2 rounded-xl">
              <Link href="/meetings/new">Start your first meeting</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
