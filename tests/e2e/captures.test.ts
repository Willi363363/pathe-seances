import { chromium, devices } from "playwright";
import { describe, it } from "vitest";
import { openScreen, row, useChromium } from "./chromium";
import { startPhone } from "./phone";

/** Refait les images de docs/captures, avec les données inventées du faux Pathé. */
describe.skipIf(!process.env.CAPTURES)("captures", () => {
  useChromium();

  it("ordinateur", async () => {
    const page = await openScreen();
    await row(page, "22:15").getByText("8 places").waitFor();
    await row(page, "20:00").click();
    await page.getByText("78 places libres").waitFor();
    await page.screenshot({ path: "docs/captures/ecran.png" });
    await page.getByRole("button", { name: "Tous les jours" }).click();
    await page.locator(".progress progress").waitFor({ state: "detached" });
    await page.screenshot({ path: "docs/captures/tous-les-jours.png" });
  });

  it("téléphone", async () => {
    const phone = await startPhone(chromium, devices["Pixel 7"]!);
    const page = await phone.open();
    await page.locator(".showtimes button", { hasText: "22:15" }).getByText("8 places").waitFor();
    await page.screenshot({ path: "docs/captures/telephone-liste.png" });
    await page.locator(".showtimes button", { hasText: "20:00" }).tap();
    await page.getByText("78 places libres").waitFor();
    await page.screenshot({ path: "docs/captures/telephone-plan.png" });
    await phone.close();
  });
});
