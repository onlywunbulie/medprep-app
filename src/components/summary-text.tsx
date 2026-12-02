import { Fragment } from "react";

/**
 * Renders a lecture summary with its examinable parts picked out.
 *
 * The model marks what matters with `**…**` — doses, cut-offs, definitions,
 * classifications, anything the lecturer flagged. Those become highlighted
 * rather than merely bold, because the point is scanning: she should be able
 * to find the number she half-remembers without rereading the paragraph.
 *
 * A deliberately tiny parser rather than a markdown library. The only syntax
 * that exists here is the one the brief asks for, and a full renderer would
 * bring headings, lists and links that the summary never contains.
 *
 * Summaries written before highlighting existed simply have no markers and
 * render as plain prose, which is the correct fallback.
 */
export function SummaryText({ text }: { text: string }) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <div className="space-y-3 leading-relaxed">
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{highlight(paragraph)}</p>
      ))}
    </div>
  );
}

function highlight(paragraph: string) {
  // Split on the marker, keeping it: odd indices are the marked spans.
  const parts = paragraph.split(/\*\*(.+?)\*\*/g);

  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <mark
        key={index}
        className="rounded bg-amber-soft px-1 font-semibold text-amber decoration-clone"
      >
        {part}
      </mark>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}
