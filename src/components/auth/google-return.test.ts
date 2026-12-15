import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  clear() {
    this.data.clear();
  }
}

const store = new MemoryStorage();
(globalThis as unknown as { window: unknown }).window = { sessionStorage: store };

const {
  safeNext,
  googleProblemFrom,
  googleErrorInAddress,
  rememberTrip,
  pendingGoogleReturn,
  finishGoogleReturn,
  leaveGoogleProblem,
  takeGoogleProblem,
} = await import("./google-return.ts");

beforeEach(() => store.clear());

test("only paths on this site are followed after Google", () => {
  assert.equal(safeNext("/books?x=1"), "/books?x=1");
  assert.equal(safeNext(undefined), "/learn");
  assert.equal(safeNext("https://evil.example/"), "/learn");
  assert.equal(safeNext("//evil.example/"), "/learn");
  assert.equal(safeNext("/\\evil.example/"), "/learn");
});

test("a trip to Google remembers where to go, once", () => {
  rememberTrip("/books");
  assert.equal(pendingGoogleReturn(), "/books");
  finishGoogleReturn();
  assert.equal(pendingGoogleReturn(), null);
});

test("an old trip is forgotten and the old key is never followed", () => {
  store.setItem("rita-auth-next", "/admin");
  assert.equal(pendingGoogleReturn(), null);
  assert.equal(store.getItem("rita-auth-next"), null);
  store.setItem(
    "uzywa-google-return",
    JSON.stringify({ next: "/books", at: Date.now() - 3600_000 }),
  );
  assert.equal(pendingGoogleReturn(), null);
  store.setItem("uzywa-google-return", "{not json");
  assert.equal(pendingGoogleReturn(), null);
});

test("problems are named in plain words and read once", () => {
  assert.equal(googleProblemFrom(new Error("Sign in was cancelled")), "cancelled");
  assert.equal(googleProblemFrom("access_denied"), "cancelled");
  assert.equal(googleProblemFrom(new Error("Popup was blocked")), "popup");
  assert.equal(
    googleProblemFrom(new Error("This flow is not supported in Preview mode.")),
    "preview",
  );
  assert.equal(googleProblemFrom(new Error("Failed to fetch")), "offline");
  assert.equal(googleProblemFrom(new Error("State is invalid")), "failed");
  leaveGoogleProblem("popup");
  assert.equal(takeGoogleProblem(), "popup");
  assert.equal(takeGoogleProblem(), null);
  store.setItem("uzywa-google-problem", "<script>");
  assert.equal(takeGoogleProblem(), null);
});

test("an error in the return address is found in the query or the hash", () => {
  assert.equal(googleErrorInAddress({ search: "?error=access_denied", hash: "" }), "access_denied");
  assert.equal(
    googleErrorInAddress({ search: "", hash: "#error=server_error&error_description=Oops" }),
    "Oops",
  );
  assert.equal(googleErrorInAddress({ search: "?next=/x", hash: "#access_token=a" }), null);
});
