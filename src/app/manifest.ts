import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MedPrep — Nigerian MBBS exam preparation",
    short_name: "MedPrep",
    description:
      "MCQ, theory and viva practice mapped to the Nigerian medical curriculum.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    // These two decide what the installed app looks like before a single
    // pixel of the app has rendered — the launch splash and the OS chrome
    // around it. They were left on the original teal-and-grey palette, so an
    // app that is medical red on white opened by flashing neither.
    //
    // They are literals rather than the tokens in globals.css because a
    // manifest is JSON served to the operating system: it cannot read a CSS
    // custom property. Change `--canvas` or `--primary` and this needs
    // changing with it.
    background_color: "#ffffff",
    theme_color: "#c8102e",
    categories: ["education", "medical"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
