import assert from "node:assert/strict";
import { test } from "node:test";
import { drawOverview, escape } from "../src/lib/overview-image.ts";
import { at, event, state } from "./fixtures.ts";

const options = { now: at(0, 10), appearance: "dark" as const, serviceIcon: (name: string) => `data:${name}` };

test("the overview shows the timeline, the next meeting and what follows, without the ones that are over", () => {
  const events = [
    event("Breakfast", at(0, 8), at(0, 9), { isPast: true, day: "TODAY" }),
    event("Standup", at(0, 10), at(0, 11), { day: "TODAY", meetingUrl: "https://x", serviceIcon: "zoom_icon" }),
    event("Review", at(1, 9), at(1, 10), { day: "TOMORROW" }),
  ];
  const svg = drawOverview(state(events, "Standup"), options);
  const rows = svg.slice(svg.indexOf("CURRENT MEETING"));
  assert.match(rows, /Standup.*Standup.*TOMORROW.*Review/s);
  assert.doesNotMatch(rows, /Breakfast/);
  assert.match(svg, /href="data:zoom_icon"/);
  const withPast = drawOverview(state(events, "Standup"), { ...options, showPast: true });
  assert.match(withPast.slice(withPast.indexOf("CURRENT MEETING")), /Breakfast.*Standup/s);
});

test("titles cannot break the picture", () => {
  assert.equal(escape('<b> & "x"\u0000\u000b ✨'), "&lt;b&gt; &amp; &quot;x&quot; ✨");
  const odd = event("odd", at(0, 9), at(0, 12), { title: "</text><script>", color: 'red"/>' });
  const svg = drawOverview(state([odd], "odd"), options);
  assert.doesNotMatch(svg, /<script|red"/);
});

test("the overview says why there is nothing to show", () => {
  const widget = { header: "SIGN-IN EXPIRED", title: "Sign in", details: "Not loading" };
  const svg = drawOverview({ ...state([]), isSignInExpired: true, widget } as never, options);
  assert.match(svg, /SIGN-IN EXPIRED.*Sign in.*Not loading/s);
});
