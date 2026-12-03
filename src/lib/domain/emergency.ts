// Emergency check for symptom text. Pure function, no framework imports, no side effects.
// It only looks for warning phrases. It does not diagnose or advise.

export interface EmergencyCheckResult {
  flagged: boolean;
  matchedPhrases: string[];
}

export const EMERGENCY_CATEGORIES = [
  "chest pain",
  "trouble breathing",
  "heavy bleeding",
  "signs of stroke",
  "self-harm",
] as const;

export type EmergencyCategory = (typeof EMERGENCY_CATEGORIES)[number];

// Phrases are stored in lower case. Matching is a case-insensitive substring test.
export const EMERGENCY_PHRASES_BY_CATEGORY: Record<EmergencyCategory, readonly string[]> = {
  "chest pain": [
    "chest pain",
    "pain in my chest",
    "chest tightness",
    "tight chest",
    "crushing chest",
  ],
  "trouble breathing": [
    "trouble breathing",
    "difficulty breathing",
    "can't breathe",
    "cannot breathe",
    "short of breath",
  ],
  "heavy bleeding": [
    "heavy bleeding",
    "bleeding heavily",
    "won't stop bleeding",
    "bleeding a lot",
    "losing a lot of blood",
  ],
  "signs of stroke": [
    "face drooping",
    "slurred speech",
    "sudden weakness on one side",
    "arm weakness",
    "sudden numbness in my face",
  ],
  "self-harm": [
    "kill myself",
    "end my life",
    "suicidal",
    "want to die",
    "harm myself",
  ],
};

export const EMERGENCY_PHRASES: readonly string[] = Object.values(
  EMERGENCY_PHRASES_BY_CATEGORY,
).flat();

// Treat curly apostrophes as straight ones so "can’t breathe" still matches.
function normalise(text: string): string {
  return text.toLowerCase().replace(/[\u2018\u2019]/g, "'");
}

export function checkForEmergency(symptomText: string): EmergencyCheckResult {
  const text = normalise(symptomText);
  const matchedPhrases = EMERGENCY_PHRASES.filter((phrase) => text.includes(phrase));
  return { flagged: matchedPhrases.length > 0, matchedPhrases };
}
