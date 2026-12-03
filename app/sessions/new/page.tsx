import type { Metadata } from "next";
import { StartSessionForm } from "@/components/session/StartSessionForm";
import { isValidSessionId } from "@/lib/chat/validation";
import { getClient } from "@/lib/educator/queries";

export const metadata: Metadata = { title: "Create a practice session · Practice Room" };

export default async function NewSessionPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string; tested?: string }>;
}) {
  const { client, tested } = await searchParams;
  const saved = client ? await getClient(client) : null;
  return (
    <StartSessionForm
      key={client ?? "new"}
      savedClient={saved?.ok ? saved.data : null}
      testedSessionId={isValidSessionId(tested) ? tested : null}
    />
  );
}
