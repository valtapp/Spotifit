import http from "node:http";
import { describe, expect, it } from "vitest";
import { isAuthCallbackUrl, startAuthLoopback } from "./auth-loopback";

function get(url: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    http
      .get(url, (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => (body += chunk));
        response.on("end", () =>
          resolve({ status: response.statusCode ?? 0, body }),
        );
      })
      .on("error", reject);
  });
}

describe("isAuthCallbackUrl", () => {
  it("accepts the deep link and the local server address", () => {
    expect(isAuthCallbackUrl("spotifit://auth-callback?code=abc")).toBe(true);
    expect(
      isAuthCallbackUrl("http://127.0.0.1:53682/callback?code=abc&state=s"),
    ).toBe(true);
  });

  it("rejects other schemes, hosts and paths", () => {
    expect(isAuthCallbackUrl("http://127.0.0.1:53682/other?code=abc")).toBe(
      false,
    );
    expect(isAuthCallbackUrl("http://evil.example/callback?code=abc")).toBe(
      false,
    );
    expect(isAuthCallbackUrl("liner://track?id=RGdkabupfPI")).toBe(false);
    expect(isAuthCallbackUrl("not a url")).toBe(false);
  });
});

describe("startAuthLoopback", () => {
  it("answers the callback page and delivers the code once", async () => {
    const seen: string[] = [];
    const loopback = await startAuthLoopback((url) => seen.push(url));
    expect(loopback.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/callback$/);

    const response = await get(`${loopback.url}?code=the-code&state=s1`);
    expect(response.status).toBe(200);
    expect(response.body).toContain("Spotifit");

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(seen).toHaveLength(1);
    expect(new URL(seen[0]!).searchParams.get("code")).toBe("the-code");
    await loopback.close();
  });

  it("reports an error from the provider without a code", async () => {
    const seen: string[] = [];
    const loopback = await startAuthLoopback((url) => seen.push(url));
    const response = await get(
      `${loopback.url}?error=access_denied&error_description=cancelled`,
    );
    expect(response.status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(seen).toHaveLength(1);
    expect(new URL(seen[0]!).searchParams.get("error")).toBe("access_denied");
    await loopback.close();
  });

  it("ignores other paths and closes itself after the idle limit", async () => {
    const seen: string[] = [];
    const loopback = await startAuthLoopback((url) => seen.push(url), 60);
    const missing = await get(`http://127.0.0.1:${loopback.port}/favicon.ico`);
    expect(missing.status).toBe(404);
    expect(seen).toHaveLength(0);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await expect(get(loopback.url)).rejects.toThrow();
    await loopback.close();
  });
});
