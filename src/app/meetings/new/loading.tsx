import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export default function NewMeetingLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader showNewMeeting={false} />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex flex-col gap-2">
            <div className="h-7 w-40 animate-pulse rounded-lg bg-card" />
            <div className="h-4 w-72 animate-pulse rounded bg-card/80" />
          </div>
          <div className="h-9 w-20 animate-pulse rounded-xl bg-card" />
        </div>

        <Card className="border-border bg-card">
          <CardContent className="flex flex-col gap-4 pt-6">
            <div className="h-10 w-full animate-pulse rounded-xl bg-muted/60" />
            <div className="flex justify-end">
              <div className="h-10 w-40 animate-pulse rounded-xl bg-muted/60" />
            </div>
          </CardContent>
        </Card>

        <Card className="flex-1 border-border bg-card">
          <CardHeader className="border-b border-border pb-3">
            <div className="h-5 w-32 animate-pulse rounded bg-muted/60" />
          </CardHeader>
          <CardContent className="py-12">
            <div className="mx-auto h-4 w-56 animate-pulse rounded bg-muted/50" />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
