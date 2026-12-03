import Link from "next/link";
import { Plus } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { MeetingDashboard } from "@/components/MeetingDashboard";
import { Button } from "@/components/ui/button";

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

        <MeetingDashboard />
      </main>
    </div>
  );
}
