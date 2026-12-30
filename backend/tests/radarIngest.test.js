const crypto = require("crypto");

jest.mock("../models/job", () => ({
  bulkWrite: jest.fn(),
  findOne: jest.fn(),
}));
jest.mock("../models/user", () => ({ findById: jest.fn() }));
jest.mock("../models/Application", () => ({}));
jest.mock("../models/MasterSkill", () => ({}));
jest.mock("../middleware/cacheMiddleware", () => ({ clearCache: jest.fn() }));
jest.mock("../services/jobClassifierService", () => ({
  classifyJob: jest.fn(() => ({ domain: "Software Engineering" })),
}));

const Job = require("../models/job");
const { radarIngestJobs, getJobById } = require("../controllers/jobController");

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe("radarIngestJobs & getJobById", () => {
  const originalSecret = process.env.SYNC_SECRET_KEY;

  beforeEach(() => {
    process.env.SYNC_SECRET_KEY = "super-secret-key";
    jest.clearAllMocks();
  });

  afterAll(() => {
    process.env.SYNC_SECRET_KEY = originalSecret;
  });

  it("rejects unauthorized requests without valid x-sync-secret", async () => {
    const req = { headers: { "x-sync-secret": "wrong" }, body: { jobs: [] } };
    const res = mockRes();

    await radarIngestJobs(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(401);
    expect(Job.bulkWrite).not.toHaveBeenCalled();
  });

  it("upserts valid https and mailto jobs and skips unsafe urls", async () => {
    Job.bulkWrite.mockResolvedValue({ upsertedCount: 2, modifiedCount: 0 });
    const req = {
      headers: { "x-sync-secret": "super-secret-key" },
      body: {
        jobs: [
          {
            _id: "abc123def45678901234",
            title: "Backend Developer Intern",
            company: "Acme Labs",
            location: "Bengaluru, India",
            apply_url: "mailto:careers@acmelabs.in?subject=Backend%20Intern",
            skills: ["Python", "SQL"],
            role_kind: "intern",
            experience_level: "entry",
          },
          {
            _id: "xyz123def45678901234",
            title: "SDE 1",
            company: "Beta Corp",
            location: "Remote",
            apply_url: "https://jobs.lever.co/betacorp/sde-1",
            is_remote: true,
            role_kind: "fulltime",
            experience_level: "entry",
          },
          {
            _id: "bad123",
            title: "Bad Link",
            company: "Evil Co",
            apply_url: "javascript:alert(1)",
          },
        ],
      },
    };
    const res = mockRes();

    await radarIngestJobs(req, res, jest.fn());

    expect(Job.bulkWrite).toHaveBeenCalledTimes(1);
    const ops = Job.bulkWrite.mock.calls[0][0];
    expect(ops).toHaveLength(2);
    expect(ops[0].updateOne.filter).toEqual({
      source: "job-radar",
      externalId: "radar_abc123def45678901234",
    });
    expect(ops[0].updateOne.update.$set.applyUrl).toBe(
      "mailto:careers@acmelabs.in?subject=Backend%20Intern",
    );
    expect(ops[1].updateOne.update.$set.workplaceType).toBe("Remote");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      upserted: 2,
      modified: 0,
      skipped: 1,
    });
  });

  it("resolves getJobById by radar externalId", async () => {
    const leanMock = jest.fn().mockResolvedValue({
      _id: "507f1f77bcf86cd799439011",
      externalId: "radar_abc123",
      title: "Backend Intern",
    });
    Job.findOne.mockReturnValue({ lean: leanMock });

    const req = { params: { id: "radar_abc123" } };
    const res = mockRes();
    await getJobById(req, res, jest.fn());

    expect(Job.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ externalId: "radar_abc123" }),
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      job: expect.objectContaining({ externalId: "radar_abc123" }),
    });
  });
});
