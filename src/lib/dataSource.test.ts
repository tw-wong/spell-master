import { fetchSpellingData } from "./dataSource";

function mockFetch(impl: () => Partial<Response> & { json: () => any }) {
  (global as any).fetch = jest.fn().mockResolvedValue(impl());
}

test("resolves parsed data on ok response", async () => {
  const data = { version: 1, weeks: [{ week: 1, words: [{ text: "a" }] }] };
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.resolve(data) }));
  await expect(fetchSpellingData("http://x")).resolves.toEqual(data);
});

test("throws on non-ok response", async () => {
  mockFetch(() => ({ ok: false, status: 500, json: () => Promise.resolve({}) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow("HTTP 500");
});

test("throws on missing weeks", async () => {
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.resolve({ version: 1, weeks: [] }) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow(/weeks/i);
});

test("throws on invalid json", async () => {
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.reject(new Error("bad json")) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow();
});
