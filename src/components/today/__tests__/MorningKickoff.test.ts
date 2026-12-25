import { describe, expect, it } from 'vitest';
import { computeSuggestedRemainingBudget } from '@/components/today/MorningKickoffCard';

describe('computeSuggestedRemainingBudget', () => {
  it('returns null early in the morning before 1 hour has elapsed', () => {
    const now = new Date(2026, 11, 25, 9, 30);
    expect(computeSuggestedRemainingBudget(now, 9, 21, 360, 360)).toBeNull();
  });

  it('suggests a proportionally reduced 30m-rounded budget when starting mid-day', () => {
    // Daytime 09:00-21:00 (12h). At 15:00, 6h remain (50%), so 6h default budget -> 3h (180m)
    const now = new Date(2026, 11, 25, 15, 0);
    const suggestion = computeSuggestedRemainingBudget(now, 9, 21, 360, 360);
    expect(suggestion).not.toBeNull();
    expect(suggestion?.suggestedBudget).toBe(180);
    expect(suggestion?.remainingDayMinutes).toBe(360);
    expect(suggestion?.elapsedPercent).toBe(50);
  });

  it('returns null if user already lowered budget below or equal to suggestion', () => {
    const now = new Date(2026, 11, 25, 15, 0);
    expect(computeSuggestedRemainingBudget(now, 9, 21, 180, 360)).toBeNull();
  });

  it('returns null after daytime end hour', () => {
    const now = new Date(2026, 11, 25, 21, 30);
    expect(computeSuggestedRemainingBudget(now, 9, 21, 360, 360)).toBeNull();
  });
});
