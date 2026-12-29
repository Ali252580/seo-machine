// Insert only. Existing balances and their opening snapshots must never be reset on sync.
const initialCredits = 1000;
export const standardOpening = {
  creditBalance: initialCredits,
  openingCredits: initialCredits,
};
