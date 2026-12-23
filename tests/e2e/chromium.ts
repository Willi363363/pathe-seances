import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type BrowserContext, chromium, type Page } from "playwright";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { type FakePathe, FILMS, startFakePathe } from "../mock/pathe-server";

/**
 * L'extension construite, dans un vrai navigateur, face au faux Pathé. Chromium par défaut ;
 * BROWSER_CHANNEL (« msedge ») ou BROWSER_BIN (chemin d'Opera, de Brave…) en choisit un autre.
 */
const EXTENSION = resolve(".output/chrome-mv3");
const { BROWSER_CHANNEL, BROWSER_BIN } = process.env;

export let pathe: FakePathe;
export let context: BrowserContext;

/** À appeler une fois par fichier. Profil neuf à chaque test : ni cache ni pause hérités. */
export function useChromium() {
  let profile: string;
  beforeAll(async () => {
    pathe = await startFakePathe();
  });
  afterAll(() => pathe.close());
  beforeEach(async () => {
    pathe.reset();
    profile = await mkdtemp(join(tmpdir(), "pathe-e2e-"));
    context = await chromium.launchPersistentContext(profile, {
      ...(BROWSER_BIN
        ? { executablePath: BROWSER_BIN }
        : { channel: BROWSER_CHANNEL ?? "chromium" }),
      viewport: { width: 1280, height: 800 },
      args: [
        `--disable-extensions-except=${EXTENSION}`,
        `--load-extension=${EXTENSION}`,
        "--no-proxy-server",
        "--ignore-certificate-errors",
        // Tout le trafic part vers le faux serveur ; le reste d'Internet n'existe pas.
        `--host-resolver-rules=MAP * 127.0.0.1:${pathe.port}`,
      ],
    });
    if (context.serviceWorkers().length === 0) await context.waitForEvent("serviceworker");
  });
  afterEach(async () => {
    await context.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  });
}

export const booking = (id: string) => `https://s.pathe.fr/fr/V3335S${id}/booking`;

export async function openScreen(film: string = FILMS.main): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${booking("1001")}#pathe-seances?film=${film}`);
  await page.getByRole("dialog", { name: "Pathé Séances" }).waitFor();
  return page;
}
export const row = (page: Page, time: string) =>
  page.locator(".showtimes button", { hasText: time });

/** Simule un clic sur l'icône de l'extension pour l'onglet donné. */
export async function clickIcon(page: Page) {
  await page.bringToFront();
  await context.serviceWorkers()[0]!.evaluate(async () => {
    const { chrome } = globalThis as unknown as { chrome: any };
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    chrome.action.onClicked.dispatch(tab);
  });
}
