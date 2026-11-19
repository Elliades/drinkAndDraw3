import Link from "next/link";
import { AppNav, Logo } from "@/ui/app-nav";
import { getOptionalUser } from "@/auth/guards";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getOptionalUser();

  return (
    <div className="flex min-h-screen flex-col">
      <AppNav
        user={
          user
            ? {
                name: user.name ?? null,
                email: user.email ?? null,
                handle: user.handle,
                image: user.image ?? null,
                role: user.role,
              }
            : null
        }
      />
      <main className="flex-1 pb-28 md:pb-0">{children}</main>
      <footer className="page mt-24 hidden flex-col items-start justify-between gap-6 border-t border-border py-10 text-sm text-muted-foreground md:flex md:flex-row md:items-center">
        <Link href="/" className="group flex items-center gap-3">
          <Logo />
          <span className="font-serif text-2xl text-foreground">
            Draw. Drink. <span className="italic text-primary">Repeat.</span>
          </span>
        </Link>
        <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer">
          <Link href="/practice" className="hover:text-foreground">Practice</Link>
          <Link href="/library" className="hover:text-foreground">Library</Link>
          <Link href="/search/pose" className="hover:text-foreground">Pose search</Link>
          <Link href="/search" className="hover:text-foreground">Search</Link>
        </nav>
      </footer>
    </div>
  );
}
