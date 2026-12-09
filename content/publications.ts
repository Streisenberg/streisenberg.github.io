/**
 * Publications and talks. The home page and the Projects page both read this
 * file, so a paper is added, or a status changed, in one place.
 */

export interface Publication {
  id: string;
  title: string;
  journal: string;
  publisher?: string;
  /** Leave out until the paper is out. */
  year?: number;
  /** Shown instead of a year while the paper is still in progress. */
  status?: "Under revision" | "In revision" | "In submission";
  summary: string;
  tags: string[];
  href?: string;
  /** Code that goes with the paper. */
  code?: string;
  logo?: { src: string; width: number; height: number };
  featured?: boolean;
}

export const publications: Publication[] = [
  {
    id: "iscience-spatial-aml",
    title:
      "Integrative spatial multi-omics reveal niche-specific inflammatory signaling and differentiation hierarchies in AML",
    journal: "iScience",
    publisher: "Cell Press",
    year: 2026,
    summary:
      "My flagship study, resolving how the acute myeloid leukemia niche shapes inflammatory signaling and differentiation hierarchies through integrative spatial multi-omics.",
    tags: ["Spatial multi-omics", "AML", "Cell Press"],
    href: "https://www.cell.com/iscience/fulltext/S2589-0042(25)02550-7",
    code: "https://github.com/abbaslab/2025_Spatial_Profiling_in_Medullary_Extramedullary_Leukemia",
    logo: { src: "/media/logos/iscience.png", width: 144, height: 144 },
    featured: true,
  },
  {
    id: "natcomm-ifng",
    title:
      "Comprehensive characterization of IFNγ signaling in acute myeloid leukemia reveals prognostic and therapeutic strategies",
    journal: "Nature Communications",
    year: 2024,
    summary:
      "Dissecting interferon-γ signaling across AML to surface prognostic markers and actionable therapeutic strategies.",
    tags: ["IFNγ signaling", "AML", "Immuno-oncology"],
    href: "https://www.nature.com/articles/s41467-024-45916-6",
    code: "https://github.com/abbaslab",
    logo: { src: "/media/logos/nature-communications.png", width: 377, height: 144 },
  },
  {
    id: "npj-spatial-proteomics",
    title: "Multimodal spatial proteomic profiling in acute myeloid leukemia",
    journal: "npj Precision Oncology",
    year: 2025,
    summary:
      "High-plex spatial proteomics resolving the cellular architecture of the AML bone-marrow microenvironment.",
    tags: ["Spatial proteomics", "AML", "Bone marrow"],
    href: "https://www.nature.com/articles/s41698-025-00897-7",
    code: "https://github.com/abbaslab",
    logo: { src: "/media/logos/npj-precision-oncology.png", width: 576, height: 144 },
  },
  {
    id: "ll-del7",
    title: "Mutation dynamics from diagnosis to relapse in acute myeloid leukemia with chromosomal 7 deletions",
    journal: "Leukemia & Lymphoma",
    year: 2025,
    summary: "Tracking clonal mutation dynamics from diagnosis to relapse in del(7) acute myeloid leukemia.",
    tags: ["Clonal evolution", "AML", "del(7)"],
    href: "https://www.tandfonline.com/doi/abs/10.1080/10428194.2025.2477723",
    code: "https://github.com/abbaslab",
    logo: { src: "/media/logos/taylor-and-francis.png", width: 144, height: 144 },
  },
  {
    id: "calm-atlas",
    title: "A single-cell comprehensive atlas of leukemia and its microenvironment",
    journal: "Cell Reports",
    publisher: "Cell Press",
    year: 2026,
    summary:
      "CALM, a comprehensive atlas of leukemia and its microenvironment: single-cell and bulk profiling of AML linked to clinical and treatment-response data, with a public interactive portal.",
    tags: ["Atlas", "Leukemia", "Single-cell"],
    href: "https://doi.org/10.1016/j.celrep.2026.118174",
  },
  {
    id: "biorxiv-pyrimidine",
    title: "Macrophage-secreted pyrimidine metabolites confer chemotherapy resistance in acute myeloid leukemia",
    journal: "bioRxiv",
    year: 2025,
    status: "Under revision",
    summary: "How macrophage-derived pyrimidine metabolites drive chemotherapy resistance in AML.",
    tags: ["Chemoresistance", "Metabolism", "Microenvironment"],
    href: "https://www.biorxiv.org/content/10.1101/2025.11.01.686055v1.abstract",
    code: "https://github.com/abbaslab",
    logo: { src: "/media/logos/biorxiv.png", width: 415, height: 144 },
  },
  {
    id: "dyrk1a-cd47",
    title: "DYRK1A controls CD47 endocytic degradation and cancer immune surveillance",
    journal: "Nature Immunology",
    status: "In revision",
    summary:
      "Identifying DYRK1A as a regulator of CD47 turnover and the “don’t-eat-me” axis in cancer immune surveillance.",
    tags: ["CD47", "Immune surveillance", "DYRK1A"],
  },
];

export const publishedCount = publications.filter((p) => !p.status).length;
export const inProgressCount = publications.filter((p) => p.status).length;

export interface Talk {
  id: string;
  title: string;
  event: string;
  short: string;
  year: number;
  kind: string;
  summary: string;
  href?: string;
  linkLabel: string;
  logo?: { src: string; width: number; height: number };
}

export const talks: Talk[] = [
  {
    id: "eha-2025",
    title:
      "Integrative Spatial Multi-Omics Reveal Niche-Specific Inflammatory Signaling and Differentiation Hierarchies in Acute Myeloid Leukemia",
    event: "European Hematology Association",
    short: "EHA",
    year: 2025,
    kind: "Oral presentation",
    summary:
      "Presented novel findings on spatial organization of the bone marrow niche in acute myeloid leukemia using integrated multi-omics approaches.",
    href: "https://www.cell.com/iscience/fulltext/S2589-0042(25)02550-7",
    linkLabel: "Read the paper",
    logo: { src: "/media/logos/eha.png", width: 256, height: 144 },
  },
  {
    id: "ash-2024",
    title:
      "Multimodal Spatial Transcriptomic Profiling Elucidates Niche-Specific Dynamics in Medullary and Extramedullary Acute Myeloid Leukemia",
    event: "American Society of Hematology",
    short: "ASH",
    year: 2024,
    kind: "Oral presentation",
    summary:
      "Presented novel findings on spatial organization of the bone marrow niche in acute myeloid leukemia using integrated multi-omics approaches.",
    href: "https://ashpublications.org/blood/article/144/Supplement%201/1059/530503",
    linkLabel: "View the abstract",
    logo: { src: "/media/logos/ash.png", width: 143, height: 144 },
  },
];
