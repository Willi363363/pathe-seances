/** Réponses Pathé : voir README.md dans ce dossier pour leur provenance. */

export const cinemas = [
  {
    slug: "cinema-pathe-odysseum",
    citySlug: "montpellier",
    name: "Pathé Odysseum",
    tags: ["imax", "4dx"],
  },
  { slug: "cinema-pathe-angers", citySlug: "angers", name: "Pathé Angers", tags: ["imax", "4dx"] },
];

export const cinemaShows = {
  days: { "2026-12-03": {}, "2026-12-04": {} },
  shows: {
    "violent-night-2-48744": {
      days: {
        "2026-12-04": { tags: [], versions: ["vf"], bookable: true },
        "2026-12-03": { tags: [], versions: ["vf"], bookable: true },
        "2026-12-05": { tags: [], versions: ["vf"], bookable: false },
      },
      bookable: true,
      isNew: false,
      isComingSoon: false,
      next24ShowtimesCount: 6,
    },
    "film-a-venir-50000": { days: {}, bookable: false, next24ShowtimesCount: 0 },
  },
};

export const showtime = {
  time: "2026-12-03 22:15:00",
  endTime: "2026-12-04 00:25:00",
  version: "vf",
  tags: ["DEFAULT", "GRETA", "pmr", "confort_peugeot"],
  status: "available",
  reservabilityStart: "2026-11-25T00:00:00+01:00",
  reservabilityEnd: "2026-12-03T22:35:00+01:00",
  refCmd: "https://s.pathe.fr/fr/V3335S231809/booking",
  auditoriumName: "16",
  auditoriumCapacity: "143",
  isMovie: true,
  specialShowtimeDetails: null,
};

const seat = (rowIndex: number, seatIndex: number, extra: object = {}) => ({
  rowIndex,
  seatIndex,
  rowName: "ABCDEFGHIJKLM"[rowIndex],
  seatName: String(seatIndex + 1),
  seatType: "STD",
  section: 1,
  status: 0,
  seatSide: null,
  companion: false,
  tooltip: "Fauteuil Confort",
  ...extra,
});

/** Petite salle : 2 rangées, 7 vrais sièges et une case « NON ». */
export const seatMap = {
  maps: [
    {
      roomName: "Salle 16",
      sessionId: "231809",
      rowCount: 2,
      colCount: 17,
      seatsTotalCount: 7,
      seatsAvailable: 7,
      seats: [
        [seat(0, 0), seat(0, 14, { status: 1 }), seat(0, 15)],
        [
          seat(1, 0, { seatType: "DIS" }),
          seat(1, 1, { companion: true }),
          seat(1, 2, { seatType: "NON", status: 1 }),
          seat(1, 3),
          seat(1, 4, { seatType: "DBX" }),
        ],
      ],
    },
  ],
};

export const seating = [
  {
    sessionId: 231809,
    seatsAvailableCount: 143,
    seatsOccupied: 2,
    seats: [
      { rowIndex: 0, seatIndex: 14 },
      { rowIndex: 0, seatIndex: 15 },
    ],
    duoToSoloActivated: false,
  },
];
