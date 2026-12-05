/** Rules and the starting draft of the deck builder demo (the cards themselves come from the public API). */
export const DECK_SIZE = 60;
export const MAX_COPIES = 4;
export const MAX_ACE_SPEC = 1;

/** Draft by card name: four cards short of a legal deck, so a few clicks finish it. */
export const DRAFT_DECK: Readonly<Record<string, number>> = {
  Chespin: 4, Quilladin: 3, Fennekin: 2,
  'Professor Sycamore': 4, 'Great Ball': 4, Evosoda: 3,
  'Grass Energy': 30, 'Fire Energy': 6,
};
