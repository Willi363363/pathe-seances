import { readFile } from "node:fs/promises";
import type { BrowserType, devices } from "playwright";
import { type FakePathe, FILMS, startFakePathe, startProxy } from "../mock/pathe-server";

/**
 * Le script utilisateur sur un téléphone simulé : taille d'écran et toucher de l'appareil.
 * Le gestionnaire de scripts est remplacé par un simple stockage commun aux deux domaines.
 */
export async function startPhone(engine: BrowserType, device: (typeof devices)[string]) {
  const pathe: FakePathe = await startFakePathe();
  const proxy = await startProxy(pathe.port);
  const browser = await engine.launch({ proxy: { server: `http://127.0.0.1:${proxy.port}` } });
  const script = await readFile(".output/userscript/pathe-seances.user.js", "utf8");

  const open = async () => {
    const context = await browser.newContext({ ...device, ignoreHTTPSErrors: true });
    const saved = new Map<string, unknown>();
    await context.exposeFunction("gm", (action: string, key: string, value?: unknown) => {
      if (action === "set") saved.set(key, value);
      if (action === "delete") saved.delete(key);
      return action === "list" ? [...saved.keys()] : (saved.get(key) ?? null);
    });
    await context.addInitScript(`{
      const GM = {
        getValue: (key) => gm("get", key),
        setValue: (key, value) => gm("set", key, value),
        deleteValue: (key) => gm("delete", key),
        listValues: () => gm("list", ""),
      };
      ${script}
    }`);
    const page = await context.newPage();
    await page.goto(`https://s.pathe.fr/fr/V3335S1001/booking#pathe-seances?film=${FILMS.main}`);
    return page;
  };
  const close = async () => {
    await browser.close();
    proxy.close();
    await pathe.close();
  };
  return { open, close };
}
