import { notFound } from "next/navigation";

import { CelebrationPreview } from "./preview";

/** Development only: every celebration with sample data, no database. */
export default function CelebrationsPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <CelebrationPreview />;
}
