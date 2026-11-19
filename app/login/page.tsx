import Link from "next/link";
import { ArrowLeft, KeyRound } from "lucide-react";
import { signIn } from "@/auth";
import { listReferences } from "@/services/references";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { HeroMosaic } from "@/ui/hero-mosaic";
import { Logo } from "@/ui/app-nav";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

const hasGoogle = !!process.env.AUTH_GOOGLE_ID && !!process.env.AUTH_GOOGLE_SECRET;
const devSecret = process.env.AUTH_DEV_SECRET;
const hasDevLogin =
  process.env.NODE_ENV === "development" && typeof devSecret === "string" && devSecret.length >= 8;

export default async function LoginPage() {
  const hasAnyProvider = hasGoogle || hasDevLogin;
  const wall = await listReferences({ sort: "random", randomSeed: `${Date.now()}`, pageSize: 18 }).catch(() => null);

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-muted lg:block">
        <div className="absolute inset-0 p-4 opacity-90">{wall ? <HeroMosaic items={wall.items} columns={3} /> : null}</div>
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-background" />
        <p className="absolute bottom-10 left-10 max-w-sm font-serif text-5xl leading-[0.95] text-white [text-shadow:0_2px_30px_rgba(0,0,0,0.6)]">
          Ten thousand poses <span className="italic">to go.</span>
        </p>
      </div>

      <div className="flex flex-col px-6 py-6 md:px-12">
        <Link href="/" className="group inline-flex items-center gap-2 self-start text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" /> Back
        </Link>

        <div className="dd-rise m-auto w-full max-w-sm space-y-8 py-12">
          <div className="space-y-4">
            <Logo className="h-12 w-12" />
            <h1 className="font-serif text-5xl leading-[0.95]">
              Welcome to the <span className="italic text-primary">atelier</span>.
            </h1>
            <p className="text-muted-foreground">Sign in to save drawings, favourites and comments.</p>
          </div>

          {hasAnyProvider ? (
            <div className="space-y-5">
              {hasGoogle ? (
                <form
                  action={async () => {
                    "use server";
                    await signIn("google", { redirectTo: "/" });
                  }}
                >
                  <Button type="submit" variant="ink" size="lg" className="w-full">
                    <GoogleMark /> Continue with Google
                  </Button>
                </form>
              ) : null}

              {hasGoogle && hasDevLogin ? (
                <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
                  <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
                </div>
              ) : null}

              {hasDevLogin ? (
                <form
                  className="space-y-3 rounded-3xl border border-dashed border-border p-4"
                  action={async (formData) => {
                    "use server";
                    await signIn("dev", {
                      secret: String(formData.get("secret") ?? ""),
                      redirectTo: "/",
                    });
                  }}
                >
                  <label htmlFor="dev-secret" className="flex items-center gap-2 text-sm font-semibold">
                    <KeyRound className="h-4 w-4 text-primary" /> Local development
                  </label>
                  <Input
                    id="dev-secret"
                    name="secret"
                    type="password"
                    autoComplete="off"
                    required
                    placeholder="AUTH_DEV_SECRET from .env.local"
                  />
                  <Button type="submit" variant="outline" className="w-full">
                    Sign in (dev)
                  </Button>
                </form>
              ) : null}
            </div>
          ) : (
            <div className="space-y-3 rounded-3xl border border-dashed border-border p-5 text-sm text-muted-foreground">
              <p className="font-semibold text-foreground">No sign-in provider is configured.</p>
              <ul className="list-inside list-disc space-y-1.5 text-xs">
                <li>
                  <strong className="text-foreground">Google:</strong> set <code className="rounded bg-muted px-1">AUTH_GOOGLE_ID</code> and{" "}
                  <code className="rounded bg-muted px-1">AUTH_GOOGLE_SECRET</code> in <code className="rounded bg-muted px-1">.env.local</code>.
                </li>
                <li>
                  <strong className="text-foreground">Local dev:</strong> add <code className="rounded bg-muted px-1">AUTH_DEV_SECRET</code> (8+
                  characters). Optional: <code className="rounded bg-muted px-1">AUTH_DEV_EMAIL</code>.
                </li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.4-1.6 4-5.5 4-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}
