/**
 * Educator and student profiles (name, gender, and an educator's title),
 * stored in Supabase user_metadata. Shared browser/server rules; keep this
 * module free of server imports.
 */

export const EDUCATOR_TITLES = ["Mr.", "Ms.", "Mrs.", "Mx.", "Dr.", "Prof."] as const;
export type EducatorTitle = (typeof EDUCATOR_TITLES)[number];
export const PERSON_GENDERS = ["Woman", "Man", "Non-binary", "Prefer not to say"] as const;
export type PersonGender = (typeof PERSON_GENDERS)[number];
export const MAX_PERSON_NAME_LENGTH = 50;

// Letters (any script), spaces, hyphens, apostrophes, and periods.
const PERSON_NAME_PATTERN = /^[\p{L}][\p{L}\p{M} '.-]*$/u;

export interface EducatorProfile {
  title: EducatorTitle;
  firstName: string;
  lastName: string;
  /** Optional; null until chosen in first-login setup or Settings. */
  gender: PersonGender | null;
}

export type EducatorProfileErrors = Partial<Record<keyof EducatorProfile, string>>;

function isEducatorTitle(value: unknown): value is EducatorTitle {
  return typeof value === "string" && (EDUCATOR_TITLES as readonly string[]).includes(value);
}

export function isPersonGender(value: unknown): value is PersonGender {
  return typeof value === "string" && (PERSON_GENDERS as readonly string[]).includes(value);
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
  const noGender = record.gender === undefined || record.gender === null || record.gender === "";
  if (!noGender && !isPersonGender(record.gender)) errors.gender = "Choose a gender from the list.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    profile: {
      title: record.title as EducatorTitle,
      firstName,
      lastName,
      gender: noGender ? null : (record.gender as PersonGender),
    },
  };
}

function metadataProfileInput(user: { user_metadata?: Record<string, unknown> } | null | undefined) {
  const metadata = user?.user_metadata ?? {};
  return {
    title: metadata.title,
    firstName: metadata.first_name,
    lastName: metadata.last_name,
    // An unrecognized stored value shouldn't lock the account out of setup.
    gender: isPersonGender(metadata.gender) ? metadata.gender : null,
  };
}

/** The saved profile, or null when the educator hasn't finished first-login setup. */
export function readEducatorProfile(
  user: { user_metadata?: Record<string, unknown> } | null | undefined,
): EducatorProfile | null {
  const result = parseEducatorProfile(metadataProfileInput(user));
  return result.ok ? result.profile : null;
}

/** Whatever valid fields are saved, to prefill the first-login form when a newer field is missing. */
export function readPartialProfile(
  user: { user_metadata?: Record<string, unknown> } | null | undefined,
): Partial<EducatorProfile> {
  const input = metadataProfileInput(user);
  const partial: Partial<EducatorProfile> = {};
  if (isEducatorTitle(input.title)) partial.title = input.title;
  if (typeof input.firstName === "string" && !nameError(input.firstName.trim(), "")) partial.firstName = input.firstName.trim();
  if (typeof input.lastName === "string" && !nameError(input.lastName.trim(), "")) partial.lastName = input.lastName.trim();
  partial.gender = input.gender;
  return partial;
}

export function profileDisplayName(profile: Pick<EducatorProfile, "title" | "firstName" | "lastName">): string {
  return `${profile.title} ${profile.firstName} ${profile.lastName}`;
}

/** Students have no title; their name is shown to their educators on rosters and grades. */
export type StudentProfile = Omit<EducatorProfile, "title">;
export type StudentProfileErrors = Partial<Record<keyof StudentProfile, string>>;

export function parseStudentProfile(
  input: unknown,
): { ok: true; profile: StudentProfile } | { ok: false; errors: StudentProfileErrors } {
  const record = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
  const result = parseEducatorProfile({ ...record, title: EDUCATOR_TITLES[0] });
  if (result.ok) {
    const { firstName, lastName, gender } = result.profile;
    return { ok: true, profile: { firstName, lastName, gender } };
  }
  const { firstName, lastName, gender } = result.errors;
  return {
    ok: false,
    errors: { ...(firstName && { firstName }), ...(lastName && { lastName }), ...(gender && { gender }) },
  };
}

/** The saved profile, or null when the student hasn't finished first-login setup. */
export function readStudentProfile(
  user: { user_metadata?: Record<string, unknown> } | null | undefined,
): StudentProfile | null {
  const result = parseStudentProfile(metadataProfileInput(user));
  return result.ok ? result.profile : null;
}

/** Educators are shown by their profile name; students by their name once set, otherwise their email. */
export function accountDisplayName(
  user: { email?: string; user_metadata?: Record<string, unknown> } | null | undefined,
): string | null {
  const partial = readPartialProfile(user);
  if (user?.user_metadata?.role === "student") {
    return partial.firstName && partial.lastName ? `${partial.firstName} ${partial.lastName}` : (user.email ?? null);
  }
  return partial.title && partial.firstName && partial.lastName
    ? profileDisplayName({ title: partial.title, firstName: partial.firstName, lastName: partial.lastName })
    : null;
}
