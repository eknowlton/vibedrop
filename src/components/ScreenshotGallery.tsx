"use client";

import { useState } from "react";

export function ScreenshotGallery({
  screenshots,
  title,
}: {
  screenshots: string[];
  title: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  if (screenshots.length === 0) return null;

  const current = screenshots[activeIndex] ?? screenshots[0];

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
        <img
          src={current}
          alt={`${title} screenshot ${activeIndex + 1}`}
          className="aspect-video w-full object-cover"
        />
      </div>

      {screenshots.length > 1 && (
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {screenshots.map((src, idx) => (
            <button
              key={`${src}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl border transition ${
                idx === activeIndex
                  ? "border-violet-500 ring-2 ring-violet-500/30"
                  : "border-zinc-800 opacity-70 hover:opacity-100"
              }`}
            >
              <img
                src={src}
                alt={`Thumbnail ${idx + 1}`}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
