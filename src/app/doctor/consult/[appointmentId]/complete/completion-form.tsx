"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";

import { completeConsultationAction } from "./actions";

const NOTE_MAX = 5000;
const ITEM_MAX = 200;

interface ItemDraft {
  /** Stable key for the row. Not sent to the server. */
  key: number;
  medicine: string;
  dose: string;
  frequency: string;
  duration: string;
  instructions: string;
}

type ItemField = "medicine" | "dose" | "frequency" | "duration" | "instructions";

const ITEM_FIELDS: { name: ItemField; label: string }[] = [
  { name: "medicine", label: "Medicine" },
  { name: "dose", label: "Dose" },
  { name: "frequency", label: "How often" },
  { name: "duration", label: "How long" },
  { name: "instructions", label: "Instructions" },
];

const inputClass =
  "h-11 w-full rounded-input border border-border px-3 text-base text-ink outline-none placeholder:text-ink-placeholder focus:border-brand-700 disabled:opacity-60";

/**
 * Notes and prescription form. Everything typed stays in component state.
 * It is never put in a URL, a log or the console.
 */
export function CompletionForm({ appointmentId }: { appointmentId: string }) {
  const [noteText, setNoteText] = useState("");
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [nextKey, setNextKey] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    noteText?: string;
    items?: string;
  }>({});
  const [pending, startTransition] = useTransition();

  function addItem() {
    setItems((current) => [
      ...current,
      {
        key: nextKey,
        medicine: "",
        dose: "",
        frequency: "",
        duration: "",
        instructions: "",
      },
    ]);
    setNextKey((k) => k + 1);
  }

  function removeItem(key: number) {
    setItems((current) => current.filter((item) => item.key !== key));
  }

  function updateItem(key: number, field: ItemField, value: string) {
    setItems((current) =>
      current.map((item) =>
        item.key === key ? { ...item, [field]: value } : item,
      ),
    );
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    startTransition(async () => {
      const result = await completeConsultationAction({
        appointmentId,
        noteText,
        items: items.map((item) => ({
          medicine: item.medicine,
          dose: item.dose,
          frequency: item.frequency,
          duration: item.duration,
          instructions: item.instructions,
        })),
      });
      // On success the action redirects, so a result means a failure.
      setError(result.error);
      setFieldErrors(result.fieldErrors ?? {});
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="note-text" className="text-sm font-medium text-ink">
          Consultation notes
        </label>
        <textarea
          id="note-text"
          name="noteText"
          rows={8}
          maxLength={NOTE_MAX}
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          disabled={pending}
          aria-invalid={fieldErrors.noteText ? true : undefined}
          aria-describedby={
            fieldErrors.noteText ? "note-hint note-error" : "note-hint"
          }
          className="rounded-input border border-border px-3 py-2 text-base leading-7 text-ink outline-none placeholder:text-ink-placeholder focus:border-brand-700 disabled:opacity-60"
        />
        <p id="note-hint" className="text-body-xs leading-[19px] text-ink-muted">
          {noteText.length} of {NOTE_MAX} characters. These notes are the
          record of the visit.
        </p>
        {fieldErrors.noteText && (
          <p id="note-error" className="text-sm text-error">
            {fieldErrors.noteText}
          </p>
        )}
      </div>

      <fieldset disabled={pending} className="min-w-0">
        <legend className="text-base font-semibold leading-7 text-ink">
          Prescription (optional)
        </legend>
        <p className="text-sm leading-[22px] text-ink-muted">
          Add one item for each medicine. Leave this empty if there is no
          prescription.
        </p>

        <ul className="mt-4 flex flex-col gap-4">
          {items.map((item, index) => (
            <li
              key={item.key}
              className="rounded-card border border-divider bg-surface-subtle p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium leading-[22px] text-ink">
                  Item {index + 1}
                </p>
                <button
                  type="button"
                  onClick={() => removeItem(item.key)}
                  aria-label={`Remove item ${index + 1}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-error transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800"
                >
                  <Trash2 aria-hidden="true" className="size-4" strokeWidth={1.5} />
                  Remove
                </button>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {ITEM_FIELDS.map(({ name, label }) => {
                  const id = `item-${item.key}-${name}`;
                  return (
                    <div
                      key={name}
                      className={`flex flex-col gap-1 ${
                        name === "instructions" ? "sm:col-span-2" : ""
                      }`}
                    >
                      <label htmlFor={id} className="text-sm text-ink">
                        {label}
                      </label>
                      <input
                        id={id}
                        type="text"
                        maxLength={ITEM_MAX}
                        value={item[name]}
                        onChange={(e) =>
                          updateItem(item.key, name, e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>

        {fieldErrors.items && (
          <p className="mt-3 text-sm text-error">{fieldErrors.items}</p>
        )}

        <button
          type="button"
          onClick={addItem}
          className="mt-4 inline-flex h-[50px] items-center justify-center gap-2 rounded-full border border-brand-800 px-6 text-base font-semibold text-brand-800 transition-colors hover:bg-brand-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800"
        >
          <Plus aria-hidden="true" className="size-5" strokeWidth={1.5} />
          Add item
        </button>
        <p className="mt-2 text-body-xs leading-[19px] text-ink-muted">
          Every field in an item is required, up to {ITEM_MAX} characters each.
        </p>
      </fieldset>

      {error && (
        <p
          role="alert"
          className="rounded-input border border-error bg-surface px-3 py-2 text-sm leading-[22px] text-error"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="h-[50px] w-full rounded-full bg-brand-700 text-base font-semibold text-ink-on-brand transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800 disabled:opacity-60 sm:w-64"
      >
        {pending ? "Saving..." : "Complete consultation"}
      </button>
    </form>
  );
}
