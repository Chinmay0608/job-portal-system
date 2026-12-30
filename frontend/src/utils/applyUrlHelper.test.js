import { describe, expect, it } from "vitest";
import { buildGmailComposeUrl, getEffectiveApplyHref, isMailtoUrl } from "./applyUrlHelper";

describe("applyUrlHelper", () => {
  it("detects mailto links accurately", () => {
    expect(isMailtoUrl("mailto:hr@company.com")).toBe(true);
    expect(isMailtoUrl("MAILTO:careers@startup.in?subject=SDE")).toBe(true);
    expect(isMailtoUrl("https://company.com/careers")).toBe(false);
  });

  it("converts mailto links into Gmail compose URLs with job context", () => {
    const href = buildGmailComposeUrl("mailto:hr@acmelabs.in", {
      title: "Backend Intern",
      company: "Acme Labs",
    });
    const parsed = new URL(href);
    expect(parsed.origin).toBe("https://mail.google.com");
    expect(parsed.pathname).toBe("/mail/");
    expect(parsed.searchParams.get("view")).toBe("cm");
    expect(parsed.searchParams.get("fs")).toBe("1");
    expect(parsed.searchParams.get("to")).toBe("hr@acmelabs.in");
    expect(parsed.searchParams.get("su")).toBe("Application for Backend Intern - Acme Labs");
    expect(parsed.searchParams.get("body")).toContain("Backend Intern");
  });

  it("preserves explicit subject from mailto query and keeps https urls unchanged", () => {
    const mailHref = getEffectiveApplyHref("mailto:jobs@foo.com?subject=Custom%20Subject");
    expect(new URL(mailHref).searchParams.get("su")).toBe("Custom Subject");
    expect(getEffectiveApplyHref("https://jobs.lever.co/foo/123")).toBe(
      "https://jobs.lever.co/foo/123",
    );
  });
});
