import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CLIENT_AVATARS,
  CLIENT_BACKGROUNDS,
  CLIENT_PERSONALITIES,
  SKIN_TONES,
  avatarSkinTone,
  avatarsForTone,
  isClientAvatarFor,
  parseClientProfile,
  parseVirtualClient,
} from "../lib/chat/clientProfile";
import { fillClientPersonaTemplate } from "../lib/chat/clientPersona";

const DRAFT = {
  name: "Maya",
  gender: "Girl",
  age: "13",
  scenario: "Moved to a new school this year.",
  avatar: "/avatars/female-braids-t5.svg",
};
const CLIENT = {
  name: "Maya",
  gender: "Girl" as const,
  age: 13,
  scenario: "Moved to a new school this year.",
  avatar: "/avatars/female-braids-t5.svg",
};

describe("skin tones and diverse avatar styles", () => {
  it("offers each style in one tone at a time, and reads the tone back", () => {
    for (const tone of SKIN_TONES) {
      const avatars = avatarsForTone("Girl", tone.id);
      assert.ok(avatars.length >= 8);
      assert.ok(avatars.every((a) => avatarSkinTone(a) === tone.id));
      assert.ok(avatars.every((a) => CLIENT_AVATARS.Girl.includes(a)));
    }
    for (const style of ["female-afro", "female-braids", "female-hijab"])
      assert.ok(CLIENT_AVATARS.Girl.includes(`/avatars/${style}-t6.svg`), style);
    for (const style of ["male-coily", "male-locs"])
      assert.ok(CLIENT_AVATARS.Boy.includes(`/avatars/${style}-t1.svg`), style);
  });

  it("still accepts avatars saved before skin tones, for their gender only", () => {
    assert.ok(isClientAvatarFor("Boy", "/avatars/male-3.svg"));
    assert.ok(isClientAvatarFor("Nonbinary", "/avatars/neutral-2.svg"));
    assert.ok(!isClientAvatarFor("Girl", "/avatars/male-3.svg"));
    assert.ok(!isClientAvatarFor("Girl", "/avatars/male-coily-t2.svg"));
  });
});

describe("cultural background and personality", () => {
  it("stores only what was chosen, and nothing when left empty", () => {
    const plain = parseClientProfile({ ...DRAFT, background: "", personality: [] });
    assert.ok(plain.ok);
    assert.equal("background" in plain.profile, false);
    assert.equal("personality" in plain.profile, false);

    const chosen = parseClientProfile({
      ...DRAFT,
      background: "south-asian",
      personality: ["shy", "anxious", "shy"],
    });
    assert.ok(chosen.ok);
    assert.equal(chosen.profile.background, "south-asian");
    assert.deepEqual(chosen.profile.personality, ["shy", "anxious"]);
  });

  it("rejects unknown options and more than two traits", () => {
    const bad = parseClientProfile({
      ...DRAFT,
      background: "martian",
      personality: ["shy", "anxious", "curious"],
    });
    assert.equal(bad.ok, false);
    if (!bad.ok) {
      assert.ok(bad.errors.background);
      assert.ok(bad.errors.personality);
    }
    const unknownTrait = parseClientProfile({ ...DRAFT, personality: ["evil"] });
    assert.equal(unknownTrait.ok, false);
    assert.equal(CLIENT_BACKGROUNDS.length >= 8, true);
    assert.equal(CLIENT_PERSONALITIES.length >= 6, true);
  });

  it("validates stored clients with and without the new fields", () => {
    assert.deepEqual(parseVirtualClient(CLIENT), CLIENT);
    const full = { ...CLIENT, background: "black", personality: ["guarded"] };
    assert.deepEqual(parseVirtualClient(full), full);
    for (const broken of [
      { ...CLIENT, background: "" },
      { ...CLIENT, background: "martian" },
      { ...CLIENT, personality: [] },
      { ...CLIENT, personality: ["shy", "anxious", "curious"] },
      { ...CLIENT, personality: "shy" },
      { ...CLIENT, extra: true },
    ])
      assert.equal(parseVirtualClient(broken), null, JSON.stringify(broken));
  });
});

describe("client persona with background and personality", () => {
  it("is unchanged for clients without the new fields", () => {
    const prompt = fillClientPersonaTemplate(CLIENT);
    assert.doesNotMatch(prompt, /\{\{\w+\}\}/);
    assert.doesNotMatch(prompt, /CULTURAL BACKGROUND|PERSONALITY \(/);
    assert.match(
      prompt,
      /Baseline: moderate engagement and moderate nervousness about talking to a new adult\./,
    );
  });

  it("adds the background with anti-stereotype rules and the chosen traits", () => {
    const prompt = fillClientPersonaTemplate({
      ...CLIENT,
      background: "hispanic-latino",
      personality: ["irritable", "cheerful-mask"],
    });
    assert.doesNotMatch(prompt, /\{\{\w+\}\}/);
    assert.match(prompt, /cultural background: Hispanic or Latino\./);
    assert.match(prompt, /Never use stereotypes, a put-on accent, or slang/);
    assert.match(prompt, /- Easily irritated:/);
    assert.match(prompt, /- Cheerful on the surface:/);
    assert.match(prompt, /Combine these traits naturally/);
    assert.match(prompt, /Baseline: set by your PERSONALITY above/);
    // The content limits still close the prompt.
    assert.ok(prompt.indexOf("CONTENT LIMITS") > prompt.indexOf("PERSONALITY ("));
  });
});
