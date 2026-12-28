import { describe, expect, test } from "bun:test";

import {
  agentAction,
  agentNeedsClientId,
  mayAgent,
  statusOf,
} from "./agent-rules";

describe("agentAction", () => {
  test("sorts money routes by what they do", () => {
    expect(agentAction("GET", "/api/transactions/:id")).toBe("read");
    expect(agentAction("POST", "/api/transactions")).toBe("add");
    expect(agentAction("POST", "/api/transactions/")).toBe("add");
    expect(agentAction("POST", "/api/goals/:id/contributions")).toBe("add");
    expect(agentAction("PUT", "/api/budgets/")).toBe("change");
    expect(agentAction("POST", "/api/accounts/:id/default")).toBe("change");
    expect(agentAction("POST", "/api/people/link")).toBe("change");
    expect(agentAction("DELETE", "/api/categories/:id")).toBe("delete");
  });

  test("closes everything else", () => {
    for (const route of [
      "/api/profile/",
      "/api/profile/change-password",
      "/api/passkeys/register/options",
      "/api/admin/users",
      "/api/agents/:id/approve",
      "/api/chat/ws",
      "/api/shares/",
      "/api/push/native",
      "/api/transactionsx",
      "",
    ])
      for (const method of ["GET", "POST", "DELETE", "WS"])
        expect(agentAction(method, route)).toBeNull();
  });
});

test("access levels", () => {
  expect(mayAgent("read", "add")).toBe(false);
  expect(mayAgent("add", "add")).toBe(true);
  expect(mayAgent("add", "change")).toBe(false);
  expect(mayAgent("add", "delete")).toBe(false);
  expect(mayAgent("ask", "delete")).toBe(true);
});

describe("agentNeedsClientId", () => {
  test("only for creates a retry could repeat", () => {
    expect(agentNeedsClientId("POST", "/api/transactions")).toBe(true);
    expect(agentNeedsClientId("POST", "/api/splits")).toBe(true);
    expect(agentNeedsClientId("POST", "/api/categories")).toBe(false);
    expect(agentNeedsClientId("PATCH", "/api/transactions/:id")).toBe(false);
    expect(agentNeedsClientId("GET", "/api/transactions")).toBe(false);
  });
});

describe("statusOf", () => {
  const day = 86_400_000;
  const base = {
    state: "approved" as const,
    expiresAt: null,
    lastUsedAt: new Date(),
    decidedAt: new Date(),
    createdAt: new Date(),
  };
  test("an approved agent works until its grant ends", () => {
    expect(statusOf(base)).toBe("approved");
    expect(statusOf({ ...base, expiresAt: new Date(Date.now() + day) })).toBe(
      "approved",
    );
    expect(statusOf({ ...base, expiresAt: new Date(Date.now() - 1) })).toBe(
      "ended",
    );
  });
  test("90 days without use ends it", () => {
    const old = new Date(Date.now() - 91 * day);
    expect(statusOf({ ...base, lastUsedAt: old })).toBe("ended");
  });
});

describe("edit level", () => {
  test("changes but never deletes", () => {
    expect(mayAgent("edit", "add")).toBe(true);
    expect(mayAgent("edit", "change")).toBe(true);
    expect(mayAgent("edit", "delete")).toBe(false);
    expect(mayAgent("add", "change")).toBe(false);
  });
});

describe("bank import", () => {
  test("a preview only reads; the import adds", () => {
    expect(agentAction("POST", "/api/transactions/import/preview")).toBe(
      "read",
    );
    expect(agentAction("POST", "/api/transactions/import")).toBe("add");
    expect(agentNeedsClientId("POST", "/api/transactions/import")).toBe(false);
  });
});

describe("panel attachments", () => {
  const cases = [
    ["GET", "/api/attachments", "read"],
    ["GET", "/api/attachments/:id/file", "read"],
    ["GET", "/api/attachments/:id/download", "read"],
    ["POST", "/api/attachments", "add"],
    ["DELETE", "/api/attachments/:id", "delete"],
  ] as const;
  test("view is read, upload is add, remove is delete", () => {
    for (const [m, r, a] of cases) expect(agentAction(m, r)).toBe(a);
  });
  test("each level gets exactly what it should", () => {
    const may = (level: "read" | "add" | "edit" | "ask" | "full") =>
      cases.map(([, , a]) => mayAgent(level, a));
    expect(may("read")).toEqual([true, true, true, false, false]);
    expect(may("add")).toEqual([true, true, true, true, false]);
    expect(may("edit")).toEqual([true, true, true, true, false]);
    expect(may("ask")).toEqual([true, true, true, true, true]);
    expect(may("full")).toEqual([true, true, true, true, true]);
  });
});
