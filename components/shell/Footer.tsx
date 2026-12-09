"use client";

import { cities, navLinks, site, socials } from "@/content/site";
import { runtime } from "@/lib/stage/runtime";
import { City } from "@/components/ui/Clock";
import { TLink } from "./TLink";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer__grid">
          <div>
            <p className="footer__name">
              {site.name}, {site.credential}
            </p>
            <p className="footer__fields">{site.fields.map((s, i) => (i ? s.charAt(0).toLowerCase() + s.slice(1) : s)).join(", ")}.</p>
          </div>
          <div className="footer__clocks" aria-label="Local time in Istanbul and Houston">
            {cities.map((c) => (
              <City key={c.id} name={c.name} timeZone={c.timeZone} lat={c.lat} lng={c.lng} />
            ))}
          </div>
          <nav className="footer__nav" aria-label="Footer">
            {navLinks.map((l) => (
              <TLink key={l.href} href={l.href}>
                {l.label}
              </TLink>
            ))}
            <a href={socials.find((s) => s.id === "scholar")!.href} target="_blank" rel="noreferrer">
              Google Scholar
            </a>
            <button type="button" className="footer__top" onClick={() => runtime.scrollTo(0)}>
              Return to start
            </button>
          </nav>
        </div>
        <div className="footer__base">
          <p>
            © {new Date().getFullYear()} {site.name}, {site.credential}
          </p>
          <p>
            Landscapes drawn from open data: © OpenStreetMap contributors; Sentinel-2 cloudless by EOX (contains modified Copernicus Sentinel
            data 2016); Mapzen terrain tiles; USGS orthoimagery; Natural Earth.
          </p>
        </div>
      </div>
    </footer>
  );
}
