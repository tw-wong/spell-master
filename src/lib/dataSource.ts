export type RawWord = { text: string; sentence?: string; difficulty?: "easy" | "medium" | "hard" };
export type RawDictation = { text: string; focus?: string };
export type RawWeek = { week: number; title?: string; words?: RawWord[]; dictation?: RawDictation[] };
export type RawSpellingData = { version: number; year?: number; startDate?: string; weeks: RawWeek[] };

export const DATA_URL =
  process.env.EXPO_PUBLIC_SPELLING_DATA_URL ??
  "https://raw.githubusercontent.com/tw-wong/spell-master/main/data/spelling-data.json";

export async function fetchSpellingData(url: string = DATA_URL): Promise<RawSpellingData> {
  // A brief pause so the loading screen is seen before the app appears. Skipped under jest.
  if (!process.env.JEST_WORKER_ID) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!json || !Array.isArray(json.weeks) || json.weeks.length === 0) {
    throw new Error("Invalid data: missing weeks");
  }
  return json as RawSpellingData;
}
