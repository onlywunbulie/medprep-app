import { redirect } from "next/navigation";

/**
 * The front door goes straight to the path. There is no sign-in, and the
 * welcome screens come back later with artwork from an illustration pack.
 */
export default function HomePage() {
  redirect("/learn");
}
