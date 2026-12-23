import { describe, expect, it } from "vitest";
import { bestBlock, blockLabel, freeRuns } from "@/lib/pathe/adjacent";
import { room } from "../fixtures/room";

/** Dernière ligne du dessin = premier rang, contre l'écran. */
const labels = (drawing: string[], count: number) => {
  const block = bestBlock(room(drawing), count);
  return block && `${blockLabel(block)} ${block.spot}`;
};

describe("places côte à côte", () => {
  it("coupe les suites aux places prises, aux allées et aux emplacements réservés", () => {
    const runs = freeRuns(room(["..x...", ".. ...", ".wc..*"]));
    expect(runs.map((run) => run.length)).toEqual([2, 3, 2, 3, 1, 3]);
  });

  it("ne relie jamais deux rangées", () => {
    expect(labels(["xx.", ".xx"], 2)).toBeNull();
  });

  it("préfère le centre, aux deux tiers de la salle", () => {
    const empty = Array.from({ length: 10 }, () => ".........");
    expect(labels(empty, 1)).toBe("D5 good");
    expect(labels(empty, 3)).toBe("D4 à D6 good");
  });

  it("dit où sont les places quand il ne reste que les moins bonnes", () => {
    const full = Array.from({ length: 10 }, () => "xxxxxxxxx");
    const only = (row: number, line: string) => full.map((l, i) => (i === row ? line : l));
    expect(labels(only(9, "xxx..xxxx"), 2)).toBe("J4 et J5 front");
    expect(labels(only(6, "xxx..xxxx"), 2)).toBe("G4 et G5 near");
    expect(labels(only(3, "..xxxxxxx"), 2)).toBe("D1 et D2 side");
    expect(labels(only(0, "xxx..xxxx"), 2)).toBe("A4 et A5 back");
  });

  it("préfère toujours une bonne place à une place du fond un peu mieux centrée", () => {
    const full = Array.from({ length: 10 }, () => "xxxxxxxxx");
    full[0] = "xxx...xxx";
    full[3] = "x..xxxxxx";
    expect(labels(full, 2)).toBe("A4 et A5 back");
    full[3] = "xx..xxxxx";
    expect(labels(full, 2)).toBe("D3 et D4 good");
  });

  it("ne propose jamais une place PMR ou accompagnateur", () => {
    expect(labels(["wwcc"], 1)).toBeNull();
  });

  it("ne trouve rien dans une salle sans siège", () => {
    expect(bestBlock(room([]), 2)).toBeNull();
  });

  describe("canapés", () => {
    it("ne propose jamais deux moitiés de canapés différents", () => {
      expect(labels(["[][][]"], 2)).toBe("A3 et A4 back");
      expect(labels(["{][}"], 2)).toBeNull();
      expect(labels([".[}"], 2)).toBeNull();
    });

    it("prend des canapés entiers, complétés par des fauteuils", () => {
      expect(labels(["[][]"], 3)).toBeNull();
      expect(labels(["[-]"], 3)).toBe("A1 à A3 back");
      expect(labels(["[]."], 3)).toBe("A1 à A3 back");
      expect(labels(["[][]"], 4)).toBe("A1 à A4 back");
    });

    it("à deux, ne partage un canapé de trois que s'il ne reste rien de mieux", () => {
      expect(labels(["[-]{}"], 2)).toMatch(/^A2 et A3/);
      expect(labels(["{}[-]{}[]"], 2)).toMatch(/^A8 et A9/);
    });

    it("n'envoie pas une personne seule dans un canapé", () => {
      expect(labels(["[]{]"], 1)).toBeNull();
      expect(labels(["[]xx."], 1)).toMatch(/^A5/);
    });
  });
});
