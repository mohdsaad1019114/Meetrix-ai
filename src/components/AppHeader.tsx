import Link from "next/link";
import { Mic, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AppHeaderProps {
  showNewMeeting?: boolean;
  readOnlyLabel?: string;
}

export function AppHeader({
  showNewMeeting = true,
  readOnlyLabel,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/30">
            <Mic className="h-4 w-4" />
          </span>
          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-tight text-foreground">
              Meetrix AI
            </span>
            <span className="text-[11px] text-muted-foreground">
              Every Meeting. Every Insight.
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          {readOnlyLabel ? (
            <span className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
              {readOnlyLabel}
            </span>
          ) : null}
          {showNewMeeting ? (
            <Button asChild size="sm" className="gap-1.5 rounded-xl">
              <Link href="/meetings/new">
                <Plus className="h-4 w-4" />
                New meeting
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
