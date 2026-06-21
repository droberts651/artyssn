import { create } from 'zustand';

// Ref-counted lock: multiple components can independently hold a lock.
// The SW update is only deferred while lockCount > 0.
type UpdateGuardStore = {
  lockCount: number;
  addLock: () => void;
  removeLock: () => void;
};

export const useUpdateGuardStore = create<UpdateGuardStore>()((set) => ({
  lockCount: 0,
  addLock: () => set(s => ({ lockCount: s.lockCount + 1 })),
  removeLock: () => set(s => ({ lockCount: Math.max(0, s.lockCount - 1) })),
}));
