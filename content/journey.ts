import type { FormationId } from "@/lib/stage/formations";

/**
 * The chapters of the home-page story, in order.
 * `formation` is the shape the cells take for that chapter (lib/stage/formations.ts).
 */
export interface Chapter {
  id: string;
  /** Short name on the story rail. */
  beat: string;
  formation: FormationId;
  /** Chapter colour (a fluorescence channel). */
  accent: string;
  role: string;
  institution: string;
  lab?: string;
  place: string;
  /** Years, or the programme name when no years apply. */
  when: string;
  body: string;
  /** What the cells are drawing. */
  drawn: string;
  focus: string[];
  /** Life outside the lab. */
  outside?: string[];
  /** The journey to the next chapter. With a `vehicle`, the cells become it and cross the screen. */
  passage?: { line: string; vehicle?: FormationId; heading?: "west" | "east" };
}

export const chapters: Chapter[] = [
  {
    id: "istanbul",
    beat: "Istanbul",
    formation: "maidens-tower",
    accent: "#8f85ff",
    role: "Undergraduate studies",
    institution: "Istanbul University",
    place: "Istanbul, Türkiye",
    when: "2016 – 2021",
    body: "Five years in the Biology program on the shores of the Bosphorus. This was a wet lab education built on the core molecular biology techniques and bench work, long before any computation entered the picture.",
    drawn: "Maiden’s Tower, on its islet in the Bosphorus",
    focus: ["Molecular biology", "Wet lab techniques", "Bench research"],
    outside: ["Faculty basketball team"],
    passage: { line: "An exchange year abroad, sailing west across the Aegean." },
  },
  {
    id: "thessaloniki",
    beat: "Thessaloniki",
    formation: "white-tower",
    accent: "#4fd5ea",
    role: "Erasmus exchange",
    institution: "Aristotle University of Thessaloniki",
    place: "Thessaloniki, Greece",
    when: "Erasmus programme",
    body: "A semester under the White Tower, trading the Bosphorus for the Thermaic Gulf, and learning how much of science is built between cultures.",
    drawn: "The White Tower of Thessaloniki",
    focus: ["European research exchange", "Cross-cultural collaboration"],
    outside: ["Erasmus basketball", "Music ensemble", "Theater team"],
    passage: { line: "Home again, where two continents meet.", vehicle: "tunel-tram", heading: "east" },
  },
  {
    id: "koc",
    beat: "Koç University",
    formation: "bosphorus",
    accent: "#46e0a4",
    role: "Undergraduate research fellow",
    institution: "Koç University",
    place: "Istanbul, Türkiye",
    when: "2021",
    body: "Back in Istanbul, finishing my degree and joining a summer research fellowship on biomolecular systems through the lens of quantum biology, under Dr. Özgür Müstecaplıoğlu. We studied how quantum information phenomena play out inside living systems, and it grew my footing in both physics and computation. The coding that followed, I taught myself.",
    drawn: "The Bosphorus, from satellite and elevation data. Koç University is pinned in green, Istanbul University in violet",
    focus: ["Quantum biology", "Quantum information", "Scientific computing"],
    passage: { line: "A flight west, bound for Texas.", vehicle: "airliner", heading: "west" },
  },
  {
    id: "houston",
    beat: "Houston",
    formation: "houston-skyline",
    accent: "#ff9d57",
    role: "Ph.D. in Biochemistry",
    institution: "University of Houston",
    lab: "Gunaratne Lab",
    place: "Houston, Texas",
    when: "2022 – 2026",
    body: "Doctoral research in genomics and computational biology in the Gunaratne Lab, building the sequencing, single cell, and spatial pipelines that turn raw reads into biology. Alongside the PhD, I worked as a bioinformatician for the university’s Seq N Edit Core.",
    drawn: "Downtown Houston, from its mapped buildings and their heights",
    focus: ["Bioinformatics", "Single cell and spatial genomics", "NGS pipelines", "Core facility"],
    passage: { line: "Deeper into the Texas Medical Center." },
  },
  {
    id: "md-anderson",
    beat: "MD Anderson",
    formation: "md-anderson",
    accent: "#ff6470",
    role: "Graduate researcher",
    institution: "MD Anderson Cancer Center",
    lab: "Abbas Lab",
    place: "Houston, Texas",
    when: "2023 – 2026",
    body: "Mapping the leukemia microenvironment with spatial multi-omics in the Abbas Lab, bridging computation and the clinic to understand how acute myeloid leukemia survives and resists therapy.",
    drawn: "The Texas Medical Center, with MD Anderson’s buildings in red",
    focus: ["AML and leukemia", "Spatial multi-omics", "Tumor microenvironment"],
  },
];

/** Colours of the scenes that are not chapters. */
export const sceneAccent = {
  hero: "#8f85ff",
  research: "#f2c866",
  contact: "#6fa8ff",
} as const;
