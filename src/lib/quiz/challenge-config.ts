/**
 * Jump-paper thresholds, in a module with no database import.
 *
 * These live apart from `challenge.ts` because the runner is a client
 * component and needs the pass mark to render. Importing it from the query
 * module dragged `@/db` — and therefore the Postgres driver — into the browser
 * bundle, which fails the build with a wall of `Can't resolve 'dns'`,
 * `'fs'`, `'net'`, `'tls'`.
 *
 * The rule, which has now bitten in both directions: anything both a server
 * and a client module needs must sit in a file that imports neither the
 * database nor `"use client"`.
 */

/** Questions in a jump paper, against ten for a topic quiz. */
export const CHALLENGE_LENGTH = 20;

/** Mark needed to clear it, against the topic gate's 70%. */
export const CHALLENGE_PASS = 0.8;

/**
 * Below this many available questions, the paper is not offered.
 *
 * Banks are written when a topic is first opened, so a course she has never
 * touched has almost none — and generating a hundred questions for a course
 * she is about to skip would be perverse. The paper appears once enough of the
 * course exists, which is also the point at which the offer means anything.
 */
export const CHALLENGE_MINIMUM = 12;
