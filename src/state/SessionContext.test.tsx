import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { SessionProvider, useSession } from "./SessionContext";
import { setSpellingData } from "@/data/words";
import type { RawSpellingData } from "@/lib/dataSource";

const DATA: RawSpellingData = {
  version: 2,
  startDate: "2026-01-05",
  languages: [
    { id: "en", native: "English", weeks: [
      { week: 10, title: "Hobbies", words: [{ text: "football" }] },
      { week: 30, dictation: [{ text: "Hi." }] },
    ] },
    { id: "zh", native: "中文", weekLabel: "第 {n} 周", weeks: [
      { week: 10, words: [{ text: "你好" }] },
    ] },
  ],
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let api: any;
function Probe() {
  api = useSession();
  return null;
}

function words() {
  return api.week.words.map((w: { word: string }) => w.word);
}

test("switching language updates the session week — and switching back reverts it", () => {
  // today ~ week 30, which only English has (dictation-only there)
  setSpellingData(DATA, new Date("2026-07-29T00:00:00Z"));
  act(() => {
    TestRenderer.create(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
  });

  expect(api.language).toBe("en");
  expect(words()).toEqual([]); // en week 30 = dictation only

  act(() => api.setLanguage("zh"));
  expect(api.language).toBe("zh");
  expect(words()).toEqual(["你好"]); // clamped to zh's week 10
  expect(api.week.theme).toBe("第 10 周"); // theme localizes to zh

  // The regression: switching back to English must show English content (and theme) again.
  act(() => api.setLanguage("en"));
  expect(api.language).toBe("en");
  expect(words()).toEqual(["football"]); // en week 10
  expect(api.week.theme).toBe("Hobbies"); // NOT the stale "第 10 周"

  // And once more to zh, to be sure it toggles reliably.
  act(() => api.setLanguage("zh"));
  expect(words()).toEqual(["你好"]);
  expect(api.week.theme).toBe("第 10 周");
});
