import { describe, expect, it } from "vitest";
import { isVerifiedPlatformAdmin } from "@/server/billing/platform-admin";

const configured = "owner@example.com, admin@example.com ";

describe("platform admin allowlist", () => {
  it("allows verified emails in the deployment list", () => {
    expect(
      isVerifiedPlatformAdmin(
        { userEmail: " Admin@Example.com ", emailVerified: true },
        configured,
      ),
    ).toBe(true);
  });

  it("requires verification even for a configured email", () => {
    expect(
      isVerifiedPlatformAdmin(
        { userEmail: "admin@example.com", emailVerified: false },
        configured,
      ),
    ).toBe(false);
  });

  it("allows only the designated admin when one is configured", () => {
    expect(
      isVerifiedPlatformAdmin(
        { userEmail: "new-admin@example.com", emailVerified: true },
        configured,
        " New-Admin@example.com ",
      ),
    ).toBe(true);
    expect(
      isVerifiedPlatformAdmin(
        { userEmail: "owner@example.com", emailVerified: true },
        configured,
        "new-admin@example.com",
      ),
    ).toBe(false);
    expect(
      isVerifiedPlatformAdmin(
        { userEmail: "new-admin@example.com", emailVerified: false },
        configured,
        "new-admin@example.com",
      ),
    ).toBe(false);
  });

  it("rejects a multi-email value for the single admin override", () => {
    expect(
      isVerifiedPlatformAdmin(
        { userEmail: "owner@example.com", emailVerified: true },
        configured,
        "owner@example.com, new-admin@example.com",
      ),
    ).toBe(false);
  });

  it("denies other accounts and deployments without a list", () => {
    expect(
      isVerifiedPlatformAdmin(
        { userEmail: "other@example.com", emailVerified: true },
        configured,
      ),
    ).toBe(false);
    expect(
      isVerifiedPlatformAdmin(
        { userEmail: "admin@example.com", emailVerified: true },
        undefined,
      ),
    ).toBe(false);
  });
});
