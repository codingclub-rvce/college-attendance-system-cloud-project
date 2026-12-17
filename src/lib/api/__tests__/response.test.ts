import { describe, it, expect } from "vitest";
import { generateRequestId, apiSuccess, apiError, NO_STORE_HEADERS } from "@/lib/api/response";

describe("API Response Utilities", () => {
  it("generates a non-empty request ID", () => {
    const id = generateRequestId();
    expect(id).toBeDefined();
    expect(typeof id).toBe("string");
    expect(id.length).toBeGreaterThan(0);
  });

  it("formats success response with envelope and headers", async () => {
    const data = { hello: "world" };
    const res = apiSuccess(data);

    expect(res.status).toBe(200);
    const requestId = res.headers.get("x-request-id");
    expect(requestId).toBeTruthy();
    expect(res.headers.get("Cache-Control")).toBe(NO_STORE_HEADERS["Cache-Control"]);

    const json = await res.json();
    expect(json).toEqual({
      data: { hello: "world" },
      requestId,
    });
  });

  it("formats error response with envelope and headers", async () => {
    const res = apiError(
      {
        code: "INVALID_REQUEST",
        message: "Missing parameter",
        fields: [{ path: "id", code: "REQUIRED" }],
      },
      400,
    );

    expect(res.status).toBe(400);
    const requestId = res.headers.get("x-request-id");
    expect(requestId).toBeTruthy();

    const json = await res.json();
    expect(json).toEqual({
      error: {
        code: "INVALID_REQUEST",
        message: "Missing parameter",
        fields: [{ path: "id", code: "REQUIRED" }],
      },
      requestId,
    });
  });

  it("does not allow extra headers to replace the generated request ID", () => {
    const res = apiError({ code: "INTERNAL_ERROR", message: "Try again later" }, 500, {
      "x-request-id": "attacker-controlled",
    });

    expect(res.headers.get("x-request-id")).not.toBe("attacker-controlled");
  });
});
