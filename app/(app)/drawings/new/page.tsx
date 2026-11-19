import { requireUser } from "@/auth/guards";
import { getReferenceById } from "@/services/references";
import { UploadForm } from "./UploadForm";

interface PageProps {
  searchParams: Promise<{ referenceId?: string }>;
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Upload a drawing" };

export default async function UploadDrawingPage({ searchParams }: PageProps) {
  await requireUser();
  const params = await searchParams;
  const reference = params.referenceId ? await getReferenceById(params.referenceId).catch(() => null) : null;

  return (
    <div className="page max-w-3xl space-y-10 pt-8 md:pt-14">
      <header className="dd-rise">
        <p className="kicker mb-3">Sketchbook</p>
        <h1 className="font-serif text-5xl leading-[0.95] md:text-7xl">
          Pin a <span className="italic">drawing</span>
        </h1>
        <p className="mt-3 text-muted-foreground">PNG, JPEG or WebP, up to 10 MB.</p>
      </header>
      <UploadForm
        reference={
          reference
            ? { id: reference.id, title: reference.title ?? reference.filename, thumbnailUrl: reference.thumbnailUrl, url: reference.url }
            : null
        }
      />
    </div>
  );
}
