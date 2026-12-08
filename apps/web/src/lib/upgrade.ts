import { create } from 'zustand';
import type { ApiError } from './api';

export interface UpgradeReason {
  code: string;
  limit: number | null;
  used: number | null;
}

interface UpgradeState {
  reason: UpgradeReason | null;
  show: (err: ApiError) => void;
  close: () => void;
}

export const useUpgrade = create<UpgradeState>()((set) => ({
  reason: null,
  show: (err) => {
    set({
      reason: {
        code: err.code ?? 'PLAN_LIMIT',
        limit: err.body.limit ?? null,
        used: err.body.used ?? null,
      },
    });
  },
  close: () => {
    set({ reason: null });
  },
}));
