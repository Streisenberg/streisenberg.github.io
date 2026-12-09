"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { runtime } from "@/lib/stage/runtime";
import { Footer } from "./Footer";
import { Nav } from "./Nav";
import { navigation } from "./TLink";

/**
 * Everything that outlives a page change: the stage canvas, the navigation
 * and the footer. Pages are rendered into <main> and only mark their scenes.
 */
export function Shell({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pathname = usePathname();
  const mounted = useRef(false);

  useEffect(() => (canvas.current ? runtime.mount(canvas.current) : undefined), []);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true; // first paint: mount() has already read the scenes
      return;
    }
    runtime.arrive(navigation.fresh);
    navigation.fresh = false;
  }, [pathname]);

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <canvas ref={canvas} className="stage" aria-hidden />
      <div className="progress" ref={(el) => runtime.trackProgress(el)} aria-hidden />
      <Nav />
      <main id="main" className="page" tabIndex={-1}>
        {children}
      </main>
      <Footer />
    </>
  );
}
