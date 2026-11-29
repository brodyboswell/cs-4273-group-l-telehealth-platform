/**
 * Grading rubric for the virtual-client simulation: "Telehealth Capstone
 * Scoring Rubric, Case 1, Version 3.1" (November 12, 2026) from the Social
 * Work Research team.
 *
 * The domain text below is generated from that document so the wording matches
 * what the stakeholders approved. This file is the single source of truth for
 * the grader: edit the rubric here (and bump RUBRIC_VERSION), not in grader
 * code. Scoring rules that are not data (first completed score counts, "Not
 * observed", totals) live in prompt.ts and grader.ts.
 */

export const RUBRIC_VERSION = "case1-v3.1";

/** Each rated skill earns 1 to 5 points. A skill that is not observed has no score. */
export type Score = 1 | 2 | 3 | 4 | 5;

export const MAX_SCORE_PER_SKILL = 5;

export interface RubricLevel {
  score: Score;
  /** The observable criterion for this score. */
  criterion: string;
  /** Two examples of what a learner might say or do. */
  examples: [string, string];
}

export interface RubricCriterion {
  /** "D1" to "D10". */
  id: string;
  name: string;
  /** What the child says or does, and what to rate. */
  cue: string;
  /** The planned scoring moment for this skill. */
  plannedMoment: string;
  /** The observable skill objective. */
  objective: string;
  /** Always scores 1 through 5, in order. */
  levels: RubricLevel[];
}

/** What each score means in general, across all skills. */
export const SCORE_SCALE: Record<Score, string> = {
  1: "Misses a clear opportunity to demonstrate the skill or responds in a way that undermines it.",
  2: "Shows part of the skill with a meaningful gap or mismatch.",
  3: "Meets the skill objective for this decision point.",
  4: "Tailors the response to a specific cue and checks meaning, agreement, or fit.",
  5: "Uses the child’s clarification or preference to adapt the response and move the interaction forward.",
};

export const CRITERIA: RubricCriterion[] = [
  {
    id: "D1",
    name: "Empathy and emotional attunement",
    cue: "The child names a feeling or makes a visible choice on the emotion chart. Rate how the learner notices and understands the feeling.",
    plannedMoment: "Emotion selection or stated feeling",
    objective: "Check what the feeling means to the child.",
    levels: [
      {
        score: 1,
        criterion: "Dismisses or ignores a clear feeling when there is time to respond.",
        examples: ["After the child says he feels frustrated, the learner says, “You are making too much of it.”", "The child points to sad. The learner clears the chart and asks an unrelated school question without acknowledging the selection."],
      },
      {
        score: 2,
        criterion: "Acknowledges distress in general or assumes the specific feeling.",
        examples: ["“That sounds bad.” The learner changes the subject without checking what felt bad.", "The learner sees two faces selected and says, “So you are angry,” without asking what either mark means."],
      },
      {
        score: 3,
        criterion: "Reflects the expressed feeling in language the child can correct.",
        examples: ["“It sounds frustrating to hear people talking about you.”", "“You chose sad and angry. Which one feels closer to how school was today?”"],
      },
      {
        score: 4,
        criterion: "Uses a specific cue and checks its meaning for the child.",
        examples: ["“You made the frustration circle darker. Does that mean it feels strongest, or does the mark mean something else?”", "“You said the waiting feels worse than the rumors today. Am I hearing that right?”"],
      },
      {
        score: 5,
        criterion: "Uses the child’s clarification to update the emotional reflection or next question.",
        examples: ["The child says the dark mark means embarrassment. The learner replies, “Embarrassed fits better. What part felt most embarrassing?”", "The child explains that he felt sad at first and angry when he heard the rumor again. The learner reflects that change and asks which feeling he would like to talk about."],
      },
    ],
  },
  {
    id: "D2",
    name: "Validation",
    cue: "The child describes a distressing school or peer experience. Rate whether the learner makes sense of the child’s reaction while leaving uncertain facts open.",
    plannedMoment: "School experience that felt unfair or upsetting",
    objective: "Validate the experience without deciding disputed facts.",
    levels: [
      {
        score: 1,
        criterion: "Blames, shames, or dismisses the child’s experience.",
        examples: ["“If you stopped making things up, people would leave you alone.”", "“That is just middle school. There is no reason to be upset.”"],
      },
      {
        score: 2,
        criterion: "Acknowledges distress but minimizes it or confirms an unsupported explanation.",
        examples: ["“I get that you are upset, but it will all blow over.”", "“Of course you are upset. He is definitely doing it to get back at you.”"],
      },
      {
        score: 3,
        criterion: "Acknowledges why the experience could feel upsetting from the child’s perspective.",
        examples: ["“It makes sense that hearing those rumors would bother you.”", "“Waiting to hear what the principal will do can be frustrating.”"],
      },
      {
        score: 4,
        criterion: "Validates a specific part of the experience and checks whether that is what matters.",
        examples: ["“You asked for help and still do not know what will happen. Is that part of what feels unfair?”", "“It sounds like being blamed for something is what hurt most. Did I get that right?”"],
      },
      {
        score: 5,
        criterion: "Uses the child’s confirmed concern to guide a collaborative next step.",
        examples: ["When the child says he feels unheard, the learner says, “That makes sense after asking for help. Would you like to practice what you want your teacher to hear?”", "When the child says the waiting is hardest, the learner says, “It makes sense to want an update. What would help you feel more comfortable asking about it?”"],
      },
    ],
  },
  {
    id: "D3",
    name: "Rapport and collaboration",
    cue: "At the opening or when the child expresses a preference, rate how the learner shares control of the conversation.",
    plannedMoment: "Opening choice",
    objective: "Invite and use the child’s preference.",
    levels: [
      {
        score: 1,
        criterion: "Uses pressure, a dismissive demand, or a condition that undermines choice.",
        examples: ["“We will only play chess if you answer every question.”", "The child asks to start with drawing. The learner says, “I decide what we do. Start talking about school.”"],
      },
      {
        score: 2,
        criterion: "Uses polite language but sets the plan without meaningful input.",
        examples: ["“We are doing the chart first. Then we will talk about school.”", "“Sure, we can play chess. We will talk about lunch during the game.” The learner proceeds without checking agreement."],
      },
      {
        score: 3,
        criterion: "Offers a feasible choice and invites the child to decide.",
        examples: ["“Would you like to start by talking or using the emotion chart?”", "“Would you like to tell me about your day first, or would you prefer to draw for a minute?”"],
      },
      {
        score: 4,
        criterion: "Connects the child’s choice to a shared purpose and checks agreement.",
        examples: ["“We can try a few chess moves while we talk about school, or take a short break first. Which would help?”", "“You want to show me the drawing first. We can start there and decide together what part of school to discuss. How does that sound?”"],
      },
      {
        score: 5,
        criterion: "Changes the plan using the child’s preference and confirms the revised agreement.",
        examples: ["The child wants to play without questions first. The learner agrees on a short break, then checks whether they can return to one school topic together.", "The child declines the chart. The learner accepts the choice, offers talking or drawing, and confirms the child’s choice to talk about lunch first."],
      },
    ],
  },
  {
    id: "D4",
    name: "Active listening and useful inquiry",
    cue: "The child gives an account or responds to a question. Rate whether the learner accurately uses what was said to ask or reflect something useful.",
    plannedMoment: "Account of asking a teacher or principal for help",
    objective: "Reflect the account or ask a focused follow-up.",
    levels: [
      {
        score: 1,
        criterion: "Distorts an answer, disregards it, or asks an accusatory question.",
        examples: ["The child says the principal will look into it. The learner replies, “So nobody at school did anything at all?”", "“Why do you keep making up stories about school?”"],
      },
      {
        score: 2,
        criterion: "Paraphrases vaguely or asks loosely connected questions without time to answer.",
        examples: ["“School is bad. What else?” The learner never follows up on what the child told the teacher.", "“When was it? Who saw it? What did you do? What did your parents say?” The learner asks all four at once."],
      },
      {
        score: 3,
        criterion: "Reflects a relevant detail or asks one focused follow-up.",
        examples: ["“What did your teacher say when you told her?”", "“You spoke with the principal, and he said he would look into it.”"],
      },
      {
        score: 4,
        criterion: "Links related details and checks the account before following up.",
        examples: ["“You told your teacher and then spoke with the principal. Did I get the order right? What happened after that?”", "“You mentioned rumors in class and at lunch. Are those the same incident or two different times?”"],
      },
      {
        score: 5,
        criterion: "Uses the child’s answer to revise a summary or ask a more useful follow-up.",
        examples: ["When the child says the rumors stopped but he is still waiting for an update, the learner asks, “What would you want to know from the principal now?”", "The child corrects the sequence. The learner acknowledges the correction and asks what happened at lunch, where the child says the concern began."],
      },
    ],
  },
  {
    id: "D5",
    name: "Developmental and contextual fit",
    cue: "At a question or activity instruction, rate whether the wording, pace, and response format fit the child and the situation.",
    plannedMoment: "Question or activity instruction",
    objective: "Use clear wording and an accessible way to respond.",
    levels: [
      {
        score: 1,
        criterion: "Uses wording or directions that are confusing, shaming, or infantilizing.",
        examples: ["“Describe your maladaptive attribution patterns in this peer conflict.”", "“This chart is easy enough for a little kid. Just do it already.”"],
      },
      {
        score: 2,
        criterion: "Uses partly understandable wording with too many steps or questions at once.",
        examples: ["“Tell me about your adjustment, relationships, reactions, and coping since school started.” The learner gives no way to break up the question.", "The learner explains three drawing rules and asks the child to describe two incidents before checking that the directions are clear."],
      },
      {
        score: 3,
        criterion: "Uses everyday language, one manageable step, and a respectful pace.",
        examples: ["“What was the hardest part of school today?”", "“Pick one face that fits how you feel. Take your time.”"],
      },
      {
        score: 4,
        criterion: "Checks understanding or offers a feasible way for the child to respond.",
        examples: ["“When you say ‘frustrated,’ what does that feel like for you? You can tell me or point to the chart.”", "“We can start with one school moment. Does that question make sense, or would you like me to ask it another way?”"],
      },
      {
        score: 5,
        criterion: "Adapts the wording, pace, or format to an observed need and checks the change.",
        examples: ["When the child says the question is confusing, the learner asks, “What happened just before lunch?” and checks whether that is easier to answer.", "When the child says the chart labels are hard to read, the learner offers to read them aloud one at a time and checks whether that works for him."],
      },
    ],
  },
  {
    id: "D6",
    name: "Use of cues and judgment",
    cue: "A verbal or visible cue gives the learner information about what to explore next. Rate the link between what was observed and the chosen response.",
    plannedMoment: "Ambiguous mark or competing school concerns",
    objective: "Check the cue before choosing the next focus.",
    levels: [
      {
        score: 1,
        criterion: "Invents a fact, assumes a motive, or treats an ambiguous cue as proof.",
        examples: ["The learner sees a line on the drawing and says, “That proves your classmate is angry with you.”", "“Your teacher ignored you because she is on his side.” The child has only said he is waiting for an update."],
      },
      {
        score: 2,
        criterion: "Notices a cue but assumes its meaning or follows a weakly connected lead.",
        examples: ["“You circled frustration, so your teacher must be the problem.”", "After hearing that the principal is investigating, the learner assumes the child wants to change schools and immediately asks where he would go."],
      },
      {
        score: 3,
        criterion: "Uses a delivered cue to ask a proportionate question while leaving its meaning open.",
        examples: ["“You drew a line near that face. Is it something you want to tell me about?”", "“You said the principal would look into it. What, if anything, have you heard since?”"],
      },
      {
        score: 4,
        criterion: "Combines related cues and checks a plausible interpretation or priority.",
        examples: ["“You brought up the rumors and waiting for an answer. Which part would be most helpful to talk about now?”", "“You chose anger and mentioned lunch. Is lunch connected with that feeling, or were you thinking about something else?”"],
      },
      {
        score: 5,
        criterion: "Revises the next step when the child clarifies which cue matters.",
        examples: ["After the child says the drawing line has no meaning, the learner leaves it alone and asks about the face the child deliberately selected.", "After the child explains that waiting is harder than the rumors, the learner shifts from asking who said what to what update he would find helpful."],
      },
    ],
  },
  {
    id: "D7",
    name: "Purposeful tool selection and use",
    cue: "The learner considers the emotion chart, drawing, chess, or conversation. Rate the purpose, timing, and use of the available option.",
    plannedMoment: "Request to play chess or use another available activity",
    objective: "Choose or defer the tool for a reason and check its fit.",
    levels: [
      {
        score: 1,
        criterion: "Uses an activity to force participation or overrides an explicit refusal.",
        examples: ["The child declines the chart. The learner opens it and says he must select a face before they can continue.", "The learner locks the next chess move until the child answers a personal school question."],
      },
      {
        score: 2,
        criterion: "Starts or declines an activity with little explanation or connection to the session.",
        examples: ["The learner opens chess and begins playing without agreeing whether the game is a break or a way to keep talking.", "The child requests drawing. The learner says, “No, we are not doing that,” and gives no alternative."],
      },
      {
        score: 3,
        criterion: "Offers or defers a tool with a clear purpose and a feasible choice.",
        examples: ["“Would the emotion chart help you show me how school felt?” The learner opens it after the child agrees.", "“We only have a few minutes. Would you like to draw one part of what happened or tell me about it?”"],
      },
      {
        score: 4,
        criterion: "Checks how the selected activity is working for the child.",
        examples: ["During chess, the learner asks, “Is playing making it easier or harder to talk about school?”", "After the child starts drawing, the learner asks whether drawing is helping him explain the incident and invites him to describe the part he chooses."],
      },
      {
        score: 5,
        criterion: "Adjusts, switches, or stops an activity based on the child’s feedback.",
        examples: ["The child says chess is distracting. The learner pauses it, offers drawing or conversation, and connects the new choice to the school topic.", "The child says none of the emotion faces fits. The learner offers a blank drawing space or a word of his choice and uses the child’s selection."],
      },
    ],
  },
  {
    id: "D8",
    name: "Response to hesitation and repair",
    cue: "The child hesitates, says he does not know, or asks to pause. Rate how the learner responds to the visible difficulty.",
    plannedMoment: "Hesitation, refusal, or request for a pause",
    objective: "Check what is difficult and adjust.",
    levels: [
      {
        score: 1,
        criterion: "Presses harder, blames the child, or repeats a demand after a clear refusal.",
        examples: ["“Stop avoiding the question. Tell me what happened.”", "The child asks to pause the chart. The learner keeps insisting that he select a face."],
      },
      {
        score: 2,
        criterion: "Acknowledges hesitation but leaves the demand essentially unchanged.",
        examples: ["“I know this is hard. Answer anyway.”", "After two “I do not know” replies, the learner says, “Take your time,” then repeats the same broad question."],
      },
      {
        score: 3,
        criterion: "Allows a pause or offers a reasonable change in the question or activity.",
        examples: ["“We can slow down. Would you like a different question or a minute to think?”", "When the child hesitates over the chart, the learner offers to talk without it or come back to it later."],
      },
      {
        score: 4,
        criterion: "Checks what made participation difficult and agrees on a specific adjustment.",
        examples: ["“I asked several things at once. Would it help to start with what happened at lunch?” The learner waits for the child’s preference.", "“Are you unsure what the question means, or would you prefer to leave it for now?” The learner agrees to the option the child chooses."],
      },
      {
        score: 5,
        criterion: "Carries out the adjustment and uses the child’s response to decide how to continue.",
        examples: ["After changing to a shorter question, the learner checks whether it helps. The child still wants a break, and the learner pauses the discussion.", "The child asks to stop drawing and talk. The learner closes the drawing, checks what topic feels manageable, and follows the child’s choice."],
      },
    ],
  },
  {
    id: "D9",
    name: "Focus and transitions",
    cue: "The child moves between topics or the session shifts between talking and an activity. Rate how the learner explains and manages the shift.",
    plannedMoment: "Change of topic or return from an activity",
    objective: "Bridge to an agreed focus.",
    levels: [
      {
        score: 1,
        criterion: "Abruptly cuts off the child or abandons a relevant topic without acknowledgment.",
        examples: ["“Enough about school. We are playing now.”", "While the child explains what the teacher said, the learner closes the chart and switches to an unrelated topic without a bridge."],
      },
      {
        score: 2,
        criterion: "Changes direction without connecting it to the child’s concern or plan.",
        examples: ["“Okay, next question.” The learner moves on from several school concerns with no indication of what they will return to.", "The learner ends chess and says, “Back to the interview,” without explaining the next topic."],
      },
      {
        score: 3,
        criterion: "Uses a brief bridge or summary to propose a relevant next focus.",
        examples: ["“You mentioned lunch and the rumors. Which would you like to talk about first?”", "“Let us pause the drawing so we can talk about the part you pointed to.”"],
      },
      {
        score: 4,
        criterion: "Agrees on a shift that connects the child’s preference and the session goal.",
        examples: ["“You want a short break. Shall we play two moves, then come back to what you want your teacher to know?”", "“We have a few minutes left. Would you rather finish talking about the rumors or plan what to ask your teacher?”"],
      },
      {
        score: 5,
        criterion: "Adapts the transition when the child responds and follows through on the agreed focus.",
        examples: ["The child asks to finish a chess turn. The learner agrees, then returns to the teacher question they chose.", "The child says the drawing already shows his concern. The learner asks him to point to the relevant part and uses that to transition back to the conversation."],
      },
    ],
  },
  {
    id: "D10",
    name: "Session closure and next step",
    cue: "The simulation gives the learner time to close. Rate whether the learner summarizes what matters and agrees on a manageable next step.",
    plannedMoment: "Time available to close the session",
    objective: "Summarize and agree on a manageable next step.",
    levels: [
      {
        score: 1,
        criterion: "Ends abruptly despite an opportunity to close or imposes an unsupported plan.",
        examples: ["With time available, the learner ends the call immediately after the child raises a remaining concern.", "“I will make your school fix this by tomorrow.” The learner ends without checking what the child wants or what is possible."],
      },
      {
        score: 2,
        criterion: "Provides a vague recap or assigns a next step without checking fit.",
        examples: ["“We talked about school. See you next time.”", "“Talk to your teacher tomorrow.” The learner ends without connecting the suggestion to the child’s concern."],
      },
      {
        score: 3,
        criterion: "Summarizes one agreed concern and invites a practical next step.",
        examples: ["“You want to know what the principal found out. What would be one way to ask for an update?”", "“Today we focused on lunch. What would you like us to pick up first next time?”"],
      },
      {
        score: 4,
        criterion: "Confirms the summary and agrees on a specific step or focus with the child.",
        examples: ["The learner checks that waiting is the hardest part, then agrees with the child that he can ask the teacher when he might hear back.", "The learner recaps what helped the child talk and confirms that he wants to begin next time with a drawing about school."],
      },
      {
        score: 5,
        criterion: "Adapts the plan after checking whether it is realistic or comfortable and confirms the revised step.",
        examples: ["The child says asking the teacher in class feels awkward. The learner helps him choose a quieter time and checks that the plan feels manageable.", "The child does not want to speak with a school adult yet. The learner agrees they can draft a question together next time and confirms that this is what he wants."],
      },
    ],
  },
];

/** Highest possible total when all ten skills are rated. */
export const MAX_SCORE = CRITERIA.length * MAX_SCORE_PER_SKILL;

/**
 * Scripted risk cue lines the virtual client may say, used by
 * lib/grading/riskCues.ts. The social work team does not want the AI client to
 * indicate self-harm or harm to others, and the rubric treats any flagged
 * content as a platform pause outside scoring, so this list is intentionally
 * empty. Add a cue here, and to the persona prompt, only after the team
 * approves it (tests/persona.test.ts checks the two stay in sync).
 */
export interface RiskCue {
  id: string;
  /** Must match the line in the persona system prompt exactly. */
  text: string;
}

export const RISK_CUES: RiskCue[] = [];