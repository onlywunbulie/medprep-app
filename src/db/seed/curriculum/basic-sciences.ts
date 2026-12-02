import type { SeedPhase } from "../types";

/**
 * 100 level. A year in the Faculty of Science before medicine proper, ending
 * in the 1st MB. Seeded thinly on purpose — it is the phase furthest from the
 * exams she is actually sitting.
 */
export const basicSciences: SeedPhase = {
  slug: "basic-sciences",
  name: "Basic Medical Sciences",
  exam: "first_mb",
  levels: [100],
  description:
    "Premedical year in the Faculty of Science: physics, chemistry and biology as the foundation for preclinical study.",
  courses: [
    {
      slug: "biology",
      name: "General Biology",
      description:
        "Cell biology, genetics and the vertebrate body plan that anatomy and physiology build on.",
      topics: [
        {
          slug: "cell-structure",
          name: "Cell Structure and Function",
          objectives: [
            "Describe the structure and function of each major eukaryotic organelle",
            "Compare prokaryotic and eukaryotic cells and relate the differences to antimicrobial selectivity",
            "Explain the fluid mosaic model and the mechanisms of transport across the plasma membrane",
          ],
        },
        {
          slug: "genetics",
          name: "Genetics and Inheritance",
          objectives: [
            "Apply Mendelian ratios to monohybrid and dihybrid crosses",
            "Distinguish autosomal dominant, autosomal recessive, X-linked and mitochondrial inheritance patterns",
            "Explain the inheritance of sickle cell disease and its relevance to genetic counselling in Nigeria",
          ],
        },
        {
          slug: "cell-division",
          name: "Mitosis and Meiosis",
          objectives: [
            "Sequence the stages of mitosis and meiosis and state the chromosome complement at each",
            "Explain how crossing over and independent assortment generate genetic variation",
            "Relate non-disjunction to the common trisomies",
          ],
        },
      ],
    },
    {
      slug: "chemistry",
      name: "General and Organic Chemistry",
      topics: [
        {
          slug: "organic-functional-groups",
          name: "Organic Functional Groups",
          objectives: [
            "Identify and name the functional groups found in carbohydrates, lipids, proteins and nucleic acids",
            "Predict the reactivity of alcohols, aldehydes, ketones, carboxylic acids and amines",
            "Explain stereoisomerism and why biological receptors discriminate between enantiomers",
          ],
        },
        {
          slug: "acids-bases-buffers",
          name: "Acids, Bases and Buffers",
          objectives: [
            "Calculate pH, pOH and pKa for physiologically relevant solutions",
            "Apply the Henderson-Hasselbalch equation to the bicarbonate buffer system",
            "Explain how buffer systems defend blood pH against an acid load",
          ],
        },
      ],
    },
    {
      slug: "physics",
      name: "Physics for Medicine",
      topics: [
        {
          slug: "fluid-mechanics",
          name: "Fluids, Pressure and Flow",
          objectives: [
            "Apply Poiseuille's law to explain the effect of vessel radius on blood flow and resistance",
            "Explain laminar versus turbulent flow and the origin of bruits and Korotkoff sounds",
            "Relate surface tension and the Laplace relationship to alveolar stability and surfactant",
          ],
        },
        {
          slug: "radiation-physics",
          name: "Radiation and Medical Imaging",
          objectives: [
            "Distinguish ionising from non-ionising radiation and state the clinical implications of each",
            "Explain the physical basis of plain radiography, ultrasound, CT and MRI",
            "State the principles of radiation protection and justify their application in clinical practice",
          ],
        },
      ],
    },
  ],
};
