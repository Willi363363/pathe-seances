import { describe, expect, it } from "vitest";
import { agoLabel, dayLabel, hourMinute, parisDateTime, parisDay } from "@/lib/clock";
import { parseOpenRequest, withOpenRequest } from "@/lib/opening";
import { cityFromSlug, filmSlugFromPath, parseBookingUrl, titleFromSlug } from "@/lib/pathe/ids";
import { matchesFilters, toBadges } from "@/lib/pathe/tags";

describe("heures de Paris", () => {
  it("convertit un instant, en hiver comme en été", () => {
    expect(parisDateTime(Date.parse("2026-12-03T21:15:00Z"))).toBe("2026-12-03 22:15:00");
    expect(parisDateTime(Date.parse("2026-07-03T21:15:00Z"))).toBe("2026-07-03 23:15:00");
  });
  it("change de jour à minuit à Paris", () => {
    expect(parisDay(Date.parse("2026-12-03T23:30:00Z"))).toBe("2026-12-04");
    expect(parisDateTime(Date.parse("2026-12-03T23:00:00Z"))).toBe("2026-12-04 00:00:00");
  });
  it("nomme les jours", () => {
    expect(dayLabel("2026-12-31", "2026-12-31")).toBe("Aujourd'hui");
    expect(dayLabel("2027-01-01", "2026-12-31")).toBe("Demain");
    expect(dayLabel("2026-12-04", "2026-12-02")).toBe("Ven. 4 déc.");
  });
  it("formate les heures et les durées", () => {
    expect(hourMinute("2026-12-03 22:15:00")).toBe("22:15");
    expect(agoLabel(0, 4_000)).toBe("à l'instant");
    expect(agoLabel(0, 34_000)).toBe("il y a 30 s");
    expect(agoLabel(0, 125_000)).toBe("il y a 2 min");
    expect(agoLabel(5_000, 0)).toBe("à l'instant");
  });
});

describe("identifiants", () => {
  it("lit les identifiants d'un lien de réservation", () => {
    const ref = { cinemaId: "3335", sessionId: "231809" };
    expect(parseBookingUrl("https://s.pathe.fr/fr/V3335S231809/booking")).toEqual(ref);
    expect(parseBookingUrl("https://s.pathe.fr/fr/V3335S231809/booking?x=1#y")).toEqual(ref);
  });
  it.each([
    null,
    "",
    "pas une adresse",
    "javascript:alert(1)",
    "http://s.pathe.fr/fr/V3335S231809/booking",
    "https://s.pathe.fr.exemple.fr/fr/V3335S231809/booking",
    "https://s.pathe.fr/fr/panier",
  ])("refuse %s", (url) => {
    expect(parseBookingUrl(url)).toBeNull();
  });
  it("reconnaît les pages film", () => {
    expect(filmSlugFromPath("/films/violent-night-2-48744")).toBe("violent-night-2-48744");
    expect(filmSlugFromPath("/films/violent-night-2-48744/")).toBe("violent-night-2-48744");
    expect(filmSlugFromPath("/films")).toBeNull();
    expect(filmSlugFromPath("/cinemas/cinema-pathe-odysseum")).toBeNull();
  });
  it("écrit le nom des villes", () => {
    expect(cityFromSlug("aix-en-provence")).toBe("Aix-en-Provence");
    expect(cityFromSlug("montpellier")).toBe("Montpellier");
    expect(cityFromSlug("le-havre")).toBe("Le Havre");
  });

  it("tire un titre lisible du slug", () => {
    expect(titleFromSlug("violent-night-2-48744")).toBe("Violent night 2");
    expect(titleFromSlug("48744")).toBe("48744");
  });
  it("transmet la demande d'ouverture par le fragment de l'adresse", () => {
    const url = withOpenRequest("https://s.pathe.fr/fr/V1S2/booking#vieux", { filmSlug: "a-1" });
    expect(url).toBe("https://s.pathe.fr/fr/V1S2/booking#pathe-seances?film=a-1");
    expect(parseOpenRequest(new URL(url).hash)).toEqual({ filmSlug: "a-1" });
    expect(parseOpenRequest("#pathe-seances?")).toEqual({ filmSlug: null });
    expect(parseOpenRequest("#autre")).toBeNull();
  });
});

describe("badges et filtres", () => {
  it("garde les tags utiles, sans doublon", () => {
    expect(toBadges("vost", ["DEFAULT", "imax", "GPXP"], "IMAX")).toEqual(["VOST", "IMAX"]);
    expect(toBadges("vostf", [], "3")).toEqual(["VOSTF"]);
  });
  it("combine VF et VOST en « ou », version et format en « et »", () => {
    expect(matchesFilters(["VF"], [])).toBe(true);
    expect(matchesFilters(["VF"], ["VF", "VOST"])).toBe(true);
    expect(matchesFilters(["VF", "IMAX"], ["VOST", "IMAX"])).toBe(false);
    expect(matchesFilters(["VOST", "IMAX"], ["VOST", "IMAX"])).toBe(true);
  });
});
