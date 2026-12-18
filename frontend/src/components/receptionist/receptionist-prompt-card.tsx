"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";
import { useBranchContextStore } from "@/store/branch-context-store";
import { pcm16WavDataUrl } from "@/lib/pcm16-wav";
import {
  approveVoiceAiAgent,
  createVoiceAiAgent,
  fetchVoiceAiAgents,
  previewVoiceAiAgent,
  publishVoiceAiAgent,
  saveVoiceAiAgentDraft,
  testVoiceAiAgent,
  voiceAiControls,
  type VoiceAiAgent,
  type VoiceAiAgentDraftInput,
  type VoiceAiAgentVersion,
} from "@/lib/voice-ai-agents-api";
import { Card, CardHead, Chip, Footnote } from "./rx-ui";

/** Matches the server limit (RECEPTIONIST_PROMPT_MAX_CHARS). */
export const RECEPTIONIST_PROMPT_MAX = 8000;

export const RECEPTIONIST_PROMPT_EXAMPLE = `You are Mia, the friendly receptionist at our salon.

Greeting: answer warmly, say the business name, and ask how you can help.

Tone: warm, short sentences, no jargon. Speak the caller's language if they switch.

What you can do:
- Answer questions about our services, prices and opening hours.
- Book, move or cancel appointments. Always read back the service, day and time before booking.
- Take a message when the caller wants a person, with their name and the best number to call back.

Rules:
- Never guess a price or a free time. If you don't know, say so and offer to take a message.
- Keep each answer to one or two sentences.`;

type ChatTurn = { who: "caller" | "receptionist"; text: string };

const errorText = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

/** The editable draft for a version: the whole stored configuration with the prompt fields on top. */
export function draftFromVersion(
  agent: Pick<VoiceAiAgent, "name" | "template">,
  version: VoiceAiAgentVersion,
): VoiceAiAgentDraftInput {
  const config = version.config;
  return {
    ...voiceAiControls(config),
    name: agent.name,
    template: agent.template,
    purpose: config.purpose,
    voiceStyle: config.voiceStyle,
    instructions: config.instructions ?? "",
    exclusions: config.exclusions ?? [],
    dialogue: {
      greeting: config.dialogue?.greeting ?? "",
      disclosures: config.dialogue?.disclosures ?? [],
      requiredQuestions: config.dialogue?.requiredQuestions ?? [],
      clarificationPrompt: config.dialogue?.clarificationPrompt ?? "",
      edgeCases: config.dialogue?.edgeCases ?? [],
    },
    escalationGuidance: config.escalationGuidance,
    languages: config.languages ?? [],
    toolPermissions: config.toolPermissions ?? [
      "book",
      "message",
      "transfer",
      "end",
    ],
    knowledgeSourceIds: config.knowledgeSourceIds ?? [],
    maxTokensPerResponse: config.maxTokensPerResponse ?? 320,
    monthlyBudgetUsd: config.monthlyBudgetUsd ?? null,
  };
}

const newReceptionist = (
  instructions: string,
  greeting: string,
): VoiceAiAgentDraftInput => ({
  ...voiceAiControls({ runtimeMode: "realtime" }),
  name: "Receptionist",
  template: "receptionist",
  purpose: "Answer calls for the business, book appointments and take messages",
  voiceStyle: "Warm, concise and clear",
  instructions,
  exclusions: [],
  dialogue: {
    greeting,
    disclosures: [],
    requiredQuestions: [],
    clarificationPrompt: "",
    edgeCases: [],
  },
  escalationGuidance:
    "Offer to transfer or take a message when the request needs a person",
  languages: [],
  toolPermissions: ["book", "message", "transfer", "end"],
  knowledgeSourceIds: [],
  maxTokensPerResponse: 320,
  monthlyBudgetUsd: null,
});

/** The conversation so far, written out as the test scenario the server plays to the receptionist. */
export function chatScenario(turns: ChatTurn[]): string {
  const lines = turns.map(
    (t) => `${t.who === "caller" ? "Caller" : "Receptionist"}: ${t.text}`,
  );
  const text = `${lines.join("\n")}\nReply as the receptionist to the caller's last message.`;
  // Keep the most recent part of a long chat inside the server's 4,000-character limit.
  return text.length <= 4000 ? text : text.slice(text.length - 4000);
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export function ReceptionistPromptCard() {
  const queryClient = useQueryClient();
  const branchId = useBranchContextStore((s) => s.selectedBranchId);
  const query = useQuery({
    queryKey: ["voice-ai-agents", branchId],
    queryFn: fetchVoiceAiAgents,
  });
  const agent = useMemo(() => {
    const receptionists = (query.data?.agents ?? []).filter(
      (a) => a.template === "receptionist",
    );
    return (
      receptionists.find((a) => a.status === "active") ??
      receptionists[0] ??
      null
    );
  }, [query.data?.agents]);
  const versions = useMemo(
    () => [...(agent?.versions ?? [])].sort((a, b) => b.version - a.version),
    [agent?.versions],
  );
  const draftVersion =
    versions.find((v) => v.id === agent?.currentDraftVersionId) ?? null;
  const liveVersion =
    versions.find((v) => v.id === agent?.publishedVersionId) ?? null;
  const shown = draftVersion ?? liveVersion;

  const [edited, setEdited] = useState<{
    prompt: string;
    greeting: string;
  } | null>(null);
  const prompt = edited?.prompt ?? shown?.config.instructions ?? "";
  const greeting = edited?.greeting ?? shown?.config.dialogue?.greeting ?? "";
  const unsaved =
    edited !== null &&
    (edited.prompt !== (shown?.config.instructions ?? "") ||
      edited.greeting !== (shown?.config.dialogue?.greeting ?? ""));
  const [notice, setNotice] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatTurn[]>([]);
  const [message, setMessage] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["voice-ai-agents"] });
  const edit = (next: Partial<{ prompt: string; greeting: string }>) =>
    setEdited({ prompt, greeting, ...next });

  const save = useMutation({
    mutationFn: async () => {
      if (!agent)
        return createVoiceAiAgent(
          newReceptionist(prompt.trim(), greeting.trim()),
        );
      const base = shown
        ? draftFromVersion(agent, shown)
        : newReceptionist("", "");
      return saveVoiceAiAgentDraft(agent.id, {
        ...base,
        name: agent.name,
        template: agent.template,
        runtimeMode: base.runtimeMode,
        instructions: prompt.trim(),
        dialogue: { ...base.dialogue, greeting: greeting.trim() },
      });
    },
    onSuccess: async (result) => {
      setEdited(null);
      setChat([]);
      setNotice(
        `Saved as version ${result.version}. Test it below, then make it live.`,
      );
      await refresh();
    },
    onError: (e) => setNotice(errorText(e, "Could not save the prompt")),
  });

  const send = useMutation({
    mutationFn: async (turns: ChatTurn[]) => {
      if (!agent) throw new Error("Save the prompt first");
      const result = await testVoiceAiAgent(agent.id, chatScenario(turns));
      if (!result.response)
        throw new Error(
          result.errorMessage ?? "The receptionist did not answer",
        );
      return { turns, reply: result.response };
    },
    onSuccess: async ({ turns, reply }) => {
      setChat([...turns, { who: "receptionist", text: reply }]);
      await refresh();
    },
    onError: (e, turns) => {
      setChat(turns);
      setNotice(
        e instanceof Error && !(e instanceof ApiError)
          ? e.message
          : errorText(e, "The test could not run"),
      );
    },
  });

  const goLive = useMutation({
    mutationFn: async () => {
      if (!agent) throw new Error("Save the prompt first");
      await approveVoiceAiAgent(agent.id);
      return publishVoiceAiAgent(agent.id);
    },
    onSuccess: async (result) => {
      setNotice(`Version ${result.version} now answers your calls.`);
      await refresh();
    },
    onError: (e) => setNotice(errorText(e, "Could not make this version live")),
  });

  const listen = useMutation({
    mutationFn: () => {
      if (!agent) throw new Error("Save the prompt first");
      return previewVoiceAiAgent(
        agent.id,
        shown?.config.realtimeVoice ?? "marin",
      );
    },
    onSuccess: (result) =>
      setAudioUrl(pcm16WavDataUrl(result.audioBase64, result.sampleRate)),
    onError: (e) =>
      setNotice(errorText(e, "The voice sample could not be made")),
  });

  const busy =
    save.isPending || send.isPending || goLive.isPending || listen.isPending;
  const tested = Boolean(draftVersion?.latestTest?.passed);
  const canGoLive = Boolean(
    agent &&
    draftVersion &&
    !unsaved &&
    tested &&
    draftVersion.id !== agent.publishedVersionId,
  );
  const submitChat = () => {
    const text = message.trim();
    if (!text || !agent || unsaved || busy) return;
    const turns: ChatTurn[] = [...chat, { who: "caller", text }];
    setChat(turns);
    setMessage("");
    send.mutate(turns);
  };

  return (
    <Card overflow>
      <CardHead
        icon="file-text"
        title="Receptionist prompt"
        sub="Tell the receptionist who it is and how to handle calls, in plain words, the way you would brief a new team member"
        right={
          liveVersion ? (
            <Chip tone="green">{`Live: version ${liveVersion.version}`}</Chip>
          ) : (
            <Chip tone="neutral">Not live yet</Chip>
          )
        }
      />
      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          {query.isLoading ? (
            <div className="text-[12px] text-[#667085]">
              Loading your prompt…
            </div>
          ) : null}
          {query.isError ? (
            <div className="text-[12px] text-[#B42318]">
              Your prompt could not be loaded. Refresh the page to try again.
            </div>
          ) : null}
          <label
            className="text-[11px] font-bold text-[#5B6675]"
            htmlFor="rx-greeting"
          >
            Opening line
            <input
              id="rx-greeting"
              className="mt-1 h-9 w-full rounded-[9px] border border-[#D5DAE2] px-2.5 text-[12.5px] font-normal outline-none focus:border-[#16A34A]"
              maxLength={400}
              value={greeting}
              onChange={(e) => edit({ greeting: e.target.value })}
              placeholder="Hi, thanks for calling Glow Salon, this is Mia. How can I help?"
            />
          </label>
          <label
            className="text-[11px] font-bold text-[#5B6675]"
            htmlFor="rx-prompt"
          >
            Prompt
            <textarea
              id="rx-prompt"
              className="mt-1 min-h-[260px] w-full rounded-[9px] border border-[#D5DAE2] p-2.5 font-mono text-[12px] font-normal leading-[1.5] outline-none focus:border-[#16A34A]"
              maxLength={RECEPTIONIST_PROMPT_MAX}
              value={prompt}
              onChange={(e) => edit({ prompt: e.target.value })}
              placeholder={RECEPTIONIST_PROMPT_EXAMPLE}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10.5px] text-[#667085]">{`${prompt.length.toLocaleString()} of ${RECEPTIONIST_PROMPT_MAX.toLocaleString()} characters`}</span>
            <div className="ml-auto flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => edit({ prompt: RECEPTIONIST_PROMPT_EXAMPLE })}
                className="h-8 rounded-[8px] border border-[#D5DAE2] bg-white px-2.5 text-[12px] font-bold hover:bg-[#F1F3F6] disabled:opacity-50"
              >
                Use the example
              </button>
              <button
                type="button"
                disabled={busy || !unsaved || prompt.trim().length < 1}
                onClick={() => save.mutate()}
                className="h-8 rounded-[8px] bg-[#16A34A] px-3 text-[12px] font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
              >
                {save.isPending ? "Saving…" : "Save version"}
              </button>
              <button
                type="button"
                disabled={busy || !canGoLive}
                onClick={() => goLive.mutate()}
                title={
                  tested ? undefined : "Send at least one test message first"
                }
                className="h-8 rounded-[8px] border border-[#16A34A] bg-white px-3 text-[12px] font-bold text-[#15803D] hover:bg-[#F0FDF4] disabled:opacity-50"
              >
                {goLive.isPending ? "Making it live…" : "Make it live"}
              </button>
            </div>
          </div>
          {notice ? (
            <div
              role="status"
              className="rounded-[8px] bg-[#F1F5F9] p-2 text-[12px]"
            >
              {notice}
            </div>
          ) : null}
          {versions.length ? (
            <div>
              <div className="mb-1 text-[11px] font-bold text-[#5B6675]">
                Versions
              </div>
              <ul className="max-h-[180px] overflow-auto rounded-[9px] border border-[#EEF0F3]">
                {versions.map((v) => (
                  <li
                    key={v.id}
                    className="flex items-center gap-2 border-b border-[#EEF0F3] px-2.5 py-1.5 text-[12px] last:border-b-0"
                  >
                    <span className="font-bold">{`Version ${v.version}`}</span>
                    <span className="text-[#667085]">{when(v.createdAt)}</span>
                    {v.id === agent?.publishedVersionId ? (
                      <Chip tone="green">Live</Chip>
                    ) : v.id === agent?.currentDraftVersionId ? (
                      <Chip tone="blue">Draft</Chip>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEdited({
                          prompt: v.config.instructions ?? "",
                          greeting: v.config.dialogue?.greeting ?? "",
                        });
                        setNotice(
                          `Version ${v.version} is loaded into the box. Save it to use it again.`,
                        );
                      }}
                      className="ml-auto h-7 rounded-[7px] border border-[#D5DAE2] bg-white px-2 text-[11.5px] font-bold hover:bg-[#F1F3F6] disabled:opacity-50"
                    >
                      Go back to this
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-2 rounded-[10px] border border-[#EEF0F3] p-3">
          <div className="flex items-center gap-2">
            <div className="text-[12.5px] font-bold">Test it</div>
            <button
              type="button"
              disabled={busy || !chat.length}
              onClick={() => setChat([])}
              className="ml-auto h-7 rounded-[7px] border border-[#D5DAE2] bg-white px-2 text-[11.5px] font-bold hover:bg-[#F1F3F6] disabled:opacity-50"
            >
              Clear chat
            </button>
            <button
              type="button"
              disabled={busy || !agent || !shown}
              onClick={() => listen.mutate()}
              className="h-7 rounded-[7px] border border-[#D5DAE2] bg-white px-2 text-[11.5px] font-bold hover:bg-[#F1F3F6] disabled:opacity-50"
            >
              {listen.isPending ? "Making a sample…" : "Hear the voice"}
            </button>
          </div>
          <p className="text-[10.5px] leading-[1.45] text-[#667085]">
            Chat as a caller would. It uses your saved prompt, never books or
            sends anything, and its usage counts like any other AI use.
          </p>
          {audioUrl ? (
            <audio
              controls
              src={audioUrl}
              className="w-full"
              aria-label="Receptionist voice sample"
            />
          ) : null}
          <div
            className="flex min-h-[200px] flex-col gap-1.5 overflow-auto rounded-[8px] bg-[#FAFBFC] p-2"
            aria-live="polite"
          >
            {chat.length === 0 ? (
              <div className="m-auto text-center text-[11.5px] text-[#667085]">
                {unsaved
                  ? "Save your changes to test them."
                  : agent
                    ? "Type what a caller might say."
                    : "Save a prompt to start testing."}
              </div>
            ) : null}
            {chat.map((t, i) => (
              <div
                key={i}
                className={`max-w-[85%] rounded-[10px] px-2.5 py-1.5 text-[12px] ${t.who === "caller" ? "self-end bg-[#16A34A] text-white" : "self-start border border-[#E6E8EC] bg-white"}`}
              >
                {t.text}
              </div>
            ))}
            {send.isPending ? (
              <div className="self-start text-[11px] text-[#667085]">
                Receptionist is typing…
              </div>
            ) : null}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              submitChat();
            }}
          >
            <input
              aria-label="Message to the receptionist"
              className="h-9 min-w-0 flex-1 rounded-[9px] border border-[#D5DAE2] px-2.5 text-[12.5px] outline-none focus:border-[#16A34A]"
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Hi, can I book a haircut on Friday?"
              disabled={!agent || unsaved || busy}
            />
            <button
              type="submit"
              disabled={!agent || unsaved || busy || !message.trim()}
              className="h-9 rounded-[9px] bg-[#16A34A] px-3 text-[12px] font-bold text-white disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>
      </div>
      <Footnote>
        Your prompt sets the greeting, persona and tone. Some rules always apply
        and your prompt cannot change them: if a caller sincerely asks whether
        they are talking to an AI, it says so; recording starts only after the
        caller presses 1; calls are only transferred inside your country; and a
        time slot is never double-booked.
      </Footnote>
    </Card>
  );
}
