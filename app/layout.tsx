import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell/Shell";
import { site, socials } from "@/content/site";
import { sans, serif, serifItalic } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name}, ${site.credential} — Spatial multi-omics`, template: `%s — ${site.name}` },
  description: site.description,
  authors: [{ name: site.name, url: site.url }],
  keywords: ["spatial multi-omics", "computational biology", "bone marrow", "acute myeloid leukemia", "spatial transcriptomics", "single-cell", "bioinformatics"],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: site.name,
    title: `${site.name}, ${site.credential}`,
    description: site.tagline,
    url: "/",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "A tissue section drawn as a field of coloured cells" }],
  },
  twitter: { card: "summary_large_image", title: `${site.name}, ${site.credential}`, description: site.tagline, images: ["/og.jpg"] },
};

export const viewport: Viewport = { themeColor: "#05070f", colorScheme: "dark" };

const person = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: site.name,
  honorificSuffix: site.credential,
  jobTitle: site.role,
  description: site.description,
  url: site.url,
  email: `mailto:${site.email}`,
  affiliation: [
    { "@type": "CollegeOrUniversity", name: "University of Houston" },
    { "@type": "Organization", name: "The University of Texas MD Anderson Cancer Center" },
  ],
  sameAs: socials.filter((s) => s.id !== "email").map((s) => s.href),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${serifItalic.variable} ${sans.variable}`}>
      <body>
        <Shell>{children}</Shell>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(person) }} />
      </body>
    </html>
  );
}
