/**
 * Marks a session that was opened from a password-reset email so
 * /reset-password can't be used to skip the current-password check in
 * Settings. The cookie is httpOnly and holds the user ID it was issued for.
 */
export const RECOVERY_COOKIE = "practice_password_recovery";
export const RECOVERY_COOKIE_MAX_AGE_SECONDS = 15 * 60;
