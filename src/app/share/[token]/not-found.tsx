import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function ShareNotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader showNewMeeting={false} readOnlyLabel="Shared link" />
      <main className="mx-auto flex w-full max-w-3xl flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full border-border bg-card">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <FileQuestion className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-semibold">Shared meeting not found</h1>
            <p className="max-w-md text-sm text-muted-foreground">
              This share link is invalid or no longer available.
            </p>
            <Button asChild variant="secondary" className="mt-2 rounded-xl">
              <Link href="/">Go to Meetrix AI</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
