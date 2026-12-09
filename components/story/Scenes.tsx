import type { CSSProperties } from "react";
import { PublicationList } from "@/components/PublicationList";
import { TLink } from "@/components/shell/TLink";
import { CopyEmail } from "@/components/ui/CopyEmail";
import { DownIcon, MailIcon } from "@/components/ui/Icons";
import { sceneAccent, type Chapter } from "@/content/journey";
import { inProgressCount, publications, publishedCount } from "@/content/publications";
import { site } from "@/content/site";
import { ScrollButton } from "./StoryRail";

const order = (i: number) => ({ "--i": i }) as CSSProperties;
const accent = (colour: string) => ({ "--accent": colour }) as CSSProperties;
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const word = (n: number) => WORDS[n] ?? String(n);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "A, B, C" read as one phrase: only the first item keeps its capital. */
export const phrase = (items: readonly string[]) => items.map((s, i) => (i ? s.charAt(0).toLowerCase() + s.slice(1) : s)).join(", ");

export function Hero() {
  return (
    <section className="scene hero" data-scene="tissue" data-pose="hero" data-tint={sceneAccent.hero} data-beat="Start" style={accent(sceneAccent.hero)}>
      <div className="hero__pin">
        <div className="hero__copy">
          <p className="hero__role rise" style={order(0)}>
            {phrase(site.roles)}
          </p>
          <h1 className="display rise" style={order(1)}>
            {site.name}
            <span className="hero__cred">{site.credential}</span>
          </h1>
          <p className="hero__tagline rise" style={order(2)}>
            {site.tagline}
          </p>
          <div className="hero__actions rise" style={order(3)}>
            <ScrollButton to="istanbul" className="btn btn--solid">
              Follow the journey
              <DownIcon />
            </ScrollButton>
            <ScrollButton to="research" className="btn">
              Publications
            </ScrollButton>
          </div>
          <p className="figure-note rise" style={order(4)}>
            <b>Fig. 1.</b> A stylised section of bone marrow, drawn one cell at a time. Scroll, and the same cells rebuild every place this
            story passes through.
          </p>
        </div>
      </div>
    </section>
  );
}

export function ChapterScene({ chapter, index, lead = 1, arrival }: { chapter: Chapter; index: number; lead?: number; arrival?: string }) {
  return (
    <section
      id={chapter.id}
      className="scene chapter"
      data-scene={chapter.formation}
      data-pose={index % 2 === 0 ? "left" : "right"}
      data-tint={chapter.accent}
      data-beat={chapter.beat}
      data-lead={lead}
      style={{ "--accent": chapter.accent, "--lead": lead } as CSSProperties}
    >
      {arrival ? <p className="crossing">{arrival}</p> : null}
      <div className="chapter__pin">
        <div className="chapter__copy">
          <p className="chapter__meta" style={order(0)}>
            <span className="chapter__no">{String(index + 1).padStart(2, "0")}</span>
            <span className="chapter__rule" aria-hidden />
            <span>{chapter.when}</span>
            <span className="chapter__place">
              <span className="chapter__rule" aria-hidden />
              {chapter.place}
            </span>
          </p>
          <h2 className="title" style={order(1)}>
            {chapter.institution}
          </h2>
          <p className="chapter__role" style={order(2)}>
            {chapter.role}
            {chapter.lab ? <span>, {chapter.lab}</span> : null}
          </p>
          <p className="prose" style={order(3)}>
            {chapter.body}
          </p>
          <dl className="facts" style={order(4)}>
            <div>
              <dt>Focus</dt>
              <dd>{chapter.focus.join(", ")}</dd>
            </div>
            {chapter.outside ? (
              <div>
                <dt>Outside the lab</dt>
                <dd>{chapter.outside.join(", ")}</dd>
              </div>
            ) : null}
            <div className="facts__drawn">
              <dt>Drawn here</dt>
              <dd>{chapter.drawn}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

/** A journey the cells make as a vehicle: it crosses the screen under one line of text. */
export function Passage({ chapter, tint }: { chapter: Chapter; tint: string }) {
  const p = chapter.passage;
  if (!p?.vehicle) return null;
  return (
    <section className="scene passage" data-scene={p.vehicle} data-pose={p.heading ?? "centre"} data-tint={tint} data-lead={0.9}>
      <p className="passage__line">{p.line}</p>
    </section>
  );
}

export function Research() {
  return (
    <section id="research" className="scene research" data-scene="medal" data-pose="research" data-tint={sceneAccent.research} data-beat="Research" style={accent(sceneAccent.research)}>
      <div className="research__grid">
        <div className="research__head">
          <h2 className="title">Publications</h2>
          <p className="prose">
            {capital(word(publishedCount))} papers published and {word(inProgressCount)} in progress, on acute myeloid leukemia and the
            microenvironment it lives in.
          </p>
        </div>
        <div className="research__body">
          <PublicationList items={publications} />
          <p style={{ marginTop: "2rem" }}>
            <TLink href="/projects" className="btn">
              Talks and all projects
            </TLink>
          </p>
        </div>
      </div>
    </section>
  );
}

export function Reach() {
  return (
    <section id="contact" className="scene reach" data-scene="globe" data-pose="contact" data-tint={sceneAccent.contact} data-beat="Contact" style={accent(sceneAccent.contact)}>
      <div className="reach__inner">
        <h2 className="title">Let’s connect</h2>
        <p className="prose">
          Interested in collaborating on research, discussing spatial multi-omics, or just want to say hello? I’d love to hear from you.
        </p>
        <div className="reach__actions">
          <a className="btn btn--solid" href={`mailto:${site.email}`}>
            <MailIcon />
            {site.email}
          </a>
          <CopyEmail />
          <TLink href="/contact" className="btn">
            Write a message
          </TLink>
        </div>
      </div>
    </section>
  );
}
