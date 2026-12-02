import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import {
  extractDocxText,
  extractPptxText,
  OoxmlExtractionError,
} from "./ooxml";

/**
 * Builds genuine OOXML archives rather than mocking the unzip step, so these
 * tests exercise the real path a file from her lecturer would take.
 */

function pptx(slides: string[][]): Buffer {
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8("<Types/>"),
  };

  slides.forEach((runs, index) => {
    const body = runs
      .map((run) => `<a:p><a:r><a:t>${run}</a:t></a:r></a:p>`)
      .join("");
    files[`ppt/slides/slide${index + 1}.xml`] = strToU8(
      `<?xml version="1.0"?><p:sld><p:cSld><p:spTree>${body}</p:spTree></p:cSld></p:sld>`,
    );
  });

  return Buffer.from(zipSync(files));
}

function docx(paragraphs: string[]): Buffer {
  const body = paragraphs
    .map((text) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`)
    .join("");

  return Buffer.from(
    zipSync({
      "[Content_Types].xml": strToU8("<Types/>"),
      "word/document.xml": strToU8(
        `<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>`,
      ),
    }),
  );
}

describe("extractPptxText", () => {
  it("extracts text from every slide, in order", () => {
    const text = extractPptxText(
      pptx([
        ["Malaria", "Plasmodium falciparum"],
        ["Severe malaria", "Hypoglycaemia below 2.2 mmol/L"],
      ]),
    );

    expect(text).toContain("Malaria");
    expect(text).toContain("Plasmodium falciparum");
    expect(text).toContain("Hypoglycaemia below 2.2 mmol/L");
    expect(text.indexOf("Malaria")).toBeLessThan(text.indexOf("Severe malaria"));
  });

  it("labels slides so the model can cite which one taught what", () => {
    const text = extractPptxText(pptx([["First"], ["Second"]]));
    expect(text).toContain("--- Slide 1 ---");
    expect(text).toContain("--- Slide 2 ---");
  });

  it("orders slide 10 after slide 2, not before it", () => {
    const slides = Array.from({ length: 11 }, (_, i) => [`Slide body ${i + 1}`]);
    const text = extractPptxText(pptx(slides));

    expect(text.indexOf("Slide body 2")).toBeLessThan(
      text.indexOf("Slide body 10"),
    );
  });

  it("separates runs so bullet points do not run together", () => {
    const text = extractPptxText(pptx([["Fever", "Rigors"]]));
    expect(text).not.toContain("FeverRigors");
  });

  it("decodes XML entities", () => {
    const text = extractPptxText(pptx([["Hb &lt; 7.0 g/dL &amp; falling"]]));
    expect(text).toContain("Hb < 7.0 g/dL & falling");
  });

  it("rejects an archive with no slides", () => {
    const empty = Buffer.from(
      zipSync({ "[Content_Types].xml": strToU8("<Types/>") }),
    );
    expect(() => extractPptxText(empty)).toThrow(OoxmlExtractionError);
  });

  it("rejects a legacy binary .ppt with an actionable message", () => {
    // Pre-2007 files are OLE compound documents, not ZIPs.
    const legacy = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0x00, 0x00]);
    expect(() => extractPptxText(legacy)).toThrow(/save it as/i);
  });
});

describe("extractDocxText", () => {
  it("extracts paragraphs in order", () => {
    const text = extractDocxText(
      docx(["Definition of shock", "Classification of shock"]),
    );
    expect(text).toContain("Definition of shock");
    expect(text.indexOf("Definition")).toBeLessThan(
      text.indexOf("Classification"),
    );
  });

  it("keeps paragraphs apart", () => {
    const text = extractDocxText(docx(["First point", "Second point"]));
    expect(text).not.toContain("First pointSecond point");
  });

  it("rejects an archive with no document body", () => {
    const empty = Buffer.from(
      zipSync({ "[Content_Types].xml": strToU8("<Types/>") }),
    );
    expect(() => extractDocxText(empty)).toThrow(OoxmlExtractionError);
  });
});
