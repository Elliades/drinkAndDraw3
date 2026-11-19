import type { ReferenceListItem } from "@/services/references";
import { RefImage } from "./ref-image";

/**
 * A slowly drifting wall of references: columns scroll in alternating
 * directions (CSS only), paused on hover. Each column is duplicated so the
 * -50% translate loops seamlessly.
 */
export function HeroMosaic({ items, columns = 4 }: { items: ReferenceListItem[]; columns?: number }) {
  const cols: ReferenceListItem[][] = Array.from({ length: columns }, () => []);
  items.forEach((it, i) => cols[i % columns]!.push(it));

  return (
    <div
      className="dd-mosaic relative h-full overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]"
      aria-hidden
    >
      <div className="flex h-full gap-3">
        {cols.map((col, ci) => (
          <div key={ci} className="min-w-0 flex-1">
            <div
              className="dd-col flex flex-col gap-3"
              data-dir={ci % 2 ? "down" : "up"}
              style={{ ["--dur" as string]: `${70 + ci * 14}s` }}
            >
              {[...col, ...col].map((it, i) => (
                <div
                  key={`${it.id}-${i}`}
                  className="overflow-hidden rounded-2xl bg-muted shadow-soft"
                  style={{ aspectRatio: it.width && it.height ? `${it.width} / ${it.height}` : "3 / 4" }}
                >
                  <RefImage
                    src={it.thumbnailUrl}
                    fallbackSrc={it.url}
                    alt=""
                    eager={i < 3}
                    className="h-full w-full object-cover grayscale-[35%] transition duration-700 hover:grayscale-0"
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
