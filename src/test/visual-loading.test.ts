import { afterEach, describe, expect, it, vi } from "vitest";
import { scheduleLoadingFeedback } from "@/hooks/useDelayedPending";

afterEach(() => vi.useRealTimers());
describe("visual feedback only", () => {
  it("shows feedback at 300ms, not before", () => {
    vi.useFakeTimers();
    const show = vi.fn();
    scheduleLoadingFeedback(show);
    vi.advanceTimersByTime(299);
    expect(show).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(show).toHaveBeenCalledTimes(1);
  });
  it("fast results cancel feedback entirely", () => {
    vi.useFakeTimers();
    const show = vi.fn();
    const cancel = scheduleLoadingFeedback(show);
    vi.advanceTimersByTime(100);
    cancel();
    vi.advanceTimersByTime(1000);
    expect(show).not.toHaveBeenCalled();
  });
  it("a changed request cancels the previous timer and gets its own delay", () => {
    vi.useFakeTimers();
    const old = vi.fn(), next = vi.fn();
    const cancel = scheduleLoadingFeedback(old);
    vi.advanceTimersByTime(200);
    cancel();
    scheduleLoadingFeedback(next);
    vi.advanceTimersByTime(299);
    expect(old).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
