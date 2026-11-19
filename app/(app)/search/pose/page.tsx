import { Suspense } from "react";
import { PoseSearchClient } from "./PoseSearchClient";

export const metadata = {
  title: "Pose search",
  description: "Find reference poses by mannequin, photo, or description",
};

export default function PoseSearchPage() {
  return (
    <div className="page space-y-8 pt-8 md:pt-14">
      <header className="dd-rise max-w-3xl">
        <p className="kicker mb-3">Pose search</p>
        <h1 className="font-serif text-5xl leading-[0.95] md:text-7xl">
          Pose it, <span className="italic">find it</span>.
        </h1>
        <p className="mt-4 text-muted-foreground">
          Bend the mannequin into the pose you have in mind and we pull the closest references. You can also start from a
          photo, describe it in words, or hit “Similar” on any result.
        </p>
      </header>
      <Suspense>
        <PoseSearchClient />
      </Suspense>
    </div>
  );
}
