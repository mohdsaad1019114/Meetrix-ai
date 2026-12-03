import { Suspense } from "react";
import {
  MeetingDetailClient,
  MeetingDetailSkeleton,
} from "@/components/MeetingDetailClient";

export default function MeetingDetailPage() {
  return (
    <Suspense fallback={<MeetingDetailSkeleton />}>
      <MeetingDetailClient />
    </Suspense>
  );
}
