import { expect, test } from "bun:test";

import { agentPrompt } from "./agents";

const site = "https://spentowl.com";

test("a prompt with a code redeems it and asks for nothing", () => {
  const text = agentPrompt(site, { code: "OWL-AAAA-BBBB-CCCC" });
  expect(text).toContain(
    `${site}/api/agent/redeem with {"code":"OWL-AAAA-BBBB-CCCC"}`,
  );
  expect(text).not.toContain("/api/agent/requests");
});

test("a prompt without a code asks the user by username", () => {
  const text = agentPrompt(site, { username: "owl" });
  expect(text).toContain(`${site}/api/agent/requests with {"username":"owl"`);
  expect(text).toContain("matchCode");
  expect(text).not.toContain("/api/agent/redeem");
});
