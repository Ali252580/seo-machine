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

  it("includes supplemental admins and preserves the primary list", () => {
    for (const userEmail of ["owner@example.com", "new-admin@example.com"]) {
      expect(
        isVerifiedPlatformAdmin(
          { userEmail, emailVerified: true },
          configured,
          "new-admin@example.com",
        ),
      ).toBe(true);
    }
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
