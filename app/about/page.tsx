import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { TLink } from "@/components/shell/TLink";
import { Socials } from "@/components/ui/Socials";
import { bio, skills } from "@/content/about";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "About",
  description: "Computational biologist and spatial multi-omics researcher in Houston, Texas, working on bone marrow biology and acute myeloid leukemia.",
  alternates: { canonical: "/about/" },
};

export default function About() {
  return (
    <div className="scene" data-scene="dust" data-tint="#8f85ff">
      <div className="wrap">
        <header className="about-head">
          <div className="portrait rise" style={{ "--i": 0 } as CSSProperties}>
            <picture>
              <source type="image/webp" srcSet="/media/portrait-480.webp 480w, /media/portrait-800.webp 800w, /media/portrait-1200.webp 1200w" sizes="(min-width: 760px) 20rem, 90vw" />
              <img src="/media/portrait-800.jpg" alt={`Portrait of ${site.name}`} width={800} height={1062} fetchPriority="high" />
            </picture>
          </div>
          <div>
            <h1 className="display rise" style={{ "--i": 1, fontSize: "clamp(2.9rem, 7vw, 6rem)" } as CSSProperties}>
              {site.name}
            </h1>
            <div className="who rise" style={{ "--i": 2 } as CSSProperties}>
              <strong>Computational biologist and spatial multi-omics researcher</strong>
              <span>
                {site.affiliation}, {site.city}
              </span>
            </div>
            <div className="rise" style={{ "--i": 3, marginTop: "2rem" } as CSSProperties}>
              <Socials />
            </div>
          </div>
        </header>
      </div>

      <section className="section band">
        <div className="wrap columns columns--split">
          <h2 className="subtitle">About me</h2>
          <div>
            <p className="lede">{bio[0]}</p>
            <p className="prose" style={{ marginTop: "1.5rem", maxWidth: "40rem" }}>
              {bio[1]}
            </p>
          </div>
        </div>
      </section>

      <section className="section band">
        <div className="wrap">
          <h2 className="subtitle section__title">Skills and technologies</h2>
          <div className="columns columns--3">
            {skills.map((group) => (
              <div key={group.area} className="skill" style={{ "--accent": group.accent } as CSSProperties}>
                <h3>{group.area}</h3>
                <ul>
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section band">
        <div className="wrap cta">
          <h2 className="title">Interested in collaborating?</h2>
          <p className="prose">
            I’m always open to discussing new research opportunities, collaborations, or just chatting about spatial biology.
          </p>
          <TLink href="/contact" className="btn btn--solid">
            Get in touch
          </TLink>
        </div>
      </section>
    </div>
  );
}
