/**
 * Single source of truth for personal data and links.
 * Anything marked TODO is a pending placeholder.
 */
export interface Profile {
  readonly name: string;
  readonly logo: string;
  readonly email: string;
  readonly location: string;
  readonly available: boolean;
  readonly github: string | null;
  readonly linkedin: string | null;
  /** Path relative to the site root. `null` hides the button. */
  readonly cv: { readonly en: string | null; readonly es: string | null };
}

export const PROFILE: Profile = {
  name: 'Benjamín Cestac',
  logo: 'bc', // TODO: provisional typographic logo (accent dot added by the navbar)
  email: 'bcestac12@gmail.com',
  location: 'Córdoba, Argentina',
  available: true,
  github: 'https://github.com/Bcestac',
  linkedin: 'https://www.linkedin.com/in/benjamin-cestac-a60324364/',
  cv: {
    en: 'cv/CV_Benjamin_Cestac_EN.pdf',
    es: 'cv/CV_Benjamin_Cestac_ES.pdf',
  },
};
