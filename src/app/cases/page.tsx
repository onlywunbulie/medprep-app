import { StethoscopeIcon } from "@phosphor-icons/react/ssr";

import { CaseCard } from "@/components/cases/case-card";
import { EmptyState } from "@/components/empty-state";
import { listCases } from "@/lib/cases/queries";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Clinical cases — MedPrep" };

/**
 * The case list.
 *
 * Grouped by course, because that is how she thinks about a rotation — she is
 * on Medicine this term, and a flat list of every case in the app buries the
 * ones she is being examined on.
 */
export default async function CasesPage() {
  const user = await requireUser();
  const cases = await listCases(user.id);

  const byCourse = new Map<string, typeof cases>();
  for (const item of cases) {
    const existing = byCourse.get(item.courseName);
    if (existing) existing.push(item);
    else byCourse.set(item.courseName, [item]);
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 p-4 pb-28 sm:p-6">
      <header>
        <p className="eyebrow text-ink-subtle">Practise</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
          Clinical cases
        </h1>
        <p className="mt-2 max-w-prose text-ink-muted">
          A patient who knows their history and will not tell you any of it
          unless you ask. Take the history, then present the case — you are
          marked on what you asked, not only on what you guessed.
        </p>
      </header>

      {cases.length === 0 ? (
        <EmptyState
          icon={StethoscopeIcon}
          title="No cases yet"
          action={{ href: "/learn", label: "Back to your path" }}
        >
          Cases are written ahead of time so they open instantly. None have been
          written for your level yet.
        </EmptyState>
      ) : (
        [...byCourse.entries()].map(([courseName, items]) => (
          <section key={courseName} className="space-y-3">
            <h2 className="eyebrow text-ink-subtle">{courseName}</h2>
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={item.id}>
                  <CaseCard item={item} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </main>
  );
}
