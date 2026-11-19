import { redirect } from "next/navigation";
import { AtSign, LogOut } from "lucide-react";
import { requireUser } from "@/auth/guards";
import { Button } from "@/ui/button";
import { updateHandleAction, signOutAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your profile" };

export default async function ProfileEditPage() {
  const user = await requireUser();
  if (user.handle) redirect(`/u/${user.handle}`);

  return (
    <div className="page max-w-xl space-y-10 pt-8 md:pt-16">
      <header className="dd-rise">
        <p className="kicker mb-3">One last thing</p>
        <h1 className="font-serif text-5xl leading-[0.95] md:text-6xl">
          Pick your <span className="italic">signature</span>.
        </h1>
        <p className="mt-3 text-muted-foreground">Your public handle, shown on your drawings and comments.</p>
      </header>
      <form action={updateHandleAction} className="dd-rise space-y-4" style={{ ["--d" as string]: 1 }}>
        <label className="block space-y-2">
          <span className="relative block">
            <AtSign className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <input
              name="handle"
              required
              minLength={3}
              maxLength={32}
              pattern="^[a-z0-9_-]+$"
              placeholder="my-handle"
              aria-label="Handle"
              autoFocus
              className="h-16 w-full rounded-full border border-input bg-card pl-12 pr-5 font-serif text-2xl shadow-soft placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-4 focus:ring-accent"
            />
          </span>
          <span className="block px-5 text-xs text-muted-foreground">3 to 32 characters: lowercase letters, digits, dashes, underscores.</span>
        </label>
        <Button type="submit" size="lg" className="w-full">
          Save my handle
        </Button>
      </form>
      <form action={signOutAction} className="text-center">
        <Button type="submit" variant="ghost" size="sm">
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </form>
    </div>
  );
}
