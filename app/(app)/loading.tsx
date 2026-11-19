/** Shown while a page's server data loads: a gesture line drawing itself. */
export default function Loading() {
  return (
    <div className="grid min-h-[60vh] place-items-center" role="status" aria-label="Loading">
      <svg viewBox="0 0 120 60" className="h-16 w-32 text-primary" aria-hidden>
        <path
          d="M8 46 C 26 8, 44 8, 56 30 S 88 56, 112 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="160"
          className="animate-[dd-loop_1.6s_ease-in-out_infinite]"
        />
      </svg>
    </div>
  );
}
