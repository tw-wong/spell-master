import { fetchSpellingData } from "./dataSource";

function mockFetch(impl: () => Partial<Response> & { json: () => any }) {
  (global as any).fetch = jest.fn().mockResolvedValue(impl());
}

const OK = { version: 2, languages: [{ id: "en", native: "English", weeks: [{ week: 1, words: [{ text: "a" }] }] }] };

test("resolves parsed data on ok response", async () => {
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.resolve(OK) }));
  await expect(fetchSpellingData("http://x")).resolves.toEqual(OK);
});

test("throws on non-ok response", async () => {
  mockFetch(() => ({ ok: false, status: 500, json: () => Promise.resolve({}) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow("HTTP 500");
});

test("throws on missing languages", async () => {
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.resolve({ version: 2, languages: [] }) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow(/languages/i);
});

test("throws on invalid json", async () => {
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.reject(new Error("bad json")) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow();
});
