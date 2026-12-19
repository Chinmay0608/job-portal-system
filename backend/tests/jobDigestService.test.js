const { runJobDigest, buildDigestHtml } = require("../services/jobDigestService");
const User = require("../models/user");
const Job = require("../models/job");
const sendEmail = require("../utils/sendEmail");
const companyLogoHelper = require("../utils/companyLogoHelper");

jest.mock("../models/user");
jest.mock("../models/job");
jest.mock("../utils/sendEmail");
jest.mock("../services/jobMatchService", () => ({
  calculateJobMatches: jest.fn().mockResolvedValue([
    {
      _id: "job1",
      title: "Frontend Developer",
      company: "Tech Corp",
      location: "Remote, India",
      salary: "₹12L–₹15L",
      matchPercentage: 85,
    },
  ]),
}));

describe("jobDigestService - Daily Email Alerts Rate Limiting & LinkedIn Style", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(companyLogoHelper, "resolveEmailLogosForJobs").mockImplementation(async (jobs) =>
      jobs.map((job) => ({
        ...job,
        _resolvedEmailLogo: "",
        _logoStatus: "fallback_initial",
      }))
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("buildDigestHtml generates valid LinkedIn-style email markup", () => {
    const html = buildDigestHtml("Alice", [
      {
        title: "Fullstack Engineer",
        company: "Acme Inc",
        location: "Bengaluru",
        salary: "₹15L–₹20L",
        matchPercentage: 90,
      },
    ], "alice@example.com", "Software Engineering");

    expect(html).toContain("Skill");
    expect(html).toContain("Bridge");
    expect(html).toContain("Your job alert for");
    expect(html).toContain("Software Engineering");
    expect(html).toContain("Acme Inc");
    expect(html).toContain("Fullstack Engineer");
    expect(html).toContain("See all jobs");
    expect(html).toContain("Manage alerts");
  });

  test("queries only candidates with lastJobDigestSentAt older than 24 hours (or null)", async () => {
    const mockSave = jest.fn().mockResolvedValue(true);
    const mockCandidates = [
      {
        _id: "cand1",
        name: "Bob",
        email: "bob@example.com",
        skills: ["React", "Node.js"],
        field: "Software Engineering",
        lastJobDigestSentAt: new Date(Date.now() - 25 * 60 * 60 * 1000), // 25 hours ago
        save: mockSave,
      },
    ];

    User.find = jest.fn().mockResolvedValue(mockCandidates);
    Job.find = jest.fn().mockReturnValue({
      limit: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { _id: "j1", title: "Frontend Developer", company: "Tech Corp", createdAt: new Date() },
        ]),
      }),
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([]),
        }),
      }),
    });
    sendEmail.mockResolvedValue({ messageId: "test-msg" });

    const result = await runJobDigest();

    expect(User.find).toHaveBeenCalledWith(
      expect.objectContaining({
        role: "candidate",
        emailNotificationsEnabled: { $ne: false },
        skills: { $exists: true, $ne: [] },
        $or: expect.arrayContaining([
          { lastJobDigestSentAt: { $exists: false } },
          { lastJobDigestSentAt: null },
          expect.objectContaining({
            lastJobDigestSentAt: { $lt: expect.any(Date) },
          }),
        ]),
      })
    );

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(
      "bob@example.com",
      "Frontend Developer at Tech Corp",
      expect.any(String)
    );
    expect(mockSave).toHaveBeenCalled();
    expect(result.emailsSent).toBe(1);
  });

  test("skips candidate if lastJobDigestSentAt was less than 24 hours ago (safety guard)", async () => {
    const mockSave = jest.fn().mockResolvedValue(true);
    const mockCandidates = [
      {
        _id: "cand2",
        name: "Charlie",
        email: "charlie@example.com",
        skills: ["Python"],
        field: "Data Science",
        lastJobDigestSentAt: new Date(Date.now() - 3 * 60 * 60 * 1000), // only 3 hours ago
        save: mockSave,
      },
    ];

    User.find = jest.fn().mockResolvedValue(mockCandidates);
    sendEmail.mockResolvedValue(true);

    const result = await runJobDigest();

    // Must be skipped - strictly max 1 per day
    expect(sendEmail).not.toHaveBeenCalled();
    expect(mockSave).not.toHaveBeenCalled();
    expect(result.emailsSent).toBe(0);
  });

  test("falls back to uppercase first letter avatar when logo is missing or unsafe", () => {
    const html = buildDigestHtml(
      "Chinmay",
      [
        {
          title: "Backend Engineer",
          company: "unknown startup",
          _resolvedEmailLogo: "",
          location: "Remote",
          matchPercentage: 80,
        },
        {
          title: "SVG Test Role",
          company: "(acme) Labs",
          _resolvedEmailLogo: "https://example.com/logo.svg",
          location: "Remote",
          matchPercentage: 78,
        },
        {
          title: "IconHorse Blocked Role",
          company: "Beta Corp",
          _resolvedEmailLogo: "https://icon.horse/icon/beta.com",
          location: "Remote",
          matchPercentage: 76,
        },
        {
          title: "Verified Logo Role",
          company: "Infosys Limited",
          _resolvedEmailLogo: "https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=https://infosys.com",
          location: "Bengaluru",
          matchPercentage: 90,
        },
      ],
      "chinmay@example.com",
      "Software Engineering"
    );

    expect(html).not.toContain("icon.horse");
    expect(html).not.toContain("logo.svg");
    expect(html).toContain(">U</td>");
    expect(html).toContain(">A</td>");
    expect(html).toContain(">B</td>");
    expect(html).toContain('alt="Infosys Limited"');
    expect((html.match(/<img\b/g) || []).length).toBe(1);
  });

  test("verifies logos before sending email in runJobDigest", async () => {
    const mockSave = jest.fn().mockResolvedValue(true);
    User.find = jest.fn().mockResolvedValue([
      {
        _id: "cand3",
        name: "Dev",
        email: "dev@example.com",
        skills: ["Java"],
        field: "Backend",
        lastJobDigestSentAt: null,
        save: mockSave,
      },
    ]);
    Job.find = jest.fn().mockReturnValue({
      limit: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { _id: "j1", title: "Frontend Developer", company: "Tech Corp", createdAt: new Date() },
        ]),
      }),
    });
    sendEmail.mockResolvedValue({ messageId: "ok" });

    await runJobDigest();

    expect(companyLogoHelper.resolveEmailLogosForJobs).toHaveBeenCalledTimes(1);
    const resolveOrder = companyLogoHelper.resolveEmailLogosForJobs.mock.invocationCallOrder[0];
    const sendOrder = sendEmail.mock.invocationCallOrder[0];
    expect(resolveOrder).toBeLessThan(sendOrder);
    expect(sendEmail).toHaveBeenCalledWith(
      "dev@example.com",
      "Frontend Developer at Tech Corp",
      expect.stringContaining(">T</td>")
    );
  });

  test("companyLogoHelper cleans scraper names, converts icon.horse to gstatic, and extracts initials", () => {
    expect(companyLogoHelper.cleanCompanyNameForLookup("Artefactlinkedin")).toBe("Artefact");
    expect(companyLogoHelper.cleanCompanyNameForLookup("LinkedIn")).toBe("LinkedIn");
    expect(companyLogoHelper.getCompanyInitial("(Acme)")).toBe("A");
    expect(companyLogoHelper.isEmailSafeLogoUrl("https://icon.horse/icon/infosys.com")).toBe(false);
    expect(companyLogoHelper.isEmailSafeLogoUrl("https://ui-avatars.com/api/?name=A")).toBe(false);
    expect(companyLogoHelper.isEmailSafeLogoUrl("https://example.com/logo.svg")).toBe(false);
    expect(companyLogoHelper.isEmailSafeLogoUrl("https://t2.gstatic.com/faviconV2?size=128&url=https://infosys.com")).toBe(true);
    expect(companyLogoHelper.toReliableLogoUrl("https://icon.horse/icon/infosys.com")).toBe(
      "https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=https://infosys.com"
    );
  });
});
