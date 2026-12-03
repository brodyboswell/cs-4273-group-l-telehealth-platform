/** Token hashes are opaque credentials: bound their shape without logging them. */
export function isInvitationToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,1024}$/.test(value);
}
