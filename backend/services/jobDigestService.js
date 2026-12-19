const User = require("../models/user");
const Job = require("../models/job");
const sendEmail = require("../utils/sendEmail");
const { calculateJobMatches } = require("./jobMatchService");
const companyLogoHelper = require("../utils/companyLogoHelper");
const {
  resolveCompanyLogo,
  isEmailSafeLogoUrl,
  getCompanyInitial,
} = companyLogoHelper;

const escapeHtmlAttr = (str) =>
  String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const renderCompanyAvatarCell = (company, logoUrl) => {
  const safeLogoUrl = isEmailSafeLogoUrl(logoUrl) ? logoUrl.trim() : "";
  if (safeLogoUrl) {
    return `<img src="${escapeHtmlAttr(safeLogoUrl)}" alt="${escapeHtmlAttr(company || "Company")}" width="48" height="48" border="0" style="width: 48px; height: 48px; object-fit: contain; border-radius: 8px; border: 1px solid #ebd9c2; display: block; background-color: #ffffff;" />`;
  }
  const initial = getCompanyInitial(company);
  return `<table width="48" height="48" cellpadding="0" cellspacing="0" border="0" role="presentation" style="width: 48px; height: 48px; border-radius: 8px; background-color: #fef3c7; border: 1px solid #fde68a; border-collapse: separate;"><tr><td width="48" height="48" align="center" valign="middle" style="width: 48px; height: 48px; line-height: 46px; vertical-align: middle; text-align: center; font-size: 20px; font-weight: 800; color: #92400e; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;">${escapeHtmlAttr(initial)}</td></tr></table>`;
};

const MIN_MATCH_PERCENTAGE = 40; // only notify about reasonably relevant matches
const MAX_JOBS_PER_EMAIL = 5;

/**
 * Builds a modern, responsive LinkedIn-style Job Alert HTML email
 */
const buildDigestHtml = (userName, jobs, recipientEmail = "", targetField = "Software Engineer", candidateSkills = []) => {
  const frontendUrl = process.env.FRONTEND_URL || process.env.CLIENT_URL || "https://skillbridge.careers";

  const candidateFirstName = userName ? userName.trim().split(" ")[0] : "there";
  const skillsList = Array.isArray(candidateSkills) && candidateSkills.length > 0
    ? candidateSkills.slice(0, 3).map((s) => String(s).trim()).filter(Boolean).join(", ")
    : "";

  const matchingCalloutHtml = skillsList
    ? `Your background in <strong style="color: #1c1917;">${skillsList}</strong> aligns closely with these open roles. Here are your highest-matched positions for this week:`
    : `Based on your career interests in <strong style="color: #1c1917;">${targetField}</strong>, our matching engine selected these verified positions actively recruiting right now:`;

  const jobRowsHtml = jobs
    .map((job, index) => {
      const logoUrl = Object.prototype.hasOwnProperty.call(job, "_resolvedEmailLogo")
        ? job._resolvedEmailLogo
        : resolveCompanyLogo(job.company, job.companyLogo);
      const isLast = index === jobs.length - 1;
      const borderStyle = isLast ? "" : "border-bottom: 1px solid #f1ece4;";
      const jobUrl = job.applyUrl || `${frontendUrl}/candidate-dashboard?jobId=${job._id || ""}`;
      const isRemote = Boolean(job.isRemote || (job.location && /remote/i.test(job.location)));

      const logoCell = renderCompanyAvatarCell(job.company, logoUrl);

      return `
        <tr>
          <td style="padding: 16px 0; ${borderStyle}">
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <!-- Company Logo Column -->
                <td width="48" style="width: 48px; vertical-align: top; padding-right: 14px;">
                  <a href="${jobUrl}" style="text-decoration: none; display: block;">
                    ${logoCell}
                  </a>
                </td>
                <!-- Job Details Column -->
                <td style="vertical-align: top;">
                  <a href="${jobUrl}" style="font-size: 15px; font-weight: 700; color: #1e40af; text-decoration: none; display: block; line-height: 1.35; margin-bottom: 3px;">
                    ${job.title}
                  </a>
                  <div style="font-size: 13px; color: #6b635b; margin-bottom: 4px; line-height: 1.4;">
                    ${job.company} · ${job.location || "Remote, India"}${job.employmentType ? ` (${job.employmentType})` : ""}
                  </div>
                  ${job.salary ? `<div style="font-size: 12px; font-weight: 700; color: #292524; margin-bottom: 6px;">${job.salary}</div>` : ""}
                  <table cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="vertical-align: middle;">
                        <!-- Easy Apply Badge -->
                        <span style="display: inline-block; background-color: #fef3c7; color: #92400e; border: 1px solid #fde68a; border-radius: 4px; padding: 2px 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.2px;">
                          ⚡ Easy Apply
                        </span>
                      </td>
                      <td style="padding-left: 8px; vertical-align: middle;">
                        ${
                          job.matchPercentage
                            ? `<span style="display: inline-block; background-color: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; border-radius: 4px; padding: 2px 8px; font-size: 11px; font-weight: 700;">${job.matchPercentage}% Match</span>`
                            : `<span style="display: inline-block; background-color: #f5efe6; color: #786c5e; border: 1px solid #e7ded0; border-radius: 4px; padding: 2px 8px; font-size: 11px; font-weight: 600;">🎯 Actively recruiting</span>`
                        }
                      </td>
                      ${
                        isRemote
                          ? `<td style="padding-left: 8px; vertical-align: middle;">
                               <span style="display: inline-block; background-color: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; border-radius: 4px; padding: 2px 7px; font-size: 11px; font-weight: 700;">
                                 ✔ Remote
                               </span>
                             </td>`
                          : ""
                      }
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SkillBridge Job Alert: ${targetField}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8f5ee; font-family: -apple-system, system-ui, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1c1917;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8f5ee; padding: 28px 10px;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table width="580" cellpadding="0" cellspacing="0" border="0" style="max-width: 580px; width: 100%; background-color: #fffdfa; border-radius: 12px; border: 1px solid #e8dfd1; overflow: hidden; box-shadow: 0 4px 18px rgba(85, 60, 30, 0.06);">
          
          <!-- Top Nav Row (SkillBridge Warm Branding) -->
          <tr>
            <td style="padding: 18px 24px; border-bottom: 1px solid #f1ece4; background-color: #fffdfa;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" style="vertical-align: middle;">
                    <a href="${frontendUrl}" style="text-decoration: none;">
                      <span style="font-size: 22px; font-weight: 900; letter-spacing: -0.8px; font-family: 'Trebuchet MS', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
                        <span style="color: #0f172a;">Skill</span><span style="color: #2563eb;">Bridge</span>
                      </span>
                    </a>
                  </td>
                  <td align="right" style="vertical-align: middle;">
                    <table cellpadding="0" cellspacing="0" border="0" align="right">
                      <tr>
                        <td style="padding: 0 8px;">
                          <a href="${frontendUrl}/candidate-dashboard" style="color: #78716c; text-decoration: none; font-size: 17px;" title="Messages">💬</a>
                        </td>
                        <td style="padding: 0 8px;">
                          <a href="${frontendUrl}/candidate-dashboard" style="color: #78716c; text-decoration: none; font-size: 17px;" title="Network">👥</a>
                        </td>
                        <td style="padding: 0 0 0 8px;">
                          <a href="${frontendUrl}/candidate-dashboard" style="color: #78716c; text-decoration: none; font-size: 17px;" title="Notifications">🔔</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Heading Section -->
          <tr>
            <td style="padding: 24px 24px 10px 24px;">
              <h1 style="margin: 0; font-size: 21px; font-weight: 700; color: #1c1917; line-height: 1.3;">
                Your job alert for <span style="color: #0f172a;">${targetField}</span>
              </h1>
            </td>
          </tr>

          <!-- Explainable AI Matching Callout (Indeed Style) -->
          <tr>
            <td style="padding: 0 24px 14px 24px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #faf5ec; border: 1px solid #ede1cf; border-radius: 8px;">
                <tr>
                  <td style="padding: 12px 16px; font-size: 13px; line-height: 1.45; color: #574c40;">
                    <span style="font-weight: 700; color: #1c1917;">Hi ${candidateFirstName},</span>
                    ${matchingCalloutHtml}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Jobs List -->
          <tr>
            <td style="padding: 0 24px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                ${jobRowsHtml}
              </table>
            </td>
          </tr>

          <!-- 1-Click Relevance Feedback (Indeed & Naukri Style) -->
          <tr>
            <td style="padding: 16px 24px 0 24px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #fbf7f0; border: 1px dashed #e2d7c5; border-radius: 8px;">
                <tr>
                  <td align="left" style="padding: 10px 14px; font-size: 12px; font-weight: 600; color: #6b635b; vertical-align: middle;">
                    Are these job recommendations relevant?
                  </td>
                  <td align="right" style="padding: 10px 14px; vertical-align: middle;">
                    <a href="${frontendUrl}/candidate-dashboard?feedback=relevant&ref=email" style="display: inline-block; background-color: #ffffff; border: 1px solid #d4c8b6; border-radius: 6px; padding: 4px 11px; font-size: 11px; font-weight: 700; color: #15803d; text-decoration: none; margin-right: 6px;">
                      👍 Yes
                    </a>
                    <a href="${frontendUrl}/candidate-profile?action=preferences&ref=email" style="display: inline-block; background-color: #ffffff; border: 1px solid #d4c8b6; border-radius: 6px; padding: 4px 11px; font-size: 11px; font-weight: 700; color: #b45309; text-decoration: none;">
                      👎 Tune
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Action Buttons (See all jobs & Manage alerts) -->
          <tr>
            <td style="padding: 20px 24px 26px 24px;">
              <table cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td>
                    <a href="${frontendUrl}/candidate-dashboard" style="display: inline-block; background-color: #2563eb; color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none; padding: 10px 24px; border-radius: 9999px; text-align: center; box-shadow: 0 2px 8px rgba(37, 99, 235, 0.22);">
                      See all jobs
                    </a>
                  </td>
                  <td style="padding-left: 18px;">
                    <a href="${frontendUrl}/candidate-profile" style="color: #2563eb; font-size: 14px; font-weight: 600; text-decoration: none;">
                      Manage alerts
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="border-top: 1px solid #ebd9c2;"></td>
          </tr>

          <!-- High-Conversion Profile Freshness Hook (Naukri Style) -->
          <tr>
            <td style="padding: 24px 24px 22px 24px; text-align: center; background-color: #fffaf2;">
              <div style="font-size: 11px; font-weight: 800; color: #b45309; letter-spacing: 0.8px; text-transform: uppercase; margin-bottom: 6px;">
                ⚡ PROFILE OPTIMIZATION
              </div>
              <div style="font-size: 17px; font-weight: 800; color: #1c1917; margin-bottom: 6px; line-height: 1.3;">
                Profiles updated recently are <span style="color: #b45309;">3x more likely</span> to get shortlisted
              </div>
              <div style="font-size: 13px; color: #6b635b; margin-bottom: 16px; max-width: 420px; margin-left: auto; margin-right: auto; line-height: 1.45;">
                Top recruiters actively prioritize candidates with verified skills, recent project links, and an updated resume.
              </div>
              <a href="${frontendUrl}/candidate-profile" style="display: inline-block; background-color: #ffffff; border: 1px solid #d6c7b2; border-radius: 9999px; padding: 8px 24px; font-size: 13px; font-weight: 700; color: #382e25; text-decoration: none; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
                Update Profile & Skills →
              </a>
            </td>
          </tr>

          <!-- Stay Updated Widget Banner -->
          <tr>
            <td style="padding: 0 24px 24px 24px; background-color: #fffaf2;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border: 1px solid #ebd9c2; border-radius: 10px; background-color: #fbf5eb;">
                <tr>
                  <td style="padding: 16px 20px;">
                    <div style="font-size: 11px; font-weight: 700; color: #92400e; text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px;">
                      Curated Opportunities
                    </div>
                    <div style="font-size: 15px; font-weight: 700; color: #1c1917; margin-bottom: 10px;">
                      Stay updated at a glance
                    </div>
                    <a href="${frontendUrl}/candidate-dashboard" style="display: inline-block; border: 1px solid #2563eb; background-color: #ffffff; border-radius: 9999px; padding: 6px 18px; font-size: 12px; font-weight: 600; color: #2563eb; text-decoration: none;">
                      Explore Jobs
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer (with Pause and Unsubscribe options) -->
          <tr>
            <td style="background-color: #f7f3ec; border-top: 1px solid #ebd9c2; padding: 24px 24px 20px 24px; font-size: 12px; color: #78716c; line-height: 1.5;">
              <p style="margin: 0 0 6px 0;">
                This email was intended for <strong style="color: #292524;">${userName || "Candidate"}</strong> (${targetField}).
              </p>
              <p style="margin: 0 0 10px 0;">
                <a href="${frontendUrl}/help" style="color: #2563eb; text-decoration: none;">Learn why we included this.</a>
              </p>
              <p style="margin: 0 0 14px 0;">
                You are receiving Job Alert emails from SkillBridge based on your career interests.
              </p>
              <p style="margin: 0 0 18px 0;">
                <a href="${frontendUrl}/candidate-profile" style="color: #2563eb; text-decoration: none;">Manage job alerts</a> &nbsp;&bull;&nbsp; 
                <a href="${frontendUrl}/candidate-profile?action=pause" style="color: #78716c; text-decoration: none;">Pause for 30 days</a> &nbsp;&bull;&nbsp; 
                <a href="${frontendUrl}/candidate-profile?action=unsubscribe" style="color: #78716c; text-decoration: none;">Unsubscribe</a> &nbsp;&bull;&nbsp; 
                <a href="${frontendUrl}/help" style="color: #2563eb; text-decoration: none;">Help</a>
              </p>
              <div style="margin-bottom: 6px;">
                <span style="font-size: 17px; font-weight: 900; letter-spacing: -0.5px; font-family: 'Trebuchet MS', -apple-system, sans-serif;">
                  <span style="color: #0f172a;">Skill</span><span style="color: #2563eb;">Bridge</span>
                </span>
              </div>
              <div style="font-size: 11px; color: #a8a29e;">
                &copy; 2026 SkillBridge Corporation, All rights reserved.
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const FREQUENCY_COOLDOWN_MS = {
  daily: ONE_DAY_MS,
  weekly: 7 * ONE_DAY_MS,
  monthly: 30 * ONE_DAY_MS,
};

const runJobDigest = async () => {
  console.log("[Job Digest] Starting run at", new Date().toISOString());

  const now = Date.now();
  const oneDayAgo = new Date(now - ONE_DAY_MS);
  const sevenDaysAgoCutoff = new Date(now - FREQUENCY_COOLDOWN_MS.weekly);
  const thirtyDaysAgoCutoff = new Date(now - FREQUENCY_COOLDOWN_MS.monthly);

  // Filter eligible candidates directly in MongoDB based on their chosen digest frequency
  const candidates = await User.find({
    role: "candidate",
    emailNotificationsEnabled: { $ne: false },
    skills: { $exists: true, $ne: [] },
    $or: [
      { lastJobDigestSentAt: { $exists: false } },
      { lastJobDigestSentAt: null },
      {
        emailDigestFrequency: { $in: [null, "daily"] },
        lastJobDigestSentAt: { $lt: oneDayAgo },
      },
      {
        emailDigestFrequency: { $exists: false },
        lastJobDigestSentAt: { $lt: oneDayAgo },
      },
      {
        emailDigestFrequency: "weekly",
        lastJobDigestSentAt: { $lt: sevenDaysAgoCutoff },
      },
      {
        emailDigestFrequency: "monthly",
        lastJobDigestSentAt: { $lt: thirtyDaysAgoCutoff },
      },
    ],
  });

  let emailsSent = 0;

  for (const candidate of candidates) {
    const frequency = ["daily", "weekly", "monthly"].includes(candidate.emailDigestFrequency)
      ? candidate.emailDigestFrequency
      : "daily";
    const cooldownMs = FREQUENCY_COOLDOWN_MS[frequency] || ONE_DAY_MS;

    if (candidate.lastJobDigestSentAt) {
      const msSinceLast = Date.now() - new Date(candidate.lastJobDigestSentAt).getTime();
      if (msSinceLast < cooldownMs) {
        console.log(
          `[Job Digest] Skipping ${candidate.email} (${frequency}) - email alert already sent ${(msSinceLast / (1000 * 60 * 60)).toFixed(1)}h ago.`,
        );
        continue;
      }
    }
    let query = {
      isActive: { $ne: false },
    };

    if (candidate.lastJobDigestSentAt) {
      query.createdAt = { $gt: candidate.lastJobDigestSentAt };
    } else {
      // Default to jobs created within the last 14 days
      const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      query.createdAt = { $gte: fourteenDaysAgo };
    }

    let newJobs = await Job.find(query).limit(100).lean();

    // Fallback: if no brand-new jobs since last timestamp, inspect active jobs from the last 7 days
    if (newJobs.length === 0) {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      newJobs = await Job.find({
        isActive: { $ne: false },
        createdAt: { $gte: sevenDaysAgo },
      })
        .sort({ createdAt: -1 })
        .limit(60)
        .lean();
    }

    if (newJobs.length === 0) continue;

    const candidateProfile = {
      skills: candidate.skills || [],
      field: candidate.field || "Software Engineering",
    };

    const matched = (await calculateJobMatches(newJobs, candidateProfile, true))
      .filter((job) => job.matchPercentage >= MIN_MATCH_PERCENTAGE)
      .slice(0, MAX_JOBS_PER_EMAIL);

    if (matched.length === 0) {
      candidate.lastJobDigestSentAt = new Date();
      await candidate.save();
      continue;
    }

    // Hard pre-send gate: resolve & HTTP-verify every company logo (or guarantee capital-letter fallback)
    const verifiedMatched = await companyLogoHelper.resolveEmailLogosForJobs(matched);
    const allAvatarsReady =
      verifiedMatched.length === matched.length &&
      verifiedMatched.every((j) =>
        Object.prototype.hasOwnProperty.call(j, "_resolvedEmailLogo"),
      );
    if (!allAvatarsReady) {
      console.warn(
        `[Job Digest] Aborting email to ${candidate.email} - company logos/fallbacks not fully resolved.`,
      );
      continue;
    }

    const verifiedCount = verifiedMatched.filter((j) => Boolean(j._resolvedEmailLogo)).length;
    const fallbackCount = verifiedMatched.length - verifiedCount;
    console.log(
      `[Job Digest] Logo check for ${candidate.email}: ${verifiedCount}/${verifiedMatched.length} verified logo(s), ${fallbackCount} capital-letter fallback(s).`,
    );

    const targetField = candidate.field || "Software Engineer";
    const emailSubject = verifiedMatched[0]?.title && verifiedMatched[0]?.company
      ? `${verifiedMatched[0].title} at ${verifiedMatched[0].company}`
      : `Job alert for ${targetField}`;

    const html = buildDigestHtml(candidate.name, verifiedMatched, candidate.email, targetField, candidate.skills || []);
    const sent = await sendEmail(candidate.email, emailSubject, html);
    if (!sent) {
      continue;
    }

    candidate.lastJobDigestSentAt = new Date();
    await candidate.save();
    emailsSent++;
  }

  console.log(`[Job Digest] Run complete. Sent ${emailsSent} emails out of ${candidates.length} eligible candidates.`);
  return { candidatesCount: candidates.length, emailsSent };
};

module.exports = { runJobDigest, buildDigestHtml };
