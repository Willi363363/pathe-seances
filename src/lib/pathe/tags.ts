const VERSIONS: Record<string, string> = { vf: "VF", vost: "VOST", vostfr: "VOST", vfst: "VFST" };

/** Tags utiles au choix d'une séance. Les autres (DEFAULT, GRETA, GPXP…) sont ignorés. */
const TAGS: [RegExp, string][] = [
  [/^imax/, "IMAX"],
  [/^4dx/, "4DX"],
  [/^dolby/, "Dolby"],
  [/^screenx/, "ScreenX"],
  [/^3d$/, "3D"],
  [/^confort/, "Confort"],
  [/^pmr$/, "PMR"],
];

/** Badges qui servent aussi de filtres rapides (docs/UI.md) : la version, puis le format. */
const FILTER_GROUPS = [
  ["VF", "VOST"],
  ["IMAX", "4DX"],
];
export const FILTERABLE = FILTER_GROUPS.flat();

/** Dans un groupe, un filtre suffit (VF ou VOST) ; entre groupes, il faut les deux (VOST et IMAX). */
export function matchesFilters(badges: readonly string[], filters: readonly string[]): boolean {
  return FILTER_GROUPS.every((group) => {
    const active = group.filter((badge) => filters.includes(badge));
    return active.length === 0 || active.some((badge) => badges.includes(badge));
  });
}

/** Version, tags et nom de salle → badges sans doublon, version en premier. */
export function toBadges(
  version: string | null | undefined,
  tags: readonly string[],
  room: string,
): string[] {
  const badges = new Set<string>();
  if (version) badges.add(VERSIONS[version.toLowerCase()] ?? version.toUpperCase());
  const candidates = [...tags, room].map((tag) => tag.toLowerCase());
  for (const [pattern, label] of TAGS) {
    if (candidates.some((tag) => pattern.test(tag))) badges.add(label);
  }
  return [...badges];
}
