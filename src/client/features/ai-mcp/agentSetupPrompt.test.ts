import { describe, expect, it } from "vitest";
import { agentUpdatePrompt, getAgentSetupPrompt } from "./agentSetupPrompt";

describe("agent setup prompt", () => {
  it("provides the website update prompt and preserves existing connections", () => {
    expect(agentUpdatePrompt).toContain(
      "Preserve the existing OpenSEO MCP endpoint",
    );
    expect(agentUpdatePrompt).toContain("plugins/openseo/skills");
  });

  it("connects to the supplied instance without pointing at another hosted service", () => {
    const prompt = getAgentSetupPrompt("https://seo.example.com/new-path");
    expect(prompt).toContain("https://seo.example.com/mcp");
    expect(prompt).toContain("https://seo.example.com/settings");
    expect(prompt).toContain("whoami and list_projects");
    expect(prompt).not.toContain("app.openseo.so");
    expect(prompt).not.toContain("seo-machine-api-lyart.vercel.app");
  });
});
