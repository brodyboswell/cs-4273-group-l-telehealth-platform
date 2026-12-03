import { parseVirtualClient, type VirtualClient } from "@/lib/chat/clientProfile";

/**
 * Remembers which client an educator is testing so ending the test session can
 * offer to save it. Kept in this tab's sessionStorage, like hosted transcripts.
 */
export interface TestClientRecord {
  client: VirtualClient;
  /** Set when testing a client that is already in My Clients. */
  savedClientId: string | null;
}

function storageKey(sessionId: string) {
  return `telehealth.testClient.${sessionId}`;
}

export function rememberTestClient(sessionId: string, record: TestClientRecord) {
  try {
    window.sessionStorage.setItem(storageKey(sessionId), JSON.stringify(record));
  } catch {
    // Without storage the test still runs; only the save prompt afterwards is lost.
  }
}

export function readTestClient(sessionId: string): TestClientRecord | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(sessionId));
    const data: unknown = raw ? JSON.parse(raw) : null;
    if (typeof data !== "object" || data === null) return null;
    const { client, savedClientId } = data as Record<string, unknown>;
    const parsed = parseVirtualClient(client);
    if (!parsed) return null;
    return { client: parsed, savedClientId: typeof savedClientId === "string" ? savedClientId : null };
  } catch {
    return null;
  }
}

export function clearTestClient(sessionId: string) {
  try {
    window.sessionStorage.removeItem(storageKey(sessionId));
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
