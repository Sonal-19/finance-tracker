import { describe, expect, test } from "bun:test";

import { agentAction, agentNeedsClientId, mayAgent } from "./agent-rules";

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
