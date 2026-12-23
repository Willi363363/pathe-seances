import preact from "@preact/preset-vite";
import { defineConfig } from "wxt";

// Configuration de l'extension. Voir docs/ARCHITECTURE.md.
export default defineConfig({
  srcDir: "src",
  // Manifest V3 partout, Firefox compris (WXT y utiliserait MV2 par défaut).
  manifestVersion: 3,
  // Imports explicites : on voit d'où vient chaque fonction.
  imports: false,
  vite: () => ({ plugins: [preact()] }),
  manifest: ({ browser }) => ({
    name: "Pathé Séances",
    description:
      "Trouver des places côte à côte sans ouvrir chaque séance. Projet personnel, non affilié à Pathé.",
    // Le service worker ne parle qu'à www.pathe.fr (programme). Le plan de salle est
    // demandé par le content script, depuis la page s.pathe.fr elle-même.
    host_permissions: ["https://www.pathe.fr/*"],
    permissions: ["storage"],
    action: { default_title: "Pathé Séances : ouvrir" },
    commands: {
      _execute_action: { suggested_key: { default: "Alt+Shift+P" } },
    },
    ...(browser === "firefox" && {
      browser_specific_settings: {
        gecko: {
          id: "pathe-seances@perso.local",
          strict_min_version: "140.0",
          data_collection_permissions: { required: ["none"] },
        },
        gecko_android: { strict_min_version: "142.0" },
      },
    }),
  }),
});
