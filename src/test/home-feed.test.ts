import { describe, expect, it } from "vitest";
import { feedCardMeta, mergeHomeFeed } from "@/lib/home-feed";

const l = (id: string, extra: Record<string, unknown> = {}) => ({ id, ...extra });

describe("mergeHomeFeed", () => {
  it("keeps promoted listings first, then trending, new and regular", () => {
    const feed = mergeHomeFeed([l("p1"), l("p2")], [l("t1")], [l("n1")], [l("r1")]);
    expect(feed.map((x) => x.id)).toEqual(["p1", "p2", "t1", "n1", "r1"]);
  });

  it("shows a listing once, in its highest-priority place, with its promoted flag", () => {
    const feed = mergeHomeFeed(
      [l("a", { is_promoted: true })],
      [l("b"), l("a")],
      [l("b"), l("c")],
      [l("c"), l("a"), l("d")],
    );
    expect(feed.map((x) => x.id)).toEqual(["a", "b", "c", "d"]);
    expect(feed[0]).toMatchObject({ is_promoted: true });
  });
});

describe("feedCardMeta", () => {
  it("shows size and price", () => {
    expect(feedCardMeta("L", 45)).toBe("L · 45 €");
    expect(feedCardMeta("42", 40)).toBe("42 · 40 €");
  });
  it("shows only the price when there is no size", () => {
    expect(feedCardMeta("", 35)).toBe("35 €");
    expect(feedCardMeta("  ", 35)).toBe("35 €");
    expect(feedCardMeta(null, 35)).toBe("35 €");
  });
});
