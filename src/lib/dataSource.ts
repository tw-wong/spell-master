export type RawWord = { text: string; pinyin?: string; sentence?: string; difficulty?: "easy" | "medium" | "hard" };
export type RawDictation = { text: string; focus?: string };
export type RawWeek = { week: number; title?: string; words?: RawWord[]; dictation?: RawDictation[] };
export type RawLanguage = { id: string; label?: string; native: string; locale?: string; weekLabel?: string; weeks: RawWeek[] };
export type RawSpellingData = { version: number; year?: number; startDate?: string; languages: RawLanguage[] };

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
  if (!json || !Array.isArray(json.languages) || json.languages.length === 0) {
    throw new Error("Invalid data: missing languages");
  }
  return json as RawSpellingData;
}
