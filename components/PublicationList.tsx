import type { Publication } from "@/content/publications";

/** Publications as plain rows. `logos` adds the journal marks (used on the Projects page). */
export function PublicationList({ items, logos = false }: { items: Publication[]; logos?: boolean }) {
  return (
    <ol className="pubs">
      {items.map((p) => (
        <li key={p.id} className={`pub${p.featured ? " pub--lead" : ""}`}>
          <div className="pub__where">
            {logos && p.logo ? (
              <span className="pub__logo" style={{ marginBottom: "0.8rem" }}>
                <img src={p.logo.src} alt="" width={p.logo.width} height={p.logo.height} loading="lazy" decoding="async" />
              </span>
            ) : null}
            <span className="pub__journal">{p.journal}</span>
            {p.year ? <span>{p.year}</span> : null}
            {p.status ? (
              <>
                {p.year ? " " : null}
                <span className="pub__state">{p.status}</span>
              </>
            ) : null}
          </div>
          <div>
            <h3 className="pub__title">
              {p.href ? (
                <a href={p.href} target="_blank" rel="noreferrer">
                  {p.title}
                </a>
              ) : (
                p.title
              )}
            </h3>
            <p className="pub__summary">{p.summary}</p>
            <p className="pub__foot">
              <span className="pub__tags">{p.tags.join(", ")}</span>
              {p.href ? (
                <a className="link" href={p.href} target="_blank" rel="noreferrer">
                  {p.journal === "bioRxiv" ? "Read the preprint" : "Read the paper"}
                </a>
              ) : null}
              {p.code ? (
                <a className="link" href={p.code} target="_blank" rel="noreferrer">
                  Code on GitHub
                </a>
              ) : null}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
