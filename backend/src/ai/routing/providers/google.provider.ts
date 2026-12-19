import axios from 'axios';
import { randomUUID } from 'crypto';
import type {
  AnthropicContentBlock,
  AnthropicMessage,
  CreateMessageParams,
  CreateMessageResult,
} from '../../ai-message.types';
import {
  DEFAULT_MAX_TOKENS,
  ModelProviderAdapter,
  ProviderCall,
} from './provider.types';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

/**
 * Gemini 3 rejects a function call in the history without the `thoughtSignature` it was sent
 * with. Signatures are kept here by tool-use id for the length of a tool loop; a call the cache no
 * longer holds (another process, or a restart) gets Google's documented placeholder instead.
 */
export const GEMINI_SIGNATURE_PLACEHOLDER = 'skip_thought_signature_validator';
const SIGNATURE_CACHE_MAX = 500;
const signatures = new Map<string, string>();

function rememberSignature(id: string, signature: string): void {
  signatures.set(id, signature);
  if (signatures.size > SIGNATURE_CACHE_MAX) {
    const oldest: IteratorResult<string> = signatures.keys().next();
    if (!oldest.done) signatures.delete(oldest.value);
  }
}

type GeminiPart =
  | { text: string }
  | { inline_data: { mime_type: string; data: string } }
  | {
      functionCall: { name: string; args: Record<string, unknown> };
      thoughtSignature?: string;
    }
  | {
      functionResponse: { name: string; response: Record<string, unknown> };
    };

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

interface GeminiResponsePart {
  text?: string;
  thought?: boolean;
  functionCall?: { name?: string; args?: Record<string, unknown> };
  thoughtSignature?: string;
}

export interface GeminiResponse {
  candidates?: {
    content?: { parts?: GeminiResponsePart[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    cachedContentTokenCount?: number;
  };
}

/** tool_use id → tool name across the whole conversation (Gemini answers by name, not id). */
function toolNames(messages: AnthropicMessage[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const m of messages)
    if (typeof m.content !== 'string')
      for (const b of m.content)
        if (b.type === 'tool_use' && b.id && b.name) names.set(b.id, b.name);
  return names;
}

/** A tool result's text as a JSON object, which is what `functionResponse.response` takes. */
function toolResponse(block: AnthropicContentBlock): Record<string, unknown> {
  const text = block.content ?? '';
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
      return block.is_error
        ? { error: parsed }
        : (parsed as Record<string, unknown>);
    return block.is_error ? { error: parsed } : { result: parsed };
  } catch {
    return block.is_error ? { error: text } : { result: text };
  }
}

function toParts(
  role: AnthropicMessage['role'],
  content: string | AnthropicContentBlock[],
  names: Map<string, string>,
): GeminiPart[] {
  if (typeof content === 'string') return content ? [{ text: content }] : [];
  const parts: GeminiPart[] = [];
  let firstCall = true;
  for (const b of content) {
    if (b.type === 'text' && b.text) parts.push({ text: b.text });
    else if ((b.type === 'image' || b.type === 'document') && b.source)
      parts.push({
        inline_data: { mime_type: b.source.media_type, data: b.source.data },
      });
    else if (b.type === 'tool_use' && role === 'assistant' && b.name) {
      // Only the first call of a step carries a signature (parallel calls share it).
      const signature = firstCall
        ? ((b.id && signatures.get(b.id)) ?? GEMINI_SIGNATURE_PLACEHOLDER)
        : undefined;
      firstCall = false;
      parts.push({
        functionCall: { name: b.name, args: b.input ?? {} },
        ...(signature ? { thoughtSignature: signature } : {}),
      });
    } else if (b.type === 'tool_result') {
      const name = (b.tool_use_id && names.get(b.tool_use_id)) || 'tool';
      parts.push({
        functionResponse: { name, response: toolResponse(b) },
      });
    }
  }
  return parts;
}

/** Neutral (Anthropic-shaped) conversation → Gemini `contents`. Empty turns are dropped. */
export function toGeminiContents(params: CreateMessageParams): GeminiContent[] {
  const names = toolNames(params.messages);
  return params.messages
    .map<GeminiContent>((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: toParts(m.role, m.content, names),
    }))
    .filter((c) => c.parts.length > 0);
}

export function toGeminiRequest(
  params: CreateMessageParams,
): Record<string, unknown> {
  return {
    ...(params.system
      ? { systemInstruction: { parts: [{ text: params.system }] } }
      : {}),
    contents: toGeminiContents(params),
    ...(params.tools?.length
      ? {
          tools: [
            {
              functionDeclarations: params.tools.map((t) => ({
                name: t.name,
                description: t.description,
                // Full JSON Schema, so tool schemas need no translation to Gemini's subset.
                parametersJsonSchema: t.input_schema,
              })),
            },
          ],
          toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
        }
      : {}),
    generationConfig: {
      maxOutputTokens: params.maxTokens ?? DEFAULT_MAX_TOKENS,
      temperature: params.temperature ?? 0,
    },
  };
}

export function fromGeminiResponse(data: GeminiResponse): CreateMessageResult {
  const cand = data.candidates?.[0];
  const content: AnthropicContentBlock[] = [];
  let text = '';
  for (const p of cand?.content?.parts ?? []) {
    if (p.thought) continue;
    if (p.functionCall?.name) {
      const id = `gemini_${randomUUID()}`;
      if (p.thoughtSignature) rememberSignature(id, p.thoughtSignature);
      content.push({
        type: 'tool_use',
        id,
        name: p.functionCall.name,
        input: p.functionCall.args ?? {},
      });
    } else if (p.text) text += p.text;
  }
  if (text) content.unshift({ type: 'text', text });
  const hasCall = content.some((b) => b.type === 'tool_use');
  const finish = cand?.finishReason ?? null;
  const blocked = !cand && data.promptFeedback?.blockReason;
  const u = data.usageMetadata ?? {};
  return {
    content,
    stopReason: hasCall
      ? 'tool_use'
      : blocked
        ? 'refusal'
        : finish === 'MAX_TOKENS'
          ? 'max_tokens'
          : finish === 'STOP'
            ? 'end_turn'
            : finish === 'SAFETY' ||
                finish === 'PROHIBITED_CONTENT' ||
                finish === 'BLOCKLIST'
              ? 'refusal'
              : finish,
    inputTokens: u.promptTokenCount ?? 0,
    // Gemini bills thinking tokens as output; count them so cost logging stays honest.
    outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
    cachedInputTokens: u.cachedContentTokenCount ?? 0,
  };
}

/**
 * Gemini `generateContent` — the spec §4 vision service (images and PDFs read natively) and,
 * with `AI_TEXT_PROVIDER=gemini`, every text tier, including tool use (function calling).
 */
export const googleProvider: ModelProviderAdapter = {
  async create(call: ProviderCall): Promise<CreateMessageResult> {
    const res = await axios.post<GeminiResponse>(
      `${API_BASE}/${encodeURIComponent(call.model)}:generateContent`,
      toGeminiRequest(call.params),
      {
        headers: {
          'x-goog-api-key': call.apiKey,
          'content-type': 'application/json',
        },
        timeout: call.timeoutMs,
      },
    );
    return fromGeminiResponse(res.data);
  },
};
