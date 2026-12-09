"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { navLinks, site, socials } from "@/content/site";
import { runtime } from "@/lib/stage/runtime";
import { TLink } from "./TLink";

const clean = (path: string) => (path.length > 1 ? path.replace(/\/+$/, "") : path);

export function Nav() {
  const pathname = clean(usePathname());
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  // the menu closes when the page changes
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    runtime.lock(open);
    if (!open) return;
    const links = () => Array.from(menu.current?.querySelectorAll<HTMLElement>("a, button") ?? []);
    links()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
      if (event.key !== "Tab") return;
      // keep focus inside the open menu (the toggle counts as part of it)
      const items = [toggle.current as HTMLElement, ...links()];
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <header className="nav">
        <TLink href="/" className="nav__brand" aria-label={`${site.name}, home`}>
          <picture>
            <source srcSet="/media/mark.webp" type="image/webp" />
            <img src="/media/mark.png" alt="" width={36} height={36} />
          </picture>
          <span>{site.name}</span>
        </TLink>
        <nav className="nav__links" aria-label="Main">
          {navLinks.map((link) => (
            <TLink key={link.href} href={link.href} className="nav__link" aria-current={pathname === link.href ? "page" : undefined}>
              {link.label}
            </TLink>
          ))}
        </nav>
        <button ref={toggle} type="button" className="nav__toggle" aria-expanded={open} aria-controls="menu" onClick={() => setOpen((v) => !v)}>
          {open ? "Close" : "Menu"}
          <span className="nav__bars" aria-hidden />
        </button>
      </header>

      <div ref={menu} id="menu" className="menu" data-open={open} role="dialog" aria-modal="true" aria-label="Menu" {...(open ? {} : ({ inert: "" } as object))}>
        <nav className="menu__links" aria-label="Main">
          {navLinks.map((link, i) => (
            <TLink key={link.href} href={link.href} className="menu__link" style={{ "--i": i } as React.CSSProperties} aria-current={pathname === link.href ? "page" : undefined}>
              {link.label}
            </TLink>
          ))}
        </nav>
        <div className="menu__foot">
          {socials.map((s) => (
            <a key={s.id} href={s.href} className="link" {...(s.id === "email" ? {} : { target: "_blank", rel: "noreferrer" })}>
              {s.label}
            </a>
          ))}
        </div>
      </div>
    </>
  );
}
