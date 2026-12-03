// Fixed account identity; never authorize from user-editable metadata or email alone.
const ADMIN_USER_ID = "72b2f935-30da-48ab-a419-d1b8e114adc7";
const ADMIN_EMAIL = "devacc@example.com";

export function isAdministrator(user: { id: string; email?: string }): boolean {
  return user.id === ADMIN_USER_ID && user.email?.toLowerCase() === ADMIN_EMAIL;
}
