import { describe, expect, it } from "vitest";
import { callbackCode, callbackError, isAuthCallbackUrl } from "./callback";

describe("auth callback URLs", () => {
  it("reads the code from the deep link and from the local server", () => {
    expect(callbackCode("spotifit://auth-callback?code=abc&state=s")).toBe(
      "abc",
    );
    expect(
      callbackCode("http://127.0.0.1:53682/callback?code=xyz&state=s"),
    ).toBe("xyz");
  });

  it("accepts only the two return addresses", () => {
    expect(isAuthCallbackUrl("spotifit://auth-callback?code=abc")).toBe(true);
    expect(
      isAuthCallbackUrl("http://127.0.0.1:53682/callback?code=abc"),
    ).toBe(true);
    expect(isAuthCallbackUrl("http://127.0.0.1:53682/other?code=abc")).toBe(
      false,
    );
    expect(isAuthCallbackUrl("https://valtapp.github.io/?code=abc")).toBe(
      false,
    );
    expect(callbackCode("http://evil.example/callback?code=abc")).toBeNull();
  });

  it("surfaces the provider error when no code came back", () => {
    expect(
      callbackError(
        "http://127.0.0.1:53682/callback?error=access_denied&error_description=User%20cancelled",
      ),
    ).toBe("User cancelled");
    expect(callbackError("spotifit://auth-callback?code=abc")).toBeNull();
  });
});
