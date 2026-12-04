import { Sparkles } from "lucide-react";

import { isAiConfigured, summariseNote } from "@/lib/ai";

/**
 * Plain-language recap of the doctor's note. Runs on the server only, can
 * take up to 15 seconds, and is wrapped in Suspense by the caller. It
 * renders nothing when AI is not set up or the call returns null. The text
 * is not stored, logged or put in a URL.
 */
export async function NoteRecap({ note }: { note: string }) {
  if (!isAiConfigured()) return null;

  const recap = await summariseNote(note);
  if (!recap) return null;

  return (
    <section
      aria-label="AI summary"
      className="mt-4 rounded-input border border-divider bg-surface-subtle p-3"
    >
      <h4 className="flex items-center gap-1.5 text-sm font-semibold leading-[22px] text-brand-800">
        <Sparkles aria-hidden="true" className="size-4" strokeWidth={1.5} />
        AI summary
      </h4>
      <p className="mt-1 whitespace-pre-line break-words text-sm leading-[22px] text-ink">
        {recap}
      </p>
      <p className="mt-2 text-body-xs leading-[19px] text-ink-muted">
        Your doctor&apos;s notes are the record of truth.
      </p>
    </section>
  );
}
