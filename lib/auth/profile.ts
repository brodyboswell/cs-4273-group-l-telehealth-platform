/**
 * Educator name and title, stored in Supabase user_metadata. Shared
 * browser/server rules; keep this module free of server imports.
 */

export const EDUCATOR_TITLES = ["Mr.", "Ms.", "Mrs.", "Mx.", "Dr.", "Prof."] as const;
export type EducatorTitle = (typeof EDUCATOR_TITLES)[number];
export const MAX_PERSON_NAME_LENGTH = 50;

// Letters (any script), spaces, hyphens, apostrophes, and periods.
const PERSON_NAME_PATTERN = /^[\p{L}][\p{L}\p{M} '.-]*$/u;

export interface EducatorProfile {
  title: EducatorTitle;
  firstName: string;
  lastName: string;
}

export type EducatorProfileErrors = Partial<Record<keyof EducatorProfile, string>>;

function isEducatorTitle(value: unknown): value is EducatorTitle {
  return typeof value === "string" && (EDUCATOR_TITLES as readonly string[]).includes(value);
}

function nameError(name: string, label: string): string | undefined {
  if (!name) return `Enter your ${label}.`;
  if (name.length > MAX_PERSON_NAME_LENGTH) return `Use ${MAX_PERSON_NAME_LENGTH} characters or fewer.`;
  if (!PERSON_NAME_PATTERN.test(name))
    return "Use letters, spaces, hyphens, apostrophes, or periods, starting with a letter.";
  return undefined;
}

export function parseEducatorProfile(
  input: unknown,
): { ok: true; profile: EducatorProfile } | { ok: false; errors: EducatorProfileErrors } {
  const record = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
  const clean = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
  const firstName = clean(record.firstName);
  const lastName = clean(record.lastName);
  const errors: EducatorProfileErrors = {};
  if (!isEducatorTitle(record.title)) errors.title = "Choose a title.";
  const firstError = nameError(firstName, "first name");
  if (firstError) errors.firstName = firstError;
  const lastError = nameError(lastName, "last name");
  if (lastError) errors.lastName = lastError;
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, profile: { title: record.title as EducatorTitle, firstName, lastName } };
}

/** The saved profile, or null when the educator hasn't finished first-login setup. */
export function readEducatorProfile(
  user: { user_metadata?: Record<string, unknown> } | null | undefined,
): EducatorProfile | null {
  const metadata = user?.user_metadata ?? {};
  const result = parseEducatorProfile({
    title: metadata.title,
    firstName: metadata.first_name,
    lastName: metadata.last_name,
  });
  return result.ok ? result.profile : null;
}

export function profileDisplayName(profile: EducatorProfile): string {
  return `${profile.title} ${profile.firstName} ${profile.lastName}`;
}
