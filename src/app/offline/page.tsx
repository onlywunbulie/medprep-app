import { WifiSlashIcon } from "@phosphor-icons/react/ssr";

export const metadata = { title: "Offline — MedPrep" };

export default function OfflinePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <WifiSlashIcon className="size-12 text-ink-subtle" aria-hidden />
      <h1 className="text-2xl font-semibold">You&apos;re offline</h1>
      <p className="max-w-sm text-ink-muted">
        Reviews you already loaded will still work. Anything that needs the
        server — new questions, grading, and the viva — will come back as soon
        as you have data again.
      </p>
    </main>
  );
}
