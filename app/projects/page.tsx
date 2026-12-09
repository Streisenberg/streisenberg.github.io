import type { Metadata } from "next";
import { PublicationList } from "@/components/PublicationList";
import { TLink } from "@/components/shell/TLink";
import { publications, talks } from "@/content/publications";

export const metadata: Metadata = {
  title: "Projects and publications",
  description: "Publications, preprints and conference talks on spatial multi-omics, acute myeloid leukemia and the bone marrow microenvironment.",
  alternates: { canonical: "/projects/" },
};

export default function Projects() {
  return (
    <>
      <header className="scene head" data-scene="medal" data-pose="header" data-tint="#f2c866">
        <div className="wrap">
          <div className="head__copy">
            <h1 className="display rise" style={{ fontSize: "clamp(2.8rem, 6.6vw, 5.6rem)" }}>
              Projects &amp; publications
            </h1>
            <p className="lede rise" style={{ animationDelay: "0.3s" }}>
              Exploring the spatial universe of cells through computational methods, open-source tools, and collaborative research.
            </p>
          </div>
        </div>
      </header>

      <div className="scene" data-scene="dust" data-tint="#f2c866">
        <section className="section">
          <div className="wrap">
            <h2 className="subtitle section__title">Publications</h2>
            <PublicationList items={publications} logos />
          </div>
        </section>

        <section className="section band">
          <div className="wrap">
            <h2 className="subtitle section__title">Symposiums and conferences</h2>
            <ol className="pubs">
              {talks.map((t) => (
                <li key={t.id} className="talk">
                  <div className="pub__where">
                    {t.logo ? (
                      <span className={`pub__logo${t.id.startsWith("eha") ? " pub__logo--dark" : ""}`} style={{ marginBottom: "0.8rem" }}>
                        <img src={t.logo.src} alt="" width={t.logo.width} height={t.logo.height} loading="lazy" decoding="async" />
                      </span>
                    ) : null}
                    <span className="pub__journal">
                      {t.short} {t.year}
                    </span>
                    <span>{t.kind}</span>
                  </div>
                  <div>
                    <h3 className="pub__title">
                      {t.href ? (
                        <a href={t.href} target="_blank" rel="noreferrer">
                          {t.title}
                        </a>
                      ) : (
                        t.title
                      )}
                    </h3>
                    <p className="pub__summary">{t.summary}</p>
                    <p className="pub__foot">
                      <span className="pub__tags">{t.event}</span>
                      {t.href ? (
                        <a className="link" href={t.href} target="_blank" rel="noreferrer">
                          {t.linkLabel}
                        </a>
                      ) : null}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="section band">
          <div className="wrap cta">
            <h2 className="title">Interested in collaboration?</h2>
            <p className="prose">
              I’m always looking for new research collaborations and opportunities to apply computational methods to biological questions.
            </p>
            <TLink href="/contact" className="btn btn--solid">
              Let’s talk
            </TLink>
          </div>
        </section>
      </div>
    </>
  );
}
