import { describe, expect, it } from "vitest";
import { FILMS } from "../mock/pathe-server";
import { clickIcon, context, pathe, useChromium } from "./chromium";

useChromium();

describe("ouverture", () => {
  it("par le bouton d'une page film de www.pathe.fr", async () => {
    const www = await context.newPage();
    await www.goto(`https://www.pathe.fr/films/${FILMS.other}`);
    const [page] = await Promise.all([
      context.waitForEvent("page"),
      www.getByRole("button", { name: "Voir les places" }).click(),
    ]);
    await page.getByRole("heading", { name: "19:00 · Salle 3 · VF" }).waitFor();
    // Le titre exact vient de la liste des titres.
    await expect
      .poll(() => page.getByRole("combobox", { name: "Film" }).inputValue())
      .toBe("L'Été dernier");
  });

  it("suit les changements de page sans rechargement", async () => {
    const www = await context.newPage();
    await www.goto("https://www.pathe.fr/cinemas");
    const button = www.getByRole("button", { name: "Voir les places" });
    expect(await button.count()).toBe(0);
    await www.evaluate((slug) => history.pushState(null, "", `/films/${slug}`), FILMS.main);
    await button.waitFor();
    await www.evaluate(() => history.pushState(null, "", "/cinemas"));
    await button.waitFor({ state: "detached" });
  });

  it("par l'icône, depuis n'importe quel onglet, puis bascule sur place", async () => {
    const blank = await context.newPage();
    const [page] = await Promise.all([context.waitForEvent("page"), clickIcon(blank)]);
    await page.getByRole("dialog", { name: "Pathé Séances" }).waitFor();
    await clickIcon(page);
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await clickIcon(page);
    await page.getByRole("dialog").waitFor();
  });

  it("explique pourquoi l'écran ne peut pas s'ouvrir", async () => {
    pathe.fail = { pattern: /\/shows$/, status: 500 };
    const blank = await context.newPage();
    const [page] = await Promise.all([context.waitForEvent("page"), clickIcon(blank)]);
    await page.getByText("Le programme Pathé est indisponible pour le moment.").waitFor();
  });
});
