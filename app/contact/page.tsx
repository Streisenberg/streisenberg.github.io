import type { Metadata } from "next";
import { Composer } from "@/components/ui/Composer";
import { CopyEmail } from "@/components/ui/CopyEmail";
import { Socials } from "@/components/ui/Socials";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch about research collaborations, spatial multi-omics, or to say hello.",
  alternates: { canonical: "/contact/" },
};

export default function Contact() {
  return (
    <>
      <header className="scene head" data-scene="globe" data-pose="header" data-tint="#6fa8ff">
        <div className="wrap">
          <div className="head__copy">
            <h1 className="display rise">Let’s connect</h1>
            <p className="lede rise" style={{ animationDelay: "0.3s" }}>
              Interested in collaborating on research, discussing spatial multi-omics, or just want to say hello? I’d love to hear from you.
            </p>
          </div>
        </div>
      </header>

      <div className="scene" data-scene="dust" data-tint="#6fa8ff">
        <section className="section">
          <div className="wrap columns columns--split">
            <div>
              <dl className="details">
                <div>
                  <dt>Email</dt>
                  <dd>
                    <a className="link" href={`mailto:${site.email}`}>
                      {site.email}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt>Location</dt>
                  <dd>
                    {site.affiliation}
                    <br />
                    {site.city}, {site.country}
                  </dd>
                </div>
              </dl>
              <div style={{ marginTop: "1.75rem" }}>
                <CopyEmail />
              </div>
              <div style={{ marginTop: "2.5rem" }}>
                <Socials only={["github", "linkedin", "x", "scholar", "researchgate"]} />
              </div>
            </div>
            <Composer />
          </div>
        </section>
      </div>
    </>
  );
}
