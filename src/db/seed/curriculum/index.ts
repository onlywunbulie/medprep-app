import type { SeedPhase } from "../types";
import { basicSciences } from "./basic-sciences";
import { preclinical } from "./preclinical";
import { paraclinical } from "./paraclinical";
import { clinical } from "./clinical";

/**
 * The full MBBS curriculum tree in exam order. Array order becomes
 * `phases.orderIndex`, so keep it chronological.
 */
export const curriculum: SeedPhase[] = [
  basicSciences,
  preclinical,
  paraclinical,
  clinical,
];

export { basicSciences, preclinical, paraclinical, clinical };
