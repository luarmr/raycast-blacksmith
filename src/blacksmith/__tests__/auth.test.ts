import { describe, expect, it } from "vitest";
import { parseAuthStatus } from "../schemas/auth";

describe("parseAuthStatus", () => {
  it("parses the plain-text `auth status` listing", () => {
    const status = parseAuthStatus("Authenticated organizations:\n  * example-org (current)\n");
    expect(status).toEqual({
      authenticated: true,
      organizations: [{ slug: "example-org", name: "example-org" }],
    });
  });

  it("ignores the detail lines `auth whoami` adds", () => {
    const status = parseAuthStatus(
      "Authenticated organizations:\n\n  * example-org (current)\n    Authenticated 11 minutes ago\n",
    );
    expect(status.organizations).toEqual([{ slug: "example-org", name: "example-org" }]);
  });

  it("lists every organization once", () => {
    const status = parseAuthStatus(
      "Authenticated organizations:\n  * example-org (current)\n  * acme-org\n  * example-org\n",
    );
    expect(status.organizations.map((org) => org.slug)).toEqual(["example-org", "acme-org"]);
  });

  it("treats a logged-out message as unauthenticated", () => {
    expect(parseAuthStatus("Not authenticated. Run 'blacksmith auth login'.")).toEqual({
      authenticated: false,
      organizations: [],
    });
    expect(parseAuthStatus("No authenticated organizations")).toEqual({
      authenticated: false,
      organizations: [],
    });
  });

  it("reports unauthenticated when nothing is listed", () => {
    expect(parseAuthStatus("Authenticated organizations:")).toEqual({ authenticated: false, organizations: [] });
    expect(parseAuthStatus("")).toEqual({ authenticated: false, organizations: [] });
  });

  it("still accepts a JSON payload", () => {
    const status = parseAuthStatus(
      JSON.stringify({ authenticated: true, organizations: [{ slug: "acme", name: "Acme Inc" }] }),
    );
    expect(status).toEqual({ authenticated: true, organizations: [{ slug: "acme", name: "Acme Inc" }] });
  });
});
