import { describe, expect, it } from "vitest";

import { buildUrl, normalizeBaseUrl } from "@/lib/proxy/config";

describe("proxy connection URL", () => {
  it("accepts the same base URL developers give their SDK", () => {
    expect(normalizeBaseUrl(" http://localhost:8080/v1/ ")).toBe("http://localhost:8080");
    expect(normalizeBaseUrl("localhost:8080")).toBe("http://localhost:8080");
    expect(normalizeBaseUrl("")).toBe("");
  });

  it("builds dashboard endpoints with query parameters", () => {
    expect(buildUrl("http://localhost:8080/", "/api/stats", { range: "24h" })).toBe(
      "http://localhost:8080/api/stats?range=24h",
    );
    expect(buildUrl("https://proxy.example.com", "health")).toBe(
      "https://proxy.example.com/health",
    );
  });
});
