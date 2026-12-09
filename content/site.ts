/**
 * Facts about the site and its owner that more than one page needs.
 * Edit here; every page picks the change up.
 */

export const site = {
  name: "Enes Dasdemir",
  credential: "PhD",
  url: "https://streisenberg.github.io",
  role: "Computational biologist",
  roles: ["Computational biologist", "Spatial multi-omics researcher", "Data scientist"],
  tagline: "Exploring the spatial universe of cells, from Istanbul to Houston.",
  description:
    "Computational biologist specializing in spatial multi-omics and bone marrow microenvironment research. Mapping the cellular landscape of human bone marrow.",
  fields: ["Spatial multi-omics", "Computational biology", "Data science"],
  email: "edasdemir@mdanderson.org",
  affiliation: "MD Anderson Cancer Center",
  city: "Houston, Texas",
  country: "USA",
} as const;

export const navLinks = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/projects", label: "Projects" },
  { href: "/contact", label: "Contact" },
] as const;

export type SocialId = "github" | "linkedin" | "x" | "scholar" | "researchgate" | "email";

export interface Social {
  id: SocialId;
  label: string;
  href: string;
  handle: string;
}

export const socials: Social[] = [
  { id: "github", label: "GitHub", href: "https://github.com/Streisenberg", handle: "Streisenberg" },
  { id: "linkedin", label: "LinkedIn", href: "https://www.linkedin.com/in/dasdemirenes/", handle: "dasdemirenes" },
  { id: "x", label: "X", href: "https://x.com/Streisenbergg", handle: "@Streisenbergg" },
  {
    id: "scholar",
    label: "Google Scholar",
    href: "https://scholar.google.com/citations?user=WhlWVjQAAAAJ&hl=en",
    handle: "Publications and citations",
  },
  {
    id: "researchgate",
    label: "ResearchGate",
    href: "https://www.researchgate.net/profile/Enes-Dasdemir-3",
    handle: "Enes-Dasdemir-3",
  },
  { id: "email", label: "Email", href: `mailto:${site.email}`, handle: site.email },
];

export const social = (id: SocialId) => socials.find((s) => s.id === id)!;

/** The two ends of the journey, shown as live clocks. */
export const cities = [
  { id: "istanbul", name: "Istanbul", timeZone: "Europe/Istanbul", lat: "41.0082° N", lng: "28.9784° E" },
  { id: "houston", name: "Houston", timeZone: "America/Chicago", lat: "29.7604° N", lng: "95.3698° W" },
] as const;
