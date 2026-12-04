import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { passesOutputCheck } from "./output-check";
import {
  NOTE_SYSTEM_PROMPT,
  SYMPTOMS_SYSTEM_PROMPT,
  wrapUserText,
} from "./prompts";

/**
 * The only module that imports @anthropic-ai/sdk. ANTHROPIC_API_KEY is read
 * here and nowhere else. Every function returns null instead of throwing.
 *
 * Symptom text, notes and summaries are never logged and never placed in an
 * error message. Failures are swallowed and reported as null only.
 */

export const AI_MODEL = "claude-haiku-5-5";
export const AI_TIMEOUT_MS = 15_000;
const MAX_TOKENS = 500;

/** The small part of the SDK that this module uses. Tests can supply a fake. */
export interface AiClient {
  messages: {
    create(
      params: {
        model: string;
        max_tokens: number;
        system: string;
        messages: { role: "user"; content: string }[];
      },
      options?: { signal?: AbortSignal; timeout?: number; maxRetries?: number },
    ): Promise<{ content: ReadonlyArray<{ type: string; text?: string }> }>;
  };
}

export interface AiDeps {
  /** Replaces the real SDK client. Used by tests. */
  createClient?: (apiKey: string) => AiClient;
  /** Replaces the key lookup. Used by tests. */
  getApiKey?: () => string | undefined;
}

function defaultCreateClient(apiKey: string): AiClient {
  return new Anthropic({ apiKey, maxRetries: 0, timeout: AI_TIMEOUT_MS }) as unknown as AiClient;
}

function readKey(deps?: AiDeps): string {
  const raw = deps?.getApiKey ? deps.getApiKey() : process.env.ANTHROPIC_API_KEY;
  return (raw ?? "").trim();
}

/** True only when ANTHROPIC_API_KEY is set and not empty. Makes no call. */
export function isAiConfigured(deps?: AiDeps): boolean {
  return readKey(deps).length > 0;
}

async function runSummary(
  system: string,
  inputText: string,
  deps?: AiDeps,
): Promise<string | null> {
  try {
    const apiKey = readKey(deps);
    if (apiKey.length === 0) return null;
    if (typeof inputText !== "string" || inputText.trim().length === 0) return null;

    const client = (deps?.createClient ?? defaultCreateClient)(apiKey);
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    // The race guarantees a null result at 15 seconds even if a client
    // ignores the abort signal.
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve(null);
      }, AI_TIMEOUT_MS);
    });

    const request = client.messages
      .create(
        {
          model: AI_MODEL,
          max_tokens: MAX_TOKENS,
          system,
          messages: [{ role: "user", content: wrapUserText(inputText) }],
        },
        { signal: controller.signal, timeout: AI_TIMEOUT_MS, maxRetries: 0 },
      )
      .catch(() => null);

    const response = await Promise.race([request, timeout]);
    if (timer) clearTimeout(timer);
    if (!response) return null;

    const text = response.content
      .filter((block) => block.type === "text" && typeof block.text === "string")
      .map((block) => block.text as string)
      .join("\n")
      .trim();

    if (!passesOutputCheck(text, inputText)) return null;
    return text;
  } catch {
    return null;
  }
}

/** Structured pre-visit summary of a patient's symptom text, for the doctor. */
export function summariseSymptoms(
  symptomText: string,
  deps?: AiDeps,
): Promise<string | null> {
  return runSummary(SYMPTOMS_SYSTEM_PROMPT, symptomText, deps);
}

/** Plain-language recap of a doctor's note, for the patient. */
export function summariseNote(
  noteText: string,
  deps?: AiDeps,
): Promise<string | null> {
  return runSummary(NOTE_SYSTEM_PROMPT, noteText, deps);
}
