import type { RichTextNode } from '@taskforge/shared';
import { create } from 'zustand';

/** Hands an AI-written resolution draft to the resolution form for review. */
interface DraftState {
  drafts: Record<string, RichTextNode>;
  setDraft: (taskId: string, doc: RichTextNode) => void;
  take: (taskId: string) => RichTextNode | undefined;
}

export const useResolutionDraft = create<DraftState>()((set, get) => ({
  drafts: {},
  setDraft: (taskId, doc) => {
    set((s) => ({ drafts: { ...s.drafts, [taskId]: doc } }));
  },
  take: (taskId) => {
    const doc = get().drafts[taskId];
    if (doc) {
      set((s) => {
        const rest = { ...s.drafts };
        Reflect.deleteProperty(rest, taskId);
        return { drafts: rest };
      });
    }
    return doc;
  },
}));
