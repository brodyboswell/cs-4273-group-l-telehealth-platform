"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClientCustomizationStep, draftFromClient } from "@/components/session/StartSessionForm";
import { pickClientAvatar, type ClientProfileDraft } from "@/lib/chat/clientProfile";
import { saveClientAction } from "@/lib/educator/actions";
import type { SavedClient } from "@/lib/educator/validation";

export function EditClientForm({ client }: { client: SavedClient }) {
  const router = useRouter();
  const [draft, setDraft] = useState<ClientProfileDraft>(() => draftFromClient(client));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <ClientCustomizationStep
      draft={draft}
      onChange={setDraft}
      eyebrow="My Clients"
      heading={`Edit ${client.name}`}
      description="Changes apply to this saved client, including any assignments that use it."
      pending={pending}
      error={error}
      actions={[{ id: "save", label: "Save changes", primary: true, pendingLabel: "Saving…" }]}
      footer={
        <Link
          href="/clients"
          className="block text-center text-sm font-medium text-charcoal/70 underline decoration-charcoal/30 underline-offset-4 hover:text-charcoal"
        >
          Cancel
        </Link>
      }
      onSubmit={async (profile) => {
        setPending(true);
        setError(null);
        try {
          const avatar = profile.avatar ?? pickClientAvatar(profile.gender, client.avatar);
          const result = await saveClientAction({ ...profile, avatar }, client.id);
          if (!result.ok) throw new Error(result.message);
          router.push(`/clients?saved=${encodeURIComponent(result.id)}`);
          router.refresh();
        } catch (caught) {
          setError(caught instanceof Error && caught.message ? caught.message : "Could not save this client. Please try again.");
          setPending(false);
        }
      }}
    />
  );
}
