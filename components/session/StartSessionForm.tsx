"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { saveBrowserSession } from "@/lib/chat/browserSession";
import { Icon } from "@/components/ui/Icon";
import {
  CLIENT_AGES,
  CLIENT_GENDERS,
  EMPTY_CLIENT_PROFILE_DRAFT,
  MAX_CLIENT_NAME_LENGTH,
  CLIENT_AVATAR_LABELS,
  CLIENT_AVATARS,
  isClientAvatarFor,
  isClientGender,
  parseClientProfile,
  pickClientAvatar,
  type ClientGender,
  type ClientProfile,
  type ClientProfileDraft,
  type ClientProfileErrors,
  type VirtualClient,
} from "@/lib/chat/clientProfile";
import {
  isRecord,
  isTranscript,
  isValidSessionId,
  MAX_SESSION_NAME_LENGTH,
} from "@/lib/chat/validation";
import { saveClientAction } from "@/lib/educator/actions";
import {
  clearTestClient,
  readTestClient,
  rememberTestClient,
} from "@/lib/educator/testClient";
import type { SavedClient } from "@/lib/educator/validation";

const INPUT_CLASS =
  "mt-1.5 min-h-11 w-full rounded-panel border border-charcoal/20 bg-white px-3 py-2 text-base outline-none sm:text-sm placeholder:text-charcoal/45 focus:border-sage focus:ring-2 focus:ring-sage/30 disabled:opacity-60 aria-[invalid=true]:border-terracotta";
const PRIMARY_BUTTON_CLASS =
  "flex min-h-11 w-full items-center justify-center gap-2 rounded-panel bg-charcoal px-4 py-3 text-sm font-semibold text-cream transition hover:bg-charcoal/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal disabled:cursor-wait disabled:opacity-70";
const SECONDARY_BUTTON_CLASS =
  "flex min-h-11 w-full items-center justify-center gap-2 rounded-panel border border-charcoal/20 bg-white px-4 py-3 text-sm font-semibold text-charcoal transition hover:bg-sage/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal disabled:opacity-60";

export function draftFromClient(client: VirtualClient): ClientProfileDraft {
  return {
    name: client.name,
    gender: client.gender,
    age: String(client.age),
    scenario: client.scenario,
    avatar: client.avatar,
  };
}

type Stage =
  | { kind: "edit" }
  | { kind: "test"; client: ClientProfile; savedClientId: string | null }
  | { kind: "tested"; client: VirtualClient; sessionId: string };

export function StartSessionForm({
  savedClient = null,
  testedSessionId = null,
}: {
  /** Opens straight to the test step for a client from My Clients. */
  savedClient?: SavedClient | null;
  /** The test session that just ended, so its client can be saved. */
  testedSessionId?: string | null;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<ClientProfileDraft>(() =>
    savedClient ? draftFromClient(savedClient) : EMPTY_CLIENT_PROFILE_DRAFT,
  );
  const [stage, setStage] = useState<Stage>(() =>
    savedClient
      ? {
          kind: "test",
          client: {
            name: savedClient.name,
            gender: savedClient.gender,
            age: savedClient.age,
            scenario: savedClient.scenario,
            avatar: savedClient.avatar,
          },
          savedClientId: savedClient.id,
        }
      : { kind: "edit" },
  );
  // Kept separately from a manual choice so returning to Random doesn't reuse the manual pick.
  const [randomAvatar, setRandomAvatar] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!testedSessionId) return;
    const record = readTestClient(testedSessionId);
    if (!record || record.savedClientId) return;
    setDraft(draftFromClient(record.client));
    setRandomAvatar(record.client.avatar);
    setStage({ kind: "tested", client: record.client, sessionId: testedSessionId });
  }, [testedSessionId]);

  function resolveAvatar(profile: ClientProfile): string {
    if (profile.avatar) return profile.avatar;
    const avatar = pickClientAvatar(profile.gender, randomAvatar);
    setRandomAvatar(avatar);
    return avatar;
  }

  async function save(client: VirtualClient, testSessionId?: string) {
    setSaving(true);
    setSaveError(null);
    try {
      const result = await saveClientAction(client);
      if (!result.ok) throw new Error(result.message);
      if (testSessionId) clearTestClient(testSessionId);
      router.push(`/clients?saved=${encodeURIComponent(result.id)}`);
      router.refresh();
    } catch (error) {
      setSaveError(
        error instanceof Error && error.message
          ? error.message
          : "Could not save this client. Please try again.",
      );
      setSaving(false);
    }
  }

  function leaveTested(next: Stage) {
    if (stage.kind === "tested") clearTestClient(stage.sessionId);
    router.replace("/sessions/new");
    setSaveError(null);
    setStage(next);
  }

  const testAvatar =
    stage.kind === "test" ? (stage.client.avatar ?? randomAvatar) : null;

  return (
    <main className="mx-auto grid w-full max-w-6xl items-stretch gap-6 px-4 py-6 sm:px-6 lg:grid-cols-2 lg:gap-8 lg:py-8">
      <section className="flex min-w-0 flex-col lg:rounded-panel lg:border lg:border-charcoal/15 lg:bg-white lg:p-6">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-charcoal/60">
          Educator workspace
        </p>
        <h1 className="max-w-md text-3xl font-semibold tracking-tight sm:text-4xl lg:text-3xl">
          Create a practice session
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-charcoal/70">
          Build a virtual client and scenario, test it by playing the clinician
          yourself, then save it to My Clients to assign to students.
        </p>
        <div className="relative mt-5 hidden min-h-64 flex-1 overflow-hidden rounded-panel border border-charcoal/10 bg-[#eae5da] lg:block">
          <Image
            src="/room-background.png"
            alt="The illustrated practice room with a sofa, bookshelf, and sunlit window"
            fill
            sizes="(min-width: 1152px) 500px, (min-width: 1024px) 45vw, 1px"
            className="object-cover"
            priority
          />
        </div>
        <Link
          href="/clients"
          className="mt-5 inline-flex items-center gap-2 text-sm font-medium underline decoration-charcoal/30 underline-offset-4 hover:decoration-charcoal"
        >
          Go to My Clients <span aria-hidden="true">→</span>
        </Link>
      </section>

      {stage.kind === "tested" ? (
        <TestedStep
          client={stage.client}
          pending={saving}
          error={saveError}
          onSave={() => save(stage.client, stage.sessionId)}
          onEdit={() => leaveTested({ kind: "edit" })}
          onTestAgain={() =>
            leaveTested({ kind: "test", client: stage.client, savedClientId: null })
          }
          onDiscard={() => {
            setDraft(EMPTY_CLIENT_PROFILE_DRAFT);
            setRandomAvatar(null);
            leaveTested({ kind: "edit" });
          }}
        />
      ) : stage.kind === "test" && testAvatar ? (
        <SessionDetailsStep
          client={stage.client}
          avatar={testAvatar}
          savedClientId={stage.savedClientId}
          onBack={() =>
            stage.savedClientId ? router.push("/clients") : setStage({ kind: "edit" })
          }
        />
      ) : (
        <ClientCustomizationStep
          draft={draft}
          onChange={setDraft}
          eyebrow="Step 1 of 2"
          heading="Create your virtual client"
          description="Describe the client and the scenario your students will practice."
          pending={saving}
          error={saveError}
          actions={[
            { id: "test", label: "Test client", primary: true },
            { id: "save", label: "Save to My Clients", pendingLabel: "Saving…" },
          ]}
          onSubmit={(profile, intent) => {
            const avatar = resolveAvatar(profile);
            if (intent === "save") save({ ...profile, avatar });
            else setStage({ kind: "test", client: { ...profile, avatar }, savedClientId: null });
          }}
        />
      )}
    </main>
  );
}

function StepLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">
      {children}
    </p>
  );
}

export interface ClientFormAction {
  id: string;
  label: string;
  primary?: boolean;
  pendingLabel?: string;
}

export function ClientCustomizationStep({
  draft,
  onChange,
  onSubmit,
  actions,
  eyebrow,
  heading,
  description,
  pending = false,
  error = null,
  footer,
}: {
  draft: ClientProfileDraft;
  onChange: (draft: ClientProfileDraft) => void;
  onSubmit: (client: ClientProfile, intent: string) => void;
  /** The first action is used when the form is submitted with Enter. */
  actions: ClientFormAction[];
  eyebrow?: string;
  heading: string;
  description: string;
  pending?: boolean;
  error?: string | null;
  footer?: ReactNode;
}) {
  const [errors, setErrors] = useState<ClientProfileErrors>({});
  const [intent, setIntent] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function update(field: keyof ClientProfileDraft, value: string) {
    const nextDraft = { ...draft, [field]: value };
    if (
      field === "gender" &&
      nextDraft.avatar &&
      !(isClientGender(value) && isClientAvatarFor(value, nextDraft.avatar))
    )
      nextDraft.avatar = "";
    onChange(nextDraft);
    if (errors[field]) setErrors({ ...errors, [field]: undefined });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const chosen =
      submitter instanceof HTMLButtonElement && submitter.value
        ? submitter.value
        : actions[0].id;
    const result = parseClientProfile(draft);
    if (result.ok) {
      setIntent(chosen);
      onSubmit(result.profile, chosen);
      return;
    }
    setErrors(result.errors);
    const firstInvalid = (
      ["name", "gender", "age", "avatar", "scenario"] as const
    ).find((field) => result.errors[field]);
    formRef.current
      ?.querySelector<HTMLElement>(
        `[name="${firstInvalid}"]:checked, [name="${firstInvalid}"]`,
      )
      ?.focus();
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={submit}
      aria-busy={pending}
      className="min-w-0 overflow-hidden rounded-panel border border-charcoal/15 bg-white shadow-sm"
    >
      <div className="border-b border-charcoal/10 bg-sage/15 px-5 py-4 sm:px-6">
        {eyebrow && <StepLabel>{eyebrow}</StepLabel>}
        <h2 className="mt-1 text-xl font-semibold sm:text-2xl">{heading}</h2>
        <p className="mt-1 text-sm text-charcoal/70">{description}</p>
      </div>
      <div className="space-y-4 p-5 sm:p-6">
        <Field
          id="client-name"
          label="Name"
          error={errors.name}
          help={`Up to ${MAX_CLIENT_NAME_LENGTH} characters, letters only.`}
        >
          <input
            id="client-name"
            name="name"
            value={draft.name}
            onChange={(event) => update("name", event.target.value)}
            maxLength={MAX_CLIENT_NAME_LENGTH}
            autoComplete="off"
            placeholder="e.g., Jacob"
            aria-invalid={Boolean(errors.name)}
            aria-describedby="client-name-help"
            className={INPUT_CLASS}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field
            id="client-gender"
            label="Gender"
            error={errors.gender}
            help="How your client identifies."
          >
            <select
              id="client-gender"
              name="gender"
              value={draft.gender}
              onChange={(event) => update("gender", event.target.value)}
              aria-invalid={Boolean(errors.gender)}
              aria-describedby="client-gender-help"
              className={`${INPUT_CLASS} ${draft.gender ? "" : "text-charcoal/45"}`}
            >
              <option value="" disabled>
                Select a gender
              </option>
              {CLIENT_GENDERS.map((gender) => (
                <option key={gender} value={gender} className="text-charcoal">
                  {gender}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id="client-age"
            label="Age"
            error={errors.age}
            help={`Ages ${CLIENT_AGES[0]}–${CLIENT_AGES[CLIENT_AGES.length - 1]}.`}
          >
            <select
              id="client-age"
              name="age"
              value={draft.age}
              onChange={(event) => update("age", event.target.value)}
              aria-invalid={Boolean(errors.age)}
              aria-describedby="client-age-help"
              className={`${INPUT_CLASS} ${draft.age ? "" : "text-charcoal/45"}`}
            >
              <option value="" disabled>
                Select an age
              </option>
              {CLIENT_AGES.map((age) => (
                <option key={age} value={age} className="text-charcoal">
                  {age}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <AvatarPicker
          gender={isClientGender(draft.gender) ? draft.gender : null}
          value={draft.avatar}
          error={errors.avatar}
          onChange={(avatar) => update("avatar", avatar)}
        />

        <Field
          id="client-scenario"
          label="Scenario"
          error={errors.scenario}
        >
          <textarea
            id="client-scenario"
            name="scenario"
            value={draft.scenario}
            onChange={(event) => update("scenario", event.target.value)}
            rows={3}
            placeholder="e.g., Just started middle school and is having trouble making friends. Feels like teachers treat them unfairly."
            aria-invalid={Boolean(errors.scenario)}
            aria-describedby="client-scenario-help"
            className={`${INPUT_CLASS} resize-y leading-relaxed`}
          />
        </Field>

        {error && (
          <p
            role="alert"
            className="rounded-panel border border-terracotta/40 bg-terracotta/10 p-3 text-sm"
          >
            {error}
          </p>
        )}

        {/* Primary action comes first in the DOM so Enter triggers it. */}
        <div className="flex flex-col gap-3 sm:flex-row-reverse">
          {actions.map((action) => (
            <button
              key={action.id}
              type="submit"
              value={action.id}
              disabled={pending}
              className={action.primary ? PRIMARY_BUTTON_CLASS : SECONDARY_BUTTON_CLASS}
            >
              {pending && intent === action.id && action.pendingLabel
                ? action.pendingLabel
                : action.label}
              {action.primary && <span aria-hidden="true">→</span>}
            </button>
          ))}
        </div>
        {footer}
      </div>
    </form>
  );
}

function TestedStep({
  client,
  pending,
  error,
  onSave,
  onEdit,
  onTestAgain,
  onDiscard,
}: {
  client: VirtualClient;
  pending: boolean;
  error: string | null;
  onSave: () => void;
  onEdit: () => void;
  onTestAgain: () => void;
  onDiscard: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section
      aria-busy={pending}
      className="min-w-0 overflow-hidden rounded-panel border border-charcoal/15 bg-white shadow-sm"
    >
      <div className="flex items-start gap-4 border-b border-charcoal/10 bg-sage/15 px-5 py-4 sm:px-6">
        <Image
          src={client.avatar}
          alt=""
          width={64}
          height={64}
          className="h-16 w-16 shrink-0 rounded-full border border-charcoal/15 bg-cream"
        />
        <div className="min-w-0 flex-1">
          <StepLabel>Testing complete</StepLabel>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="mt-1 break-words text-2xl font-semibold outline-none"
          >
            Save {client.name} to My Clients?
          </h2>
          <p className="mt-1 text-sm text-charcoal/70">
            Age {client.age}
            {client.gender !== "Prefer not to say" && ` · ${client.gender}`}
          </p>
          <p className="mt-2 break-words text-sm leading-relaxed text-charcoal/80">
            {client.scenario}
          </p>
        </div>
      </div>
      <div className="space-y-3 p-6 sm:p-8">
        <p className="text-sm leading-relaxed text-charcoal/75">
          Save this client so you can assign it to students, or keep refining
          the scenario and test again.
        </p>
        {error && (
          <p
            role="alert"
            className="rounded-panel border border-terracotta/40 bg-terracotta/10 p-3 text-sm"
          >
            {error}
          </p>
        )}
        <button type="button" onClick={onSave} disabled={pending} className={PRIMARY_BUTTON_CLASS}>
          {pending ? "Saving…" : "Save to My Clients"}
        </button>
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={onEdit} disabled={pending} className={SECONDARY_BUTTON_CLASS}>
            Edit client
          </button>
          <button type="button" onClick={onTestAgain} disabled={pending} className={SECONDARY_BUTTON_CLASS}>
            Test again
          </button>
        </div>
        <button
          type="button"
          onClick={onDiscard}
          disabled={pending}
          className="w-full pt-1 text-center text-sm font-medium text-charcoal/70 underline decoration-charcoal/30 underline-offset-4 hover:text-charcoal disabled:opacity-60"
        >
          Discard and start over
        </button>
      </div>
    </section>
  );
}

const AVATAR_OPTION_CLASS =
  "flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 border-transparent transition peer-checked:border-charcoal peer-checked:ring-2 peer-checked:ring-sage/40 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-charcoal group-hover:border-charcoal/30";

function AvatarPicker({
  gender,
  value,
  error,
  onChange,
}: {
  gender: ClientGender | null;
  value: string;
  error?: string;
  onChange: (avatar: string) => void;
}) {
  const options = gender ? CLIENT_AVATARS[gender] : [];
  const selectedLabel = value ? CLIENT_AVATAR_LABELS[value] : "Random";

  return (
    <fieldset aria-describedby="client-avatar-help">
      <legend className="block text-sm font-semibold">
        Avatar{" "}
        <span className="font-normal text-charcoal/60">(optional)</span>
      </legend>
      {gender ? (
        <div className="mt-2 flex flex-wrap gap-2 sm:gap-3">
          <label className="group cursor-pointer" title="Random">
            <input
              type="radio"
              name="avatar"
              value=""
              checked={value === ""}
              onChange={() => onChange("")}
              aria-label="Random"
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={`${AVATAR_OPTION_CLASS} border-dashed !border-charcoal/30 bg-cream text-lg font-semibold text-charcoal/60 peer-checked:!border-charcoal`}
            >
              ?
            </span>
          </label>
          {options.map((avatar) => (
            <label
              key={avatar}
              className="group cursor-pointer"
              title={CLIENT_AVATAR_LABELS[avatar]}
            >
              <input
                type="radio"
                name="avatar"
                value={avatar}
                checked={value === avatar}
                onChange={() => onChange(avatar)}
                aria-label={CLIENT_AVATAR_LABELS[avatar] ?? "Avatar"}
                className="peer sr-only"
              />
              <span aria-hidden="true" className={AVATAR_OPTION_CLASS}>
                <Image
                  src={avatar}
                  alt=""
                  width={64}
                  height={64}
                  className="h-full w-full"
                />
              </span>
            </label>
          ))}
        </div>
      ) : (
        <p className="mt-2 rounded-panel border border-dashed border-charcoal/20 bg-cream px-3 py-3 text-sm text-charcoal/60">
          Choose a gender to see avatar options.
        </p>
      )}
      <p
        id="client-avatar-help"
        className={`mt-2 text-xs leading-relaxed ${error ? "text-terracotta" : "text-charcoal/65"}`}
      >
        {error ??
          (gender
            ? `Selected: ${selectedLabel}. Leave on Random to have one picked for you.`
            : "Leave on Random to have one picked for you.")}
      </p>
    </fieldset>
  );
}

function Field({
  id,
  label,
  help,
  error,
  counter,
  children,
}: {
  id: string;
  label: string;
  help?: string;
  error?: string;
  counter?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      {children}
      <div
        id={`${id}-help`}
        className="mt-1.5 flex items-start justify-between gap-3 text-xs leading-relaxed"
      >
        <p className={error ? "text-terracotta" : "text-charcoal/65"}>
          {error ?? help}
        </p>
        {counter && (
          <p className="shrink-0 tabular-nums text-charcoal/50">{counter}</p>
        )}
      </div>
    </div>
  );
}

function SessionDetailsStep({
  client,
  avatar,
  savedClientId,
  onBack,
}: {
  client: ClientProfile;
  avatar: string;
  savedClientId: string | null;
  onBack: () => void;
}) {
  const router = useRouter();
  const requestId = useRef<string | null>(null);
  const submitting = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  async function startSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const name = String(
      new FormData(event.currentTarget).get("name") || "",
    ).trim();
    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      requestId.current ??= crypto.randomUUID();
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          requestId: requestId.current,
          client: { ...client, avatar },
        }),
      });
      const data: unknown = await response.json();
      if (!response.ok)
        throw new Error(
          isRecord(data) && typeof data.error === "string"
            ? data.error
            : "Could not start your session. Please try again.",
        );
      if (!isRecord(data) || !isValidSessionId(data.sessionId))
        throw new Error("Could not start your session. Please try again.");
      if (data.transcript !== undefined) {
        if (
          !isTranscript(data.transcript) ||
          data.transcript.sessionId !== data.sessionId
        )
          throw new Error("Could not start your session. Please try again.");
        saveBrowserSession(data.transcript);
      }
      rememberTestClient(data.sessionId, {
        client: { ...client, avatar },
        savedClientId,
      });
      router.push(`/practice/${data.sessionId}`);
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not start your session. Please try again.",
      );
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form
      method="post"
      onSubmit={startSession}
      aria-busy={pending}
      className="min-w-0 overflow-hidden rounded-panel border border-charcoal/15 bg-white shadow-sm"
    >
      <div className="flex items-start gap-4 border-b border-charcoal/10 bg-sage/15 px-5 py-4 sm:px-6">
        <Image
          src={avatar}
          alt=""
          width={64}
          height={64}
          className="h-16 w-16 shrink-0 rounded-full border border-charcoal/15 bg-cream"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <StepLabel>{savedClientId ? "Test from My Clients" : "Step 2 of 2"}</StepLabel>
            <button
              type="button"
              onClick={onBack}
              disabled={pending}
              className="text-xs font-medium underline decoration-charcoal/30 underline-offset-4 hover:decoration-charcoal disabled:opacity-60"
            >
              {savedClientId ? "Back to My Clients" : "Edit client"}
            </button>
          </div>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-charcoal/60">
            Virtual client
          </p>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="mt-1 break-words text-2xl font-semibold outline-none"
          >
            {client.name}
          </h2>
          <p className="mt-1 text-sm text-charcoal/70">
            Age {client.age}
            {client.gender !== "Prefer not to say" && ` · ${client.gender}`}
          </p>
          <p className="mt-2 break-words text-sm leading-relaxed text-charcoal/80">
            {client.scenario}
          </p>
        </div>
      </div>
      <div className="space-y-4 p-5 sm:p-6">
        <div>
          <label htmlFor="session-name" className="block text-sm font-semibold">
            Session name{" "}
            <span className="font-normal text-charcoal/60">(optional)</span>
          </label>
          <input
            id="session-name"
            name="name"
            maxLength={MAX_SESSION_NAME_LENGTH}
            disabled={pending}
            placeholder="e.g., Rapport-building test"
            aria-describedby="session-name-help"
            className={INPUT_CLASS}
          />
          <p
            id="session-name-help"
            className="mt-2 text-xs leading-relaxed text-charcoal/65"
          >
            Give this test session a name, or leave it blank.
          </p>
        </div>
        <div className="flex gap-3 rounded-panel bg-cream p-4 text-sm leading-relaxed text-charcoal/80">
          <Icon name="chat" className="mt-0.5 shrink-0 text-charcoal/60" />
          <p>
            You&apos;ll play the clinician so you can see how {client.name}{" "}
            responds.{" "}
            {savedClientId
              ? "Ending the session returns you to My Clients."
              : `When you end the session, you can save ${client.name} to My Clients.`}{" "}
            The conversation and feedback are kept in Session logs.
          </p>
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-panel border border-terracotta/40 bg-terracotta/10 p-3 text-sm"
          >
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className={PRIMARY_BUTTON_CLASS}>
          {pending ? "Starting test…" : "Start test session"}
          {!pending && <span aria-hidden="true">→</span>}
        </button>
      </div>
    </form>
  );
}
