import { chromium, devices, type Page, webkit } from "playwright";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FILMS } from "../mock/pathe-server";
import { startPhone } from "./phone";

/** Le moteur de Safari et celui de Chrome, aux dimensions d'un vrai téléphone. */
const PHONES = [
  { name: "iPhone (WebKit)", engine: webkit, device: devices["iPhone 14"]! },
  { name: "Android (Chromium)", engine: chromium, device: devices["Pixel 7"]! },
];

describe.each(PHONES)("$name", ({ engine, device }) => {
  let phone: Awaited<ReturnType<typeof startPhone>>;
  let page: Page;
  beforeAll(async () => {
    phone = await startPhone(engine, device);
  });
  afterAll(() => phone.close());
  beforeEach(async () => {
    page = await phone.open();
  });
  afterEach(() => page.context().close());

  const row = (time: string) => page.locator(".showtimes button", { hasText: time });

  it("montre la liste, ouvre le plan en plein écran, et « Retour » revient à la liste", async () => {
    await row("17:30").getByText("141 places").waitFor();
    expect(await page.locator(".plan").count()).toBe(0);
    await row("20:00").tap();
    await page.getByText(/sont libres/).waitFor();
    await page.getByRole("button", { name: "Réserver cette séance" }).waitFor();
    await page.goBack();
    await page.locator(".plan").waitFor({ state: "detached" });
    expect(page.url()).toContain("/fr/V3335S1001/booking");
    await row("22:15").tap();
    await page.getByRole("button", { name: "← Séances" }).tap();
    await page.locator(".plan").waitFor({ state: "detached" });
  });

  it("tient dans la largeur, avec des boutons assez grands pour le doigt", async () => {
    await row("22:15").getByText("8 places").waitFor();
    const measure = () =>
      page.evaluate(() => {
        const root = document.querySelector("pathe-seances")!.shadowRoot!;
        const app = root.querySelector(".app")!;
        return {
          overflow: [...app.querySelectorAll("header, .list, .plan")].some(
            (part) => part.scrollWidth > innerWidth,
          ),
          small: [...app.querySelectorAll("button, input")]
            .filter((control) => control.getBoundingClientRect().height < 44)
            .map((control) => control.textContent),
          fontSize: getComputedStyle(root.querySelector("input")!).fontSize,
        };
      });
    // En dessous de 16 px, l'iPhone agrandit la page quand on touche le champ.
    expect(await measure()).toEqual({ overflow: false, small: [], fontSize: "16px" });
    await row("20:00").tap();
    await page.locator(".seatmap").waitFor();
    expect(await measure()).toMatchObject({ overflow: false, small: [] });
  });

  it("choisit un film et cherche sur tous les jours, au doigt", async () => {
    await row("17:30").waitFor();
    await page.getByRole("combobox", { name: "Film" }).tap();
    await page.getByRole("option", { name: /Été/ }).tap();
    await row("19:00").waitFor();
    await page.getByRole("combobox", { name: "Film" }).tap();
    await page.getByRole("option", { name: /Violent/ }).tap();
    await page.getByRole("button", { name: "Tous les jours" }).tap();
    await row("20:30").waitFor();
  });

  it("s'ouvre depuis une page film de www.pathe.fr", async () => {
    await page.goto(`https://www.pathe.fr/films/${FILMS.other}`);
    await page.getByRole("button", { name: "Voir les places" }).tap();
    await page.waitForURL(/s\.pathe\.fr/);
    await row("19:00").getByText("84 places").waitFor();
  });
});
