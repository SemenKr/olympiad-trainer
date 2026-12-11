import { LITERATURE_ORIGINAL_V2_BANK } from "./literature-v2-bank";

export const LITERATURE_SKILLS = {
  "lit.reading": "Понимание текста",
  "lit.characters": "Герои",
  "lit.plot": "Сюжет",
  "lit.genres": "Жанры",
  "lit.devices": "Художественные приёмы",
  "lit.interpretation": "Интерпретация",
} as const;

export const LITERATURE_BASE_BANK = [
  { id: "lit5-01", skill: "lit.plot", band: 0, workId: "lion-and-dog" },
  { id: "lit5-02", skill: "lit.characters", band: 1, workId: "lion-and-dog" },
  {
    id: "lit5-03",
    skill: "lit.interpretation",
    band: 1,
    workId: "lion-and-dog",
  },
  { id: "lit5-04", skill: "lit.reading", band: 0, workId: "the-jump" },
  { id: "lit5-05", skill: "lit.characters", band: 1, workId: "the-jump" },
  { id: "lit5-06", skill: "lit.plot", band: 2, workId: "the-jump" },
  { id: "lit5-07", skill: "lit.reading", band: 0, workId: "four-wishes" },
  { id: "lit5-08", skill: "lit.plot", band: 1, workId: "four-wishes" },
  { id: "lit5-09", skill: "lit.characters", band: 1, workId: "four-wishes" },
  { id: "lit5-10", skill: "lit.devices", band: 0, workId: "winter-evening" },
  { id: "lit5-11", skill: "lit.devices", band: 1, workId: "winter-evening" },
  {
    id: "lit5-12",
    skill: "lit.interpretation",
    band: 2,
    workId: "winter-evening",
  },
  { id: "lit5-13", skill: "lit.reading", band: 0, workId: "wondrous-picture" },
  { id: "lit5-14", skill: "lit.devices", band: 1, workId: "wondrous-picture" },
  { id: "lit5-15", skill: "lit.genres", band: 1, workId: "wondrous-picture" },
  { id: "lit5-16", skill: "lit.characters", band: 0, workId: "crow-and-fox" },
  { id: "lit5-17", skill: "lit.genres", band: 1, workId: "crow-and-fox" },
  {
    id: "lit5-18",
    skill: "lit.interpretation",
    band: 2,
    workId: "crow-and-fox",
  },
  {
    id: "lit5-19",
    skill: "lit.reading",
    band: 0,
    workId: "swan-pike-crayfish",
  },
  { id: "lit5-20", skill: "lit.genres", band: 1, workId: "swan-pike-crayfish" },
  {
    id: "lit5-21",
    skill: "lit.interpretation",
    band: 2,
    workId: "swan-pike-crayfish",
  },
  {
    id: "lit5-22",
    skill: "lit.characters",
    band: 1,
    workId: "travelling-frog",
  },
  { id: "lit5-23", skill: "lit.plot", band: 0, workId: "travelling-frog" },
  { id: "lit5-24", skill: "lit.genres", band: 1, workId: "travelling-frog" },
  {
    id: "lit5-25",
    skill: "lit.interpretation",
    band: 1,
    workId: "fisherman-and-fish",
  },
  { id: "lit5-26", skill: "lit.plot", band: 1, workId: "fisherman-and-fish" },
  { id: "lit5-27", skill: "lit.genres", band: 0, workId: "fisherman-and-fish" },
  {
    id: "lit5-28",
    skill: "lit.reading",
    band: 0,
    workId: "winter-enchantress",
  },
  {
    id: "lit5-29",
    skill: "lit.devices",
    band: 1,
    workId: "winter-enchantress",
  },
  {
    id: "lit5-30",
    skill: "lit.devices",
    band: 2,
    workId: "winter-enchantress",
  },
] as const;
export const LEGACY_LITERATURE_PROBLEM_ID = "lit5-18";

export const LITERATURE_V2_BANK = [
  ...LITERATURE_ORIGINAL_V2_BANK,
  {
    id: "lit5-101",
    skill: "lit.interpretation",
    band: 2,
    workId: "crow-and-fox",
  },
] as const;

export const LITERATURE_BANK = [
  ...LITERATURE_BASE_BANK,
  ...LITERATURE_V2_BANK,
] as const;
