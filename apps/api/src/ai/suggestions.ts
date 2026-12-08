import { AI_MAX_SUGGESTIONS, aiSuggestionSchema, type AiSuggestion } from '@taskforge/shared';
import { SUGGESTION_FENCE } from './prompt.js';

const FENCE = new RegExp('```' + SUGGESTION_FENCE + '\\s*\\n([\\s\\S]*?)\\n?```', 'g');

/** Extracts validated suggestions and returns the reply text without the machine-readable blocks. */
export function extractSuggestions(reply: string): { text: string; suggestions: AiSuggestion[] } {
  const suggestions: AiSuggestion[] = [];
  const text = reply
    .replace(FENCE, (_, json: string) => {
      try {
        const parsed = aiSuggestionSchema.safeParse(JSON.parse(json));
        if (
          parsed.success &&
          suggestions.length < AI_MAX_SUGGESTIONS &&
          !suggestions.some((s) => s.kind === parsed.data.kind)
        )
          suggestions.push(parsed.data);
      } catch {
        // Invalid JSON from the model is dropped; the prose answer still stands.
      }
      return '';
    })
    .trim();
  return { text, suggestions };
}
