import { describe, expect, it } from "vitest";
import { booking, openScreen, pathe, row, useChromium } from "./chromium";

useChromium();
const seatCalls = () => pathe.calls.filter((c) => /\/(map|seating)$/.test(c.path));

describe("écran", () => {
  it("affiche les séances, les jauges et le plan de la première séance non complète", async () => {
    const page = await openScreen();
    await row(page, "14:00").getByText("COMPLET").waitFor();
    await row(page, "17:30").getByText("141 places").waitFor();
    await row(page, "20:00").getByText("78 places").waitFor();
    await row(page, "22:15").getByText("8 places").waitFor();
    expect(await row(page, "17:30").getAttribute("aria-current")).toBe("true");
    await page.getByText("141 places libres / 143 (dont 4 PMR)").waitFor();
    expect(await page.locator(".seatmap .seat").count()).toBe(143);
    expect(await page.locator(".seatmap .seat.taken").count()).toBe(2);
    expect(await page.getByRole("img", { name: "A1, occupé" }).count()).toBe(1);
  });

  it("change de séance en un clic, puis au clavier", async () => {
    const page = await openScreen();
    await row(page, "20:00").click();
    await page.getByRole("heading", { name: "20:00 · IMAX · VOST" }).waitFor();
    await page.getByText("78 places libres / 228").waitFor();
    await page.keyboard.press("ArrowDown");
    await page.getByText("8 places libres / 128").waitFor();
  });

  it("respecte le budget d'appels et reste en lecture seule", async () => {
    const page = await openScreen();
    await row(page, "22:15").getByText("8 places").waitFor();
    await page.getByText("141 places libres").waitFor();

    const api = pathe.calls.filter((c) => /^\/(api|oauth)\//.test(c.path));
    const count = (pattern: RegExp) => api.filter((c) => pattern.test(c.path)).length;
    expect(count(/\/token$/)).toBe(1);
    expect(count(/\/seating$/)).toBe(4);
    expect(count(/\/api\/cinemas$/)).toBe(0); // seulement si on ouvre le sélecteur
    expect(api.filter((c) => c.method !== "GET").map((c) => c.path)).toEqual([
      "/oauth/api/jwt/token",
    ]);
    // Écart mesuré à l'arrivée : on tolère la gigue du réseau local.
    const gaps = api.slice(1).map((c, i) => c.at - api[i]!.at);
    expect(Math.min(...gaps)).toBeGreaterThan(400);
  });

  it("change de cinéma et signale un film absent", async () => {
    const page = await openScreen();
    await row(page, "17:30").waitFor();
    await page.getByRole("combobox", { name: "Cinéma" }).fill("anger");
    await page.getByRole("option", { name: "Pathé Angers" }).click();
    await page.getByText("« Violent night 2 » ne passe pas à Pathé Angers").waitFor();
    await page.getByRole("combobox", { name: "Film" }).fill("ete");
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "19:00 · Salle 3 · VF" }).waitFor();
  });

  it("réserve sur la page officielle de la séance choisie", async () => {
    const page = await openScreen();
    await row(page, "20:00").click();
    await page.getByRole("button", { name: "Réserver cette séance" }).click();
    await page.waitForURL(booking("1003"));
    await page.getByRole("button", { name: "Page officielle" }).click();
    expect(await page.getByRole("dialog").count()).toBe(0);
  });

  it("se ferme avec Échap et rend la page utilisable", async () => {
    const page = await openScreen();
    expect(page.url()).toBe(booking("1001")); // le fragment a été retiré
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Page officielle" }).click();
  });
});

describe("Pathé limite les requêtes", () => {
  it("s'arrête au premier 403 et l'explique, même après un rechargement", async () => {
    pathe.fail = { pattern: /\/(map|seating)$/, status: 403 };
    const page = await openScreen();
    await page.getByText(/Pathé limite les requêtes\. Réessaie après \d\d:\d\d/).waitFor();
    await page.waitForTimeout(1500);
    expect(seatCalls()).toHaveLength(1);
    expect(await page.getByRole("button", { name: "Réessayer" }).isDisabled()).toBe(true);
    expect(await page.getByText("Places inconnues").count()).toBe(4);

    const before = pathe.calls.length;
    await page.close();
    const again = await openScreen();
    await again.getByText(/Pathé limite les requêtes/).waitFor();
    expect(pathe.calls.slice(before).map((c) => c.path)).toEqual(["/fr/V3335S1001/booking"]);
  });
});
