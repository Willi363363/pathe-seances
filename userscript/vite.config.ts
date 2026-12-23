import { readFileSync } from "node:fs";
import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

// @grant : c'est l'API commune à Userscripts (iOS), Violentmonkey et Tampermonkey.
const header = `// ==UserScript==
// @name         Pathé Séances
// @namespace    pathe-seances
// @version      ${version}
// @description  Trouver des places côte à côte sans ouvrir chaque séance
// @match        https://www.pathe.fr/*
// @match        https://s.pathe.fr/*
// @run-at       document-start
// @noframes
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.deleteValue
// @grant        GM.listValues
// ==/UserScript==
`;

export default defineConfig({
  plugins: [
    preact(),
    {
      name: "entete-userscript",
      // Après la minification, qui retirerait ce commentaire.
      generateBundle(_options, bundle) {
        for (const file of Object.values(bundle)) {
          if (file.type === "chunk") file.code = header + file.code;
        }
      },
    },
  ],
  define: { "process.env.NODE_ENV": '"production"' },
  build: {
    outDir: ".output/userscript",
    emptyOutDir: true,
    target: "safari16",
    lib: {
      entry: "userscript/main.ts",
      formats: ["iife"],
      name: "PatheSeances",
      fileName: () => "pathe-seances.user.js",
    },
  },
});
