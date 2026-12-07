// How the lab works, in the order of the cubes in the 3D scene (left to right).
// Every example must be backed by a project or a paper already on the site.
export const pipelineStages = [
  {
    id: "data",
    name: "Data",
    text: "We collect real data and bring different sources together.",
    examples: [
      { label: "IT Job Market: vacancies from four sources", href: "/#project-it-jobs-market" },
    ],
  },
  {
    id: "model",
    name: "Model",
    text: "We build models that learn from that data.",
    examples: [
      { label: "Astana Real Estate: price estimates with CatBoost", href: "/#project-astana-real-estate" },
    ],
  },
  {
    id: "validation",
    name: "Validation",
    text: "We test honestly whether a result can be trusted.",
    examples: [
      { label: "Paper: feature leakage in clinical ML", href: "/#publication-side-2026-clinical-ml-leakage" },
    ],
  },
  {
    id: "decision",
    name: "Decision",
    text: "We turn the result into something people can act on.",
    examples: [
      { label: "Kindergartens: where new ones are needed", href: "/#project-kindergarten-accessibility-almaty" },
    ],
  },
] as const;
