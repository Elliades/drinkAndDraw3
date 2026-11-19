import { Suspense } from "react";
import { PoseSearchClient } from "./PoseSearchClient";

export const metadata = {
  title: "Pose search — drinkAndDraw",
  description: "Find reference poses by stick figure, photo, or description",
};

export default function PoseSearchPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pose search</h1>
        <p className="text-sm text-muted-foreground">
          Pick a starting pose, adjust it, and find matching references. Or start from a photo,
          or hit “Similar” on any result.
        </p>
      </div>
      <Suspense>
        <PoseSearchClient />
      </Suspense>
    </div>
  );
}
