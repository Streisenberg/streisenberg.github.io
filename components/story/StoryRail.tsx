"use client";

import { useEffect, useState } from "react";
import { runtime, type StoryState } from "@/lib/stage/runtime";

/** The stops of the story, down the right edge of wide screens. */
export function StoryRail() {
  const [story, setStory] = useState<StoryState>({ beats: [], active: -1 });
  useEffect(() => runtime.subscribe(setStory), []);
  if (!story.beats.length) return null;

  return (
    <nav className="rail" aria-label="Story">
      {story.beats.map((beat, i) => (
        <button key={beat.label} type="button" className="rail__stop" aria-current={i === story.active ? "true" : undefined} onClick={() => runtime.scrollTo(beat.el)}>
          <span className="rail__name">{beat.label}</span>
          <span className="rail__tick" aria-hidden />
        </button>
      ))}
    </nav>
  );
}

/** A button that scrolls to an element on the page. */
export function ScrollButton({ to, className, children }: { to: string; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        const el = document.getElementById(to);
        if (el) runtime.scrollTo(el);
      }}
    >
      {children}
    </button>
  );
}
