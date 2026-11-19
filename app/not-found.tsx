import Link from "next/link";
import { buttonClasses } from "@/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="dd-rise max-w-md space-y-6 text-center">
        <svg viewBox="0 0 200 140" className="dd-scribble mx-auto h-36 w-52 text-primary" aria-hidden style={{ ["--len" as string]: 520 }}>
          <path
            d="M100 20 c-8 0-12 8-10 14s10 8 14 2-2-16-4-16 M100 40 C 96 60, 92 75, 98 95 M98 95 C 90 110, 80 120, 70 132 M98 95 C 108 110, 116 120, 128 130 M96 52 C 80 58, 66 50, 52 40 M98 54 C 114 58, 130 52, 150 60"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <p className="kicker">404</p>
        <h1 className="font-serif text-6xl leading-none">
          This pose <span className="italic">walked off</span>.
        </h1>
        <p className="text-muted-foreground">The page you are looking for isn’t here. Maybe it’s on a break.</p>
        <div className="flex justify-center gap-2">
          <Link href="/" className={buttonClasses("default")}>Home</Link>
          <Link href="/library" className={buttonClasses("outline")}>Library</Link>
        </div>
      </div>
    </div>
  );
}
