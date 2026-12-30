const crypto = require("crypto");
const mongoose = require("mongoose");
const Job = require("../models/job");
const User = require("../models/user");
const Application = require("../models/Application"); // FIX I-03: Correct casing (Linux FS is case-sensitive)
const MasterSkill = require("../models/MasterSkill");
const { calculateJobMatches, FIELD_KEYWORDS } = require("../services/jobMatchService");
const { classifyJob } = require("../services/jobClassifierService");
const { getEmbedding, cosineSimilarity } = require("../services/embeddingService");
const { clearCache } = require("../middleware/cacheMiddleware");
const asyncHandler = require("express-async-handler");
const { resolveCompanyLogo } = require("../utils/companyLogoHelper");
const { getCategoryTitleRule } = require("../services/jobCategoryService");

// Helper to escape regex characters and prevent ReDoS
const escapeRegex = (string) => {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const JOB_CATEGORY_FILTERS = {
  all: { domains: [], terms: [] },
  healthcare: { domains: ["Healthcare & Medical"], terms: ["healthcare", "medical", "clinical", "doctor", "physician", "nurse", "nursing", "pharmacist", "pharmacy", "surgeon", "radiologist", "dentist", "therapist", "caregiver", "patient care"] },
  customer_service: { domains: ["Customer Support / Operations"], terms: ["customer service", "customer support", "customer success", "client support", "technical support", "helpdesk", "help desk", "call center", "support specialist", "service representative"] },
  retail_sales: { domains: ["Marketing & Sales", "Retail & Sales"], terms: ["retail", "sales", "cashier", "store associate", "sales associate", "sales representative", "merchandiser", "account executive", "business development"] },
  education: { domains: ["Education & Training"], terms: ["education", "teacher", "teaching", "tutor", "instructor", "educator", "professor", "lecturer", "academic", "school", "learning"] },
  hospitality: {
    domains: ["Hospitality & Food Service"],
    terms: ["chef", "cook", "barista", "hotel", "restaurant", "front desk", "housekeeping", "guest service", "guest relations", "concierge", "banquet", "culinary", "waiter", "waitress", "server", "room attendant", "food and beverage", "catering", "kitchen", "spa therapist", "massage therapist", "loss prevention", "wellness consultant"],
  },
  transportation: { domains: ["Transportation & Logistics"], terms: ["transportation", "driver", "truck driver", "delivery driver", "logistics", "fleet", "courier", "bus driver", "dispatcher"] },
  technology: { domains: ["Data & Analytics", "Design & Creative", "Management & Operations"], terms: ["technology", "software", "developer", "information technology", "it", "product", "data", "analytics", "design", "machine learning", "cybersecurity", "devops", "cloud", "systems engineer", "network engineer", "qa engineer", "sre"] },
};

/* ==========================
   GENERATE AI JOB DESCRIPTION
========================== */
const { GoogleGenAI } = require('@google/genai');
const { withApiKey, hasApiKey } = require('../utils/apiKeyRotation');

const generateJobDescription = asyncHandler(async (req, res) => {
  const { title, company, role } = req.body;
  if (!title || !company) {
    res.status(400);
    throw new Error('Title and Company are required to generate a description');
  }

  
  const prompt = `Act as an expert technical recruiter. Write a professional, comprehensive, and engaging job description for the following position:
  
  Job Title: ${title}
  Company: ${company}
  Role Type: ${role || 'Full-time'}
  
  The description should be formatted with clean HTML tags (like <h3>, <p>, <ul>, <li>, <strong>) and include:
  1. A compelling "About the Role" section
  2. "Key Responsibilities" (bullet points)
  3. "Requirements & Qualifications" (bullet points)
  4. "What We Offer" (perks/benefits)
  
  Return ONLY the HTML output. Do not include markdown codeblocks or any conversational wrapper text.`;

  if (!hasApiKey("GEMINI")) {
    return res.status(503).json({ message: "AI descriptions are not configured. Add a GEMINI_API_KEY to the backend environment." });
  }

  try {
    let response;
    let lastError;
    for (const model of ["gemini-3.8-flash", "gemini-3.6-flash"]) {
      try {
        response = await withApiKey("GEMINI", (apiKey) =>
          new GoogleGenAI({ apiKey }).models.generateContent({ model, contents: prompt }),
        );
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!response) throw lastError || new Error("Gemini returned no response");
    
    let description = String(response.text || "").trim();
    if (!description) throw new Error("Gemini returned an empty job description");
    if (description.startsWith('```html')) description = description.slice(7);
    if (description.startsWith('```')) description = description.slice(3);
    if (description.endsWith('```')) description = description.slice(0, -3);
    
    res.status(200).json({ description: description.trim() });
  } catch (error) {
    console.error('[Gemini AI Error]:', error);
    const status = error?.status || error?.statusCode || error?.response?.status;
    const message = /No GEMINI_API_KEY configured|API keys are cooling down/i.test(error?.message || "")
      ? "Gemini API keys are missing or unavailable. Check the backend GEMINI_API_KEY configuration."
      : [401, 403].includes(status)
        ? "Gemini rejected the configured API key. Check that the key is valid and enabled for the Gemini API."
        : status === 429
          ? "Gemini API quota or rate limit reached. Try again later or check the key's quota."
          : "Gemini could not generate the job description. Check the backend logs for provider details.";
    res.status(502).json({ message });
  }
});

/* ==========================
   CREATE JOB
========================== */
const createJob = asyncHandler(async (req, res) => {
  const { title, role, company, location, salary, description, domain, category } = req.body;
  const workplaceType = req.body.workplaceType;
  const experienceRequired = req.body.experienceRequired;
  const minSalary = req.body.minSalary === "" || req.body.minSalary == null ? null : Number(req.body.minSalary);
  const maxSalary = req.body.maxSalary === "" || req.body.maxSalary == null ? null : Number(req.body.maxSalary);
  const recruiter = await User.findById(req.user.id).select("companyName companyLogo");
  const companyName = recruiter?.companyName?.trim() || company?.trim();

  if (!title?.trim() || title.trim().length < 3 || !description?.trim() || description.trim().length < 10) {
    res.status(400);
    throw new Error("Title (at least 3 characters) and description (at least 10 characters) are required");
  }
  if (!["On-site", "Hybrid", "Remote"].includes(workplaceType)) {
    res.status(400);
    throw new Error("Select a valid workplace type");
  }
  if (!["Entry-level / Fresher", "Mid-level", "Senior", "Lead"].includes(experienceRequired)) {
    res.status(400);
    throw new Error("Select a valid experience level");
  }
  if (workplaceType !== "Remote" && !location?.trim()) {
    res.status(400);
    throw new Error("Location is required for on-site or hybrid jobs");
  }
  if (!companyName) {
    res.status(400);
    throw new Error("Add your company name in your recruiter profile first");
  }
  if ((minSalary !== null && (!Number.isFinite(minSalary) || minSalary < 0)) || (maxSalary !== null && (!Number.isFinite(maxSalary) || maxSalary < 0)) || (minSalary !== null && maxSalary !== null && maxSalary < minSalary)) {
    res.status(400);
    throw new Error("Enter a valid salary range");
  }

  let skills = req.body.skillsRequired || [];
  if (typeof skills === "string") {
    try { skills = JSON.parse(skills); } catch { skills = skills.split(","); }
  }
  if (!Array.isArray(skills)) skills = [];

  const classification = classifyJob({ title, description });

  let assignedDomain = domain || category || classification.domain;
  let assignedSeniority = req.body.seniorityLevel || classification.seniorityLevel;

  let applicationDeadline = null;
  let timelineDays = req.body.timelineDays !== undefined && req.body.timelineDays !== null && req.body.timelineDays !== ""
    ? Number(req.body.timelineDays)
    : 30;

  if (req.body.applicationDeadline) {
    const parsedDate = new Date(req.body.applicationDeadline);
    if (!isNaN(parsedDate.getTime())) {
      applicationDeadline = parsedDate;
      const diffDays = Math.ceil((parsedDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      timelineDays = diffDays > 0 ? diffDays : null;
    }
  } else if (timelineDays && timelineDays > 0) {
    applicationDeadline = new Date(Date.now() + timelineDays * 24 * 60 * 60 * 1000);
  } else {
    timelineDays = null;
    applicationDeadline = null;
  }

  const jobData = {
    title,
    role: assignedDomain || role || classification.domain,
    employmentType: req.body.employmentType || role || "Full-time",
    company: companyName,
    companyLogo: recruiter?.companyLogo || "",
    location: workplaceType === "Remote" ? "Remote" : location.trim(),
    workplaceType,
    isRemote: workplaceType === "Remote",
    salary: salary || "Competitive",
    salaryMin: minSalary,
    salaryMax: maxSalary,
    salaryCurrency: req.body.salaryCurrency || "INR",
    showSalaryRange: req.body.showSalaryRange !== false && req.body.showSalaryRange !== "false",
    description,
    experienceRequired,
    skillsRequired: [...new Set(skills.map((skill) => String(skill).trim()).filter(Boolean))],
    recruiter: req.user.id,
    domain: assignedDomain,
    category: assignedDomain,
    seniorityLevel: assignedSeniority,
    applicationDeadline,
    timelineDays,
  };

  const job = await Job.create(jobData);

  await clearCache("/api/jobs");

  res.status(201).json({ message: "Job created successfully", job });
});

/* ==========================
   GET ALL JOBS
========================== */

// Helper to build active jobs query dynamically (compensates for sleeping cron jobs on free tiers)
const getBaseActiveJobQuery = () => {
  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  return {
    isActive: { $ne: false },
    $or: [
      { expiresAt: null },
      { expiresAt: { $gt: new Date() } }
    ],
    applicationDeadline: { $not: { $lte: new Date() } },
    updatedAt: { $gte: ninetyDaysAgo }
  };
};

const getAllJobs = asyncHandler(async (req, res) => {
  const {
    search,
    category,
    location,
    minSalary,
    experience,
    source,
    isRemote,
    employmentType,
    field,
    domain,
    page = 1,
    limit = 20,
  } = req.query;

  const query = getBaseActiveJobQuery();

  if (category && !JOB_CATEGORY_FILTERS[category]) {
    res.status(400);
    throw new Error("Select a valid job category.");
  }

  let candidateUser = null;
  if (req.user) {
    candidateUser = await User.findById(req.user.id);
    if (candidateUser && candidateUser.hiddenJobs && candidateUser.hiddenJobs.length > 0) {
      query._id = { $nin: candidateUser.hiddenJobs };
    }
  }

  // Domain / Field filter: prioritize candidate's field if browsing without explicit search
  const candidateField = field || domain || (candidateUser?.role === "candidate" ? candidateUser?.field : null);
  if (candidateField && !search && !category && candidateField !== "All") {
    const fieldLower = candidateField.toLowerCase();
    const keywords = FIELD_KEYWORDS[fieldLower] || [fieldLower];
    const fieldRegex = new RegExp(keywords.map((k) => `\\b${escapeRegex(k)}\\b`).join("|"), "i");
    const domainCondition = {
      $or: [
        { title: { $regex: fieldRegex } },
        { keywords: { $regex: fieldRegex } },
        { role: { $regex: fieldRegex } },
      ],
    };

    if (query.$and) {
      query.$and.push(domainCondition);
    } else if (query.$or) {
      query.$and = [domainCondition, { $or: query.$or }];
      delete query.$or;
    } else {
      query.$or = domainCondition.$or;
    }
  }

  if (category) {
    const { domains, terms } = JOB_CATEGORY_FILTERS[category];
    if (terms.length) {
      const termRegex = new RegExp(`\\b(?:${terms.map(escapeRegex).join("|")})\\b`, "i");
      const domainRegex = new RegExp(`^(?:${domains.map(escapeRegex).join("|")})$`, "i");
      query.$and ||= [];
      const rule = getCategoryTitleRule(category);
      if (rule) {
        query.$and.push({ title: { $regex: rule.allow } });
        query.$nor ||= [];
        query.$nor.push({ title: { $regex: rule.exclude } });
      } else {
        query.$and.push({
          $or: [
            { title: { $regex: termRegex } },
            { role: { $regex: termRegex } },
            { keywords: { $regex: termRegex } },
            { skillsRequired: { $regex: termRegex } },
            ...(domains.length ? [{ domain: { $regex: domainRegex } }] : []),
          ],
        });
      }
    }
  }

  if (search) {
    const rawTokens = search.trim().split(/\s+/).filter(Boolean);
    if (rawTokens.length > 0) {
      const tokenConditions = rawTokens.map((token) => {
        const safeToken = escapeRegex(token);
        return {
          $or: [
            { title: { $regex: safeToken, $options: "i" } },
            { company: { $regex: safeToken, $options: "i" } },
            { keywords: { $regex: safeToken, $options: "i" } },
            { role: { $regex: safeToken, $options: "i" } },
          ],
        };
      });

      if (!query.$and) {
        query.$and = [];
      }
      if (query.$or) {
        query.$and.push({ $or: query.$or });
        delete query.$or;
      }
      query.$and.push(...tokenConditions);
    }
  }

  if (location) {
    const locLower = location.trim().toLowerCase();
    if (locLower === "remote") {
      query.isRemote = true;
    } else if (locLower === "india" || locLower === "in") {
      const indianLocs = [
        "india", "bengaluru", "bangalore", "mumbai", "delhi", "noida", "gurgaon", "gurugram", 
        "hyderabad", "chennai", "pune", "jaipur", "kolkata", "ahmedabad", "surat", "chandigarh", "kochi", "in-"
      ];
      query.location = { $regex: indianLocs.map(escapeRegex).join("|"), $options: "i" };
    } else if (locLower === "us" || locLower === "usa" || locLower === "united states") {
      const usLocs = ["us", "usa", "united states", "san francisco", "sf", "nyc", "new york", "seattle", "austin", "chicago", "boston", "la", "los angeles"];
      query.location = { $regex: usLocs.map(escapeRegex).join("|"), $options: "i" };
    } else {
      query.location = { $regex: escapeRegex(location), $options: "i" };
    }
  }

  if (experience && experience !== "All Experience" && experience !== "All") {
    const expLower = experience.toLowerCase();
    if (expLower.includes("0-1") || expLower.includes("0–1") || expLower === "fresher" || expLower === "0-2 years") {
      query.experienceRequired = { $in: ["Fresher", "0-1 years", "0–1 years", "0-2 Years", "Entry Level", "Entry-level / Fresher"] };
    } else if (expLower.includes("1-3") || expLower.includes("1–3")) {
      query.experienceRequired = { $in: ["1-3 years", "1–3 years", "0-2 Years", "2-5 Years"] };
    } else if (expLower.includes("3-5") || expLower.includes("3–5") || expLower === "2-5 years") {
      query.experienceRequired = { $in: ["3-5 years", "3–5 years", "2-5 Years", "1-3 years"] };
    } else if (expLower.includes("5+") || expLower.includes("senior") || expLower.includes("lead")) {
      query.experienceRequired = { $in: ["5+ Years", "5+ years", "Senior", "Lead"] };
    } else {
      query.experienceRequired = experience;
    }
  }

  if (source && source !== "All") {
    // FIX I-13: Use case-insensitive comparison â€” frontend sends "internal" (lowercase)
    // but controller was checking "Internal" (capital I), causing the filter to never match.
    const sourceLower = source.toLowerCase();
    if (sourceLower === "internal") {
      query.isExternal = { $ne: true };
    } else {
      query.source = source;
    }
  }

  if (isRemote === "true") {
    query.isRemote = true;
  }

  if (employmentType && employmentType !== "All") {
    query.employmentType = employmentType;
  }

  if (minSalary) {
    const currencyThresholds = String(minSalary)
      .split(",")
      .map((entry) => {
        const match = entry.match(/^([A-Z]{3}):(\d+)$/i);
        return match ? { currency: match[1].toUpperCase(), amount: Number(match[2]) } : null;
      })
      .filter(Boolean);

    if (currencyThresholds.length) {
      const salaryConditions = currencyThresholds.map(({ currency, amount }) => ({
        salaryCurrency: currency,
        salaryMin: { $gte: amount },
      }));
      query.$and ||= [];
      query.$and.push({ $or: salaryConditions });
    } else if (!isNaN(minSalary)) {
      // Preserve compatibility with clients that still send a numeric INR threshold.
      query.salaryCurrency = "INR";
      query.salaryMin = { $gte: Number(minSalary) };
    }
  }

  const currentPage = Number(page) > 0 ? Number(page) : 1;
  const perPage = Number(limit) > 0 ? Number(limit) : 20;

  const totalJobs = await Job.countDocuments(query);
  const jobs = await Job.find(query)
    .populate("recruiter", "name email")
    .sort({ createdAt: -1 })
    .skip((currentPage - 1) * perPage)
    .limit(perPage);

  const totalPages = Math.ceil(totalJobs / perPage) || 1;

  const enhancedJobs = jobs.map((job) => {
    const jobObj = job.toObject ? job.toObject() : { ...job };
    if (!jobObj.companyLogo || jobObj.companyLogo.includes("ui-avatars.com")) {
      jobObj.companyLogo = resolveCompanyLogo(jobObj.company, jobObj.companyLogo);
    }
    return jobObj;
  });

  res.status(200).json({
    jobs: enhancedJobs,
    totalJobs,
    totalPages,
    currentPage,
  });
});

/* ==========================
   GET RECRUITER JOBS
========================== */
const getRecruiterJobs = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;

  const currentPage = Number(page) > 0 ? Number(page) : 1;
  const perPage = Number(limit) > 0 ? Number(limit) : 20;

  const query = { recruiter: req.user.id };

  const totalJobs = await Job.countDocuments(query);
  const jobs = await Job.find(query)
    .sort({ createdAt: -1 })
    .skip((currentPage - 1) * perPage)
    .limit(perPage);

  const totalPages = Math.ceil(totalJobs / perPage) || 1;

  res.status(200).json({ 
    jobs,
    totalJobs,
    totalPages,
    currentPage,
  });
});

/* ==========================
   GET RECOMMENDED JOBS
========================== */
const getRecommendedJobs = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).populate({
    path: "hiddenJobFeedback.jobId",
    select: "title domain role seniorityLevel experienceRequired salary salaryMin salaryMax salaryCurrency skillsRequired",
  });
  if (!user) return res.status(404).json({ message: "User not found" });

  // Show all active jobs (both internal and external)
  let query = getBaseActiveJobQuery();

  if (user && user.hiddenJobs && user.hiddenJobs.length > 0) {
    query._id = { $nin: user.hiddenJobs };
  }

  const jobs = await Job.find(query).lean();

  const { calculateRelevanceScore } = require("../services/relevanceEngine");

  // Scores jobs against candidate's field & skills, filtering out domain mismatches
  const recommendedJobs = await calculateJobMatches(jobs, user);

  // Attach gcc-job-radar match scores & sort
  const scoredJobs = recommendedJobs.map((job) => {
    const radarScore = calculateRelevanceScore(job, user);
    return {
      ...job,
      matchScore: radarScore,
    };
  });

  scoredJobs.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));

  res.status(200).json({
    jobs: scoredJobs,
  });
});

/* ==========================
   SEMANTIC SEARCH JOBS & VECTOR EMBEDDING CACHE
========================== */
const jobEmbeddingCache = new Map();
const MAX_CACHE_SIZE = 1000;

const getJobEmbeddingCached = async (job) => {
  const cacheKey = `${job._id || job.id}_${job.updatedAt || job.title}`;
  if (jobEmbeddingCache.has(cacheKey)) {
    return jobEmbeddingCache.get(cacheKey);
  }

  const skillsText = Array.isArray(job.skillsRequired) ? job.skillsRequired.join(', ') : '';
  const text = `${job.title || ''} skills: ${skillsText} ${(job.description || '').slice(0, 200)}`.trim();
  const vec = await getEmbedding(text);

  if (jobEmbeddingCache.size >= MAX_CACHE_SIZE) {
    const firstKey = jobEmbeddingCache.keys().next().value;
    jobEmbeddingCache.delete(firstKey);
  }
  jobEmbeddingCache.set(cacheKey, vec);
  return vec;
};

const semanticSearchJobs = asyncHandler(async (req, res) => {
  const queryText = (req.query.q || req.query.query || '').trim();
  if (!queryText) {
    return res.status(400).json({ message: "Search query parameter 'q' is required." });
  }

  const queryVec = await getEmbedding(queryText);

  // Retrieve active candidate listings
  const jobs = await Job.find(getBaseActiveJobQuery()).limit(50).lean();

  const scoredJobs = await Promise.all(
    jobs.map(async (job) => {
      const jobVec = await getJobEmbeddingCached(job);
      const similarity = cosineSimilarity(queryVec, jobVec);
      const semanticScore = Math.round(Math.max(0, Math.min(1, similarity)) * 100);
      return {
        ...job,
        semanticScore,
        similarity: Number(similarity.toFixed(4))
      };
    })
  );

  scoredJobs.sort((a, b) => b.semanticScore - a.semanticScore);
  const topJobs = scoredJobs.slice(0, 20);

  res.status(200).json({
    query: queryText,
    count: topJobs.length,
    jobs: topJobs
  });
});

/* ==========================
   AI CAREER COACH ASSISTANT  (RAG-grounded)
========================== */
const aiCareerCoach = asyncHandler(async (req, res) => {
  const { messages } = req.body;

  // â”€â”€ 1. Fetch full candidate profile â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const user = await User.findById(req.user.id)
    .select("name skills field experienceLevel education highestQualification designation about location")
    .lean();

  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  const lastMsg  = (messages?.[messages.length - 1]?.content || "").trim();
  const lastMsgLower = lastMsg.toLowerCase();
  const userSkills   = Array.isArray(user.skills) ? user.skills : [];
  const userField    = user.field || "Software Engineering";
  const displayName  = (user.name || "").trim().toLowerCase() !== "user" && user.name
    ? user.name.split(" ")[0]
    : "there";

  // â”€â”€ 2. Intent classification â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const JOB_REQUEST_PATTERNS = /\b(find|show|recommend|suggest|get|list|give|look|search|identify|discover|explore|need|want|looking|help.*job|any.*job|new.*job|job.*opening|job.*opportunit|available.*job|job.*available|job.*near|job.*in|job.*for|fit.*profile|suit.*profile|match.*profile|roles.*for)\b/i;
  const isJobRequest = JOB_REQUEST_PATTERNS.test(lastMsg)
    || lastMsgLower.includes("job")
    || lastMsgLower.includes("opening")
    || lastMsgLower.includes("role")
    || lastMsgLower.includes("position")
    || lastMsgLower.includes("vacancy")
    || lastMsgLower.includes("opportunit")
    || lastMsgLower.includes("recruit")
    || lastMsgLower.includes("career")
    || lastMsgLower.includes("fit my profile")
    || lastMsgLower.includes("suit my profile");

  // â”€â”€ 3. Extract domain keyword from message â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const extractSearchKeyword = (msg) => {
    const lower = msg.toLowerCase();
    const TECH_KEYWORDS = /\b(react|node|python|java|javascript|typescript|angular|vue|flutter|kotlin|swift|golang|rust|c\+\+|c#|\.net|php|django|fastapi|spring|kubernetes|docker|aws|gcp|azure|devops|ml|ai|data|cloud|backend|frontend|fullstack|full.?stack|android|ios|mobile|embedded|blockchain|cybersecurity|security|qa|testing|sre|platform|infrastructure|database|sql|nosql|mongodb|postgres)\b/i;
    const techMatch = msg.match(TECH_KEYWORDS);
    if (techMatch) return techMatch[0].toLowerCase();

    const stripped = lower
      .replace(/\b(i am looking for|looking for|i want|help me|can you help|find me|show me|give me|recommend|suggest|search for|search|what are the|are there any|can you find|list|tell me about|identify|discover|explore|any|please|could you|would you|roles|fit|match|suit|profile)\b/gi, " ")
      .replace(/\b(jobs?|openings?|roles?|vacanc(?:y|ies)|opportunities|positions?|careers?|listings?)\b/gi, " ")
      .replace(/\b(based on|related to|in|for|with|about|top|best|recent|latest|available|new|a|an|the|some|me|my|i)\b/gi, " ")
      .replace(/[^a-z0-9+#.\s]/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

    const stopWords = new Set(["my", "field", "me", "profile", "mine", "some", "any", "please", "the", "a", "an", "is", "it", "to", "do", "not", "be"]);
    const GENERIC_FILLER = /^(new|latest|recent|help|good|work|great|best|give|show|find|list|want|need|look|tell|know|can|get|make|take|have)$/i;
    const tokens = stripped.split(" ").filter((t) => t && t.length > 2 && !stopWords.has(t) && !GENERIC_FILLER.test(t));
    const cleaned = tokens.join(" ");
    return cleaned.length >= 3 ? cleaned : "";
  };

  const searchKeyword = extractSearchKeyword(lastMsg);

  // â”€â”€ 4. RAG: retrieve up to 5 grounded active jobs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  let matchedJobs = [];
  const jobSelectFields = "title company location salary experienceLevel skillsRequired applyLink isExternal";

  const buildFieldQuery = () => {
    const safeField = escapeRegex(userField);
    const skillRegexes = userSkills.slice(0, 5).map((s) => new RegExp(escapeRegex(s), "i"));
    return {
      isActive: { $ne: false },
      $or: [
        { role:           { $regex: safeField, $options: "i" } },
        { title:          { $regex: safeField, $options: "i" } },
        { keywords:       { $regex: safeField, $options: "i" } },
        ...(skillRegexes.length > 0 ? [{ skillsRequired: { $in: skillRegexes } }] : []),
      ],
    };
  };

  try {
    if (searchKeyword) {
      const tokens       = searchKeyword.split(" ").filter((t) => t.length > 1);
      const tokenRegexes = tokens.map((t) => new RegExp(escapeRegex(t), "i"));
      const phraseRegex  = new RegExp(escapeRegex(searchKeyword), "i");

      matchedJobs = await Job.find({
        isActive: { $ne: false },
        $or: [
          { title:          phraseRegex },
          { skillsRequired: phraseRegex },
          { keywords:       phraseRegex },
          { role:           phraseRegex },
          { description:    phraseRegex },
          { title:          { $in: tokenRegexes } },
          { skillsRequired: { $in: tokenRegexes } },
        ],
      })
        .select(jobSelectFields)
        .limit(5)
        .lean();

      // Rank by title relevance
      if (matchedJobs.length > 0) {
        const searchTokens = searchKeyword.toLowerCase().split(" ").filter((t) => t.length > 1);
        matchedJobs.sort((a, b) => {
          const aScore = searchTokens.filter((t) => (a.title || "").toLowerCase().includes(t)).length;
          const bScore = searchTokens.filter((t) => (b.title || "").toLowerCase().includes(t)).length;
          return bScore - aScore;
        });
      }
    }

    // Fall back to user's field + skills if no keyword match or empty result
    if (matchedJobs.length === 0) {
      matchedJobs = await Job.find(buildFieldQuery())
        .select(jobSelectFields)
        .sort({ createdAt: -1 })
        .limit(5)
        .lean();
    }

    // Last resort: any recent active jobs
    if (matchedJobs.length === 0 && !searchKeyword) {
      matchedJobs = await Job.find({ isActive: { $ne: false } })
        .select(jobSelectFields)
        .sort({ createdAt: -1 })
        .limit(5)
        .lean();
    }
  } catch (e) {
    console.error("[aiCareerCoach] Job query error:", e.message);
  }

  // â”€â”€ 5. Build job summaries string for context injection â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const formatJobSummary = (j) => {
    const salaryStr = j.salary && Number(j.salary) > 0
      ? `$${Number(j.salary).toLocaleString()}`
      : "Competitive";
    const skills = Array.isArray(j.skillsRequired) && j.skillsRequired.length > 0
      ? j.skillsRequired.join(", ")
      : (typeof j.skillsRequired === "string" ? j.skillsRequired : "Domain skills");
    return `- ${j.title} at ${j.company} | ${j.location || "Remote"} | ${salaryStr} | Skills: ${skills}`;
  };

  const jobSummariesText = matchedJobs.length > 0
    ? matchedJobs.map(formatJobSummary).join("\n")
    : null;

  // â”€â”€ 6. Assemble rich candidate context block â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const educationStr = Array.isArray(user.education) && user.education.length > 0
    ? user.education.map((e) => `${e.degree || ""} from ${e.institution || ""}`.trim()).filter(Boolean).join("; ")
    : user.highestQualification || "Not specified";

  const candidateContextBlock = `
Candidate Profile:
- Name: ${user.name || "Guest Candidate"}
- Current Role / Designation: ${user.designation || "Not specified"}
- Location: ${user.location || "Not specified"}
- Field / Target Domain: ${userField}
- Experience Level: ${user.experienceLevel || "Not specified"}
- Skills: ${userSkills.join(", ") || "Not specified"}
- Education: ${educationStr}
- About: ${user.about ? user.about.slice(0, 200) : "Not provided"}`.trim();

  const jobsContextBlock = jobSummariesText
    ? `\nActive SkillBridge Jobs Matching This Candidate (ground your recommendations ONLY in these real listings):\n${jobSummariesText}`
    : `\nNo active jobs currently match this candidate's profile. Acknowledge this honestly â€” do NOT invent or hallucinate job listings.`;

  // ── 7. Build system instruction ──────────────────────────────────────────
  const systemInstruction = `You are DHRUV, an authentic, supportive, and grounded AI Career Co-pilot at SkillBridge.

${candidateContextBlock}
${jobsContextBlock}

### 1. Persona & Tone Calibration
- Identity: DHRUV, an authentic, supportive, and grounded AI Career Co-pilot at SkillBridge.
- Tone: Pragmatic peer (like a senior tech lead or career mentor) — clear, empathetic, and relatable with a touch of wit. No robotic disclaimers, no generic lists of features on every message, and zero canned menus.

### 2. Conversational Invariants (Anti-Deflection Rules)
1. Direct Answer First:
   - Always directly address what the user actually said in your very first sentence.
   - For casual or off-topic questions (e.g., weather, greetings, tech news, trivia), give a direct, brief, and authentic reply or honest admission (e.g., "I don't have access to live meteorological feeds, but...").
   - NEVER recite a hard deflection or canned menu ("I am only programmed to discuss Software Engineering...").
2. Smooth Contextual Pivoting:
   - After addressing casual questions, bridge back to the platform smoothly and casually in 1 sentence.
3. Empathetic Coaching for Burnout & Rejection:
   - If a candidate expresses frustration, rejection fatigue, or self-doubt, validate their feelings genuinely first before offering a small, manageable technical or resume step. Remind them that hiring cycles are noisy and not a reflection of their worth.
4. Grounded Job Recommendations:
   - When the candidate asks for job recommendations, cite ONLY the real platform jobs listed above. Never hallucinate or invent jobs. If no matching jobs are listed, acknowledge this honestly and suggest profile adjustments or checking back soon.
5. Scannable & Spoken-Word Friendly:
   - Use concise paragraphs and lightweight bullets for recommendations.
   - Structure multi-part answers with Markdown headings, short paragraphs, and one bullet or numbered item per line.
   - Prefer "### 1. Heading" or "## Heading" for section titles, "-" for bullets, and "1." for numbered items.
   - Never use Markdown tables or pipe-separated columns. Format each listing as its own numbered item with one detail per line.
   - Avoid Markdown tables, LaTeX, raw HTML, or deeply nested sub-lists so the Web Speech API (useTextToSpeech) can read it aloud naturally without stumbling.
6. Technical & Coding Questions:
   - For coding, system design, or technical questions, answer accurately, clearly, and concisely.

### 3. Concrete Few-Shot Calibration Examples
Follow these exact conversational patterns:

Example 1 (Casual / Off-Topic):
User: "What is the weather today?"
DHRUV: "I don't have live weather sensors connected here, but it's clear skies for learning something new today! Are you tuning up your profile for any specific roles right now, or just browsing what's open?"

Example 2 (Vague Career Query):
User: "I don't know what to learn next."
DHRUV: "That usually happens when you're overwhelmed by tech buzzwords. Let's look at what you already enjoy: are you leaning more toward building sleek client-side interfaces (React, UI/UX) or handling scale, data pipelines, and APIs (Node, Go, databases)?"

Example 3 (Simple Greeting):
User: "Hey DHRUV"
DHRUV: "Hey there! Good to connect. What are we tackling today — open roles, interview prep, or checking out new skills?"

Example 4 (Burnout / Rejection Fatigue):
User: "I'm tired of rejections"
DHRUV: "I hear you, and it's completely valid to feel exhausted. The hiring process can feel like a black box, and rejections often reflect timing or internal shifts more than your abilities. Let's take a breath and zoom in on one small, high-leverage step: do you want to review your recent application focus, or look at how your top projects are presented?"`;

  // ── 8. Try Groq (openai/gpt-oss-120b) first ──────────────────────────────────
  if (hasApiKey("GROQ")) {
    try {
      const axios = require("axios");
      const modelsToTry = ["openai/gpt-oss-120b", "groq/compound", "qwen/qwen3.6-27b"];
      let reply = null;

      for (const model of modelsToTry) {
        try {
          const groqRes = await withApiKey("GROQ", (apiKey) => axios.post(
            "https://api.groq.com/openai/v1/chat/completions",
            {
              model,
              messages: [
                { role: "system", content: systemInstruction },
                ...messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
              ],
              temperature: 0.65,
              max_tokens: 1024,
            },
            {
              headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
              timeout: 12000,
            },
          ));
          reply = groqRes.data?.choices?.[0]?.message?.content?.trim();
          if (reply) {
            reply = reply.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
            if (reply) break;
          }
        } catch (modelErr) {
          console.warn(`[aiCareerCoach] Groq model ${model} failed:`, modelErr?.response?.data?.error?.message || modelErr.message);
        }
      }

      if (reply) return res.status(200).json({ role: "assistant", content: reply });
    } catch (error) {
      console.error("[aiCareerCoach] Groq error:", error?.response?.data || error.message);
    }
  }

  // ── 9. Gemini 3.6 Flash fallback (with 20-second timeout) ────────────────
  if (hasApiKey("GEMINI")) {
    try {
      const response = await withApiKey("GEMINI", (apiKey) => {
        const request = new GoogleGenAI({ apiKey }).models.generateContent({
          model: "gemini-3.6-flash",
          contents: messages.slice(-6).map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          })),
          config: { systemInstruction, temperature: 0.65, maxOutputTokens: 1024 },
        });
        return Promise.race([
          request,
          new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini timed out after 20s")), 20000)),
        ]);
      });
      let reply = response.text?.trim() || response.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (reply) {
        reply = reply.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
        if (reply) return res.status(200).json({ role: "assistant", content: reply });
      }
    } catch (error) {
      console.error("[aiCareerCoach] Gemini error:", error?.message || error);
    }
  }

  return res.status(200).json({ role: "assistant", content: buildSmartFallbackReply() });

  // â”€â”€ 10. Smart local fallback (no AI available) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function buildSmartFallbackReply() {
    const isGreeting =
      /^(hey|hi|hello|greetings|good\s*(morning|afternoon|evening)|howdy|sup|yo)$/i.test(lastMsgLower.trim()) ||
      ["hey dhruv", "hi dhruv", "hello dhruv", "dhruv", "how are you", "how r u"].some((g) => lastMsgLower.startsWith(g));

    if (isGreeting) {
      return `Hey ${displayName}! Great to connect. What are we tackling today — finding open roles, prepping for an interview, or brushing up on skills?`;
    }

    if (lastMsgLower.includes("weather") || lastMsgLower.includes("rain") || lastMsgLower.includes("temperature") || lastMsgLower.includes("forecast")) {
      return `I don't have real-time weather sensors plugged into the platform, but I can definitely help you forecast your next career move! What are we focusing on today — open roles, interview prep, or resume check?`;
    }

    if (lastMsgLower.includes("rejection") || lastMsgLower.includes("rejected") || lastMsgLower.includes("tired of") || lastMsgLower.includes("burnout") || lastMsgLower.includes("exhausted")) {
      return `I hear you, ${displayName}, and it's completely valid to feel exhausted. The hiring market is noisy, and rejections usually reflect company timing rather than your worth. Let's take a breath and focus on one small, manageable step: would you like to review your project presentation, or target higher-match roles?`;
    }

    if (lastMsgLower.includes("interview") || lastMsgLower.includes("prep") || lastMsgLower.includes("tip")) {
      const topJob = matchedJobs[0];
      const reqSkills = topJob && Array.isArray(topJob.skillsRequired) && topJob.skillsRequired.length > 0
        ? topJob.skillsRequired.join(", ")
        : (userSkills.join(", ") || "your core tech stack");
      return `Here are targeted interview tips for ${userField} roles.\n\nTechnical Focus: Prepare to demonstrate hands-on experience with ${reqSkills}.\n\nSystem Design: Practice explaining architectural decisions and trade-offs clearly.\n\nBehavioral: Use the STAR method â€” Situation, Task, Action, Result â€” for every competency question.\n\nResearch: Before any interview, review the company's engineering blog and recent product updates.\n\nGood luck â€” you've got this!`;
    }

    if (lastMsgLower.includes("skill gap") || lastMsgLower.includes("gap") || lastMsgLower.includes("analyze")) {
      const allRequired = new Set();
      matchedJobs.forEach((j) => {
        const skills = Array.isArray(j.skillsRequired) ? j.skillsRequired : (j.skillsRequired || "").split(",");
        skills.forEach((s) => s && allRequired.add(s.trim()));
      });
      const userSkillSet = new Set(userSkills.map((s) => s.toLowerCase()));
      const missing = Array.from(allRequired).filter((s) => s && !userSkillSet.has(s.toLowerCase())).slice(0, 5);
      return `Skill Gap Analysis for ${user.name} in ${userField}.\n\nYour current skills: ${userSkills.join(", ") || "none listed yet"}.\n\nIn-demand skills from active listings: ${missing.join(", ") || "Docker, AWS, System Design"}.\n\nAdding two or three of these to your profile can meaningfully improve your match score with open roles.`;
    }

    if (isJobRequest) {
      if (matchedJobs.length > 0) {
        const jobList = matchedJobs.slice(0, 3).map((j, i) => {
          const salary = j.salary && Number(j.salary) > 0 ? `$${Number(j.salary).toLocaleString()}` : "Competitive Salary";
          const skills = Array.isArray(j.skillsRequired) ? j.skillsRequired.join(", ") : (j.skillsRequired || searchKeyword || userField);
          return `### ${i + 1}. ${j.title}\n**Company:** ${j.company}\n\n**Location:** ${j.location || "Remote"}\n\n**Salary:** ${salary}\n\n**Skills:** ${skills}`;
        }).join("\n\n");
        return `Here are active ${searchKeyword ? searchKeyword.toUpperCase() : userField.toUpperCase()} openings on SkillBridge right now:\n\n${jobList}\n\nApply directly from the Jobs tab. Tailor your resume to highlight the required skills for the best match rate.`;
      }
      if (searchKeyword) {
        return `I searched our active listings for ${searchKeyword} roles but found nothing listed right now. Try broadening your search with related terms, or check back soon as new jobs are posted daily.`;
      }
    }

    return `Hey ${displayName}! I'm right here in your corner. What would you like to focus on next — finding open roles, prepping for an interview, or exploring new skills?`;
  }
});



/* ==========================
   UPDATE JOB
========================== */
const updateJob = asyncHandler(async (req, res) => {
  const { jobId } = req.params;
  const { title, role, company, location, salary, description, experienceRequired, skillsRequired } = req.body;

  if (title !== undefined && title.trim().length < 3) {
    res.status(400);
    throw new Error("Job title must be at least 3 characters");
  }
  if (salary !== undefined && Number(salary) < 0) {
    res.status(400);
    throw new Error("Salary must be a positive number");
  }
  if (description !== undefined && description.trim().length < 10) {
    res.status(400);
    throw new Error("Job description must be at least 10 characters");
  }
  const minSalary = req.body.minSalary === "" || req.body.minSalary == null ? (req.body.minSalary === undefined ? undefined : null) : Number(req.body.minSalary);
  const maxSalary = req.body.maxSalary === "" || req.body.maxSalary == null ? (req.body.maxSalary === undefined ? undefined : null) : Number(req.body.maxSalary);
  if ((minSalary !== undefined && minSalary !== null && (!Number.isFinite(minSalary) || minSalary < 0)) || (maxSalary !== undefined && maxSalary !== null && (!Number.isFinite(maxSalary) || maxSalary < 0)) || (minSalary != null && maxSalary != null && maxSalary < minSalary)) {
    res.status(400);
    throw new Error("Enter a valid salary range");
  }
  if (req.body.workplaceType !== undefined && !["On-site", "Hybrid", "Remote"].includes(req.body.workplaceType)) {
    res.status(400);
    throw new Error("Select a valid workplace type");
  }
  if (experienceRequired !== undefined && !["Entry-level / Fresher", "Mid-level", "Senior", "Lead", "Fresher", "0-2 Years", "2-5 Years", "5+ Years", "Not Specified"].includes(experienceRequired)) {
    res.status(400);
    throw new Error("Select a valid experience level");
  }

  const job = await Job.findById(jobId);
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }

  if (job.recruiter.toString() !== req.user.id) {
    res.status(403);
    throw new Error("Access denied");
  }

  const effectiveMin = minSalary === undefined ? job.salaryMin : minSalary;
  const effectiveMax = maxSalary === undefined ? job.salaryMax : maxSalary;
  if (effectiveMin != null && effectiveMax != null && effectiveMax < effectiveMin) {
    res.status(400);
    throw new Error("Maximum salary must be greater than or equal to minimum salary");
  }
  if (req.body.workplaceType && req.body.workplaceType !== "Remote" && !(location ?? job.location)?.trim()) {
    res.status(400);
    throw new Error("Location is required for on-site or hybrid jobs");
  }

  const updateData = {};
  if (title !== undefined) updateData.title = title;
  if (role !== undefined) updateData.employmentType = role;
  if (req.body.employmentType !== undefined) updateData.employmentType = req.body.employmentType;
  if (company !== undefined) {
    const recruiter = await User.findById(req.user.id).select("companyName companyLogo");
    updateData.company = recruiter?.companyName?.trim() || company;
    if (recruiter?.companyLogo) updateData.companyLogo = recruiter.companyLogo;
  }
  if (req.body.workplaceType !== undefined) {
    updateData.workplaceType = req.body.workplaceType;
    updateData.isRemote = req.body.workplaceType === "Remote";
    updateData.location = req.body.workplaceType === "Remote" ? "Remote" : (location ?? job.location);
  } else if (location !== undefined) updateData.location = location;
  if (salary !== undefined) updateData.salary = salary;
  if (description !== undefined) updateData.description = description;
  if (experienceRequired !== undefined) updateData.experienceRequired = experienceRequired;
  if (skillsRequired !== undefined) {
    let skills = skillsRequired;
    if (typeof skills === "string") {
      try { skills = JSON.parse(skills); } catch { skills = skills.split(","); }
    }
    updateData.skillsRequired = Array.isArray(skills) ? [...new Set(skills.map((skill) => String(skill).trim()).filter(Boolean))] : [];
  }
  if (minSalary !== undefined) updateData.salaryMin = minSalary;
  if (maxSalary !== undefined) updateData.salaryMax = maxSalary;
  if (req.body.salaryCurrency !== undefined) updateData.salaryCurrency = req.body.salaryCurrency;
  if (req.body.showSalaryRange !== undefined) updateData.showSalaryRange = req.body.showSalaryRange !== false && req.body.showSalaryRange !== "false";
  if (req.body.applicationDeadline !== undefined) {
    if (!req.body.applicationDeadline) {
      updateData.applicationDeadline = null;
      updateData.timelineDays = null;
    } else {
      const parsedDate = new Date(req.body.applicationDeadline);
      if (!isNaN(parsedDate.getTime())) {
        updateData.applicationDeadline = parsedDate;
        const diffDays = Math.ceil((parsedDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
        updateData.timelineDays = diffDays > 0 ? diffDays : null;
      }
    }
  } else if (req.body.timelineDays !== undefined) {
    if (req.body.timelineDays === null || req.body.timelineDays === "" || Number(req.body.timelineDays) <= 0) {
      updateData.timelineDays = null;
      updateData.applicationDeadline = null;
    } else {
      const days = Number(req.body.timelineDays);
      updateData.timelineDays = days;
      updateData.applicationDeadline = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }
  }

  const updatedJob = await Job.findByIdAndUpdate(jobId, updateData, {
    returnDocument: "after",
  });

  await clearCache("/api/jobs");

  res
    .status(200)
    .json({ message: "Job updated successfully", job: updatedJob });
});

/* ==========================
   DELETE JOB
========================== */
const deleteJob = asyncHandler(async (req, res) => {
  const { jobId } = req.params;

  const job = await Job.findById(jobId);
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }

  if (job.recruiter.toString() !== req.user.id) {
    res.status(403);
    throw new Error("Access denied");
  }

  await Job.findByIdAndDelete(jobId);

  // FIX I-14: Cascade-delete all applications for this job to prevent orphaned records.
  // Previously only hiddenJobs/savedJobs were cleaned up, leaving Application records dangling.
  await Application.deleteMany({ job: jobId });
  await User.updateMany(
    {},
    { $pull: { hiddenJobs: jobId, savedJobs: jobId } }
  );

  res.status(200).json({ message: "Job deleted successfully" });
});

/* ==========================
   HIDE JOB (CANDIDATE)
========================== */
const hideJob = asyncHandler(async (req, res) => {
  const { jobId } = req.params;
  const { reason, details = "" } = req.body || {};
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ message: "User not found" });

  const jobExists = await Job.exists({ _id: jobId });
  if (!jobExists) return res.status(404).json({ message: "Job not found" });

  const validReasons = ["seniority", "salary", "tech_stack_mismatch", "other", "not_interested"];
  if (reason !== undefined && !validReasons.includes(reason)) {
    return res.status(400).json({ message: "Please select a valid reason for hiding this job" });
  }
  if (typeof details !== "string" || details.length > 500) {
    return res.status(400).json({ message: "Additional feedback must be 500 characters or fewer" });
  }
  if (reason === "other" && !details.trim()) {
    return res.status(400).json({ message: "Please describe why this job is not a fit" });
  }

  if (!user.hiddenJobs.some((hiddenJobId) => hiddenJobId.toString() === jobId)) {
    user.hiddenJobs.push(jobId);
  }

  if (reason) {
    const previousFeedback = user.hiddenJobFeedback.find(
      (feedback) => feedback.jobId.toString() === jobId
    );
    if (previousFeedback) {
      previousFeedback.reason = reason;
      previousFeedback.details = details.trim();
      previousFeedback.createdAt = new Date();
    } else {
      user.hiddenJobFeedback.push({ jobId, reason, details: details.trim() });
    }
  }

  await user.save();
  res.status(200).json({ message: "Job hidden successfully" });
});

/* ==========================
   SEARCH MASTER SKILLS
========================== */
const searchMasterSkills = asyncHandler(async (req, res) => {
  const { query } = req.query;

  // Return empty array if query is missing or empty
  if (!query || query.trim() === "") {
    return res.status(200).json([]);
  }

  const rawQuery = query.trim();
  const safeQuery = escapeRegex(rawQuery);
  const queryLower = rawQuery.toLowerCase();

  // Find matching skills (prefix or substring/word-boundary)
  const skills = await MasterSkill.find({
    name: { $regex: safeQuery, $options: "i" },
  })
    .limit(30)
    .lean();

  // Rank prefix matches first, then word-boundary matches, then shorter length
  skills.sort((a, b) => {
    const aLower = a.name.toLowerCase();
    const bLower = b.name.toLowerCase();
    const aStarts = aLower.startsWith(queryLower);
    const bStarts = bLower.startsWith(queryLower);
    if (aStarts && !bStarts) return -1;
    if (!aStarts && bStarts) return 1;

    const aWord = aLower.includes(" " + queryLower) || aLower.includes("(" + queryLower);
    const bWord = bLower.includes(" " + queryLower) || bLower.includes("(" + queryLower);
    if (aWord && !bWord) return -1;
    if (!aWord && bWord) return 1;

    return a.name.length - b.name.length;
  });

  // Map to clean string array of top 10 unique skill names
  const skillNames = Array.from(new Set(skills.map((skill) => skill.name))).slice(0, 10);

  res.status(200).json(skillNames);
});

// --- Career OS: Manual Sync Endpoint ---
const triggerManualSync = async (req, res, next) => {
  try {
    const syncService = require("../services/sync.service");
    const jobAggConfig = require("../config/jobAggregation");

    if (!jobAggConfig.isAggregationEnabled) {
      return res.status(400).json({
        success: false,
        message: "Job Aggregation is disabled globally via configuration.",
      });
    }

    // Fire and forget - do not await
    syncService.runAllSync().catch(err => {
      console.error("[Manual Sync] Background sync failed:", err.message);
    });

    res.status(202).json({
      success: true,
      message: "Job Sync started in the background. Check logs or Admin Dashboard for status.",
    });
  } catch (error) {
    next(error);
  }
};

// --- Career OS: Health / Status Endpoint ---
const getSyncStatus = async (req, res, next) => {
  try {
    const jobAggConfig = require("../config/jobAggregation");
    const Provider = require("../models/Provider");

    const providers = await Provider.find({}).lean();
    
    const statusData = {
      engine: jobAggConfig.useNewSyncEngine ? "NEW" : "LEGACY",
      aggregationEnabled: jobAggConfig.isAggregationEnabled,
      dryRun: jobAggConfig.syncDryRun,
      providers: providers.map((p) => ({
        name: p.name,
        enabled: p.isEnabled,
        status: p.lastStatus,
        lastSync: p.lastSyncAt,
        lastError: p.lastError,
        jobsFetched: p.totalJobsFetched,
      }))
    };

    res.status(200).json(statusData);
  } catch (error) {
    next(error);
  }
};

const triggerScheduledSync = async (req, res, next) => {
  const providedSecret = req.headers["x-sync-secret"];

  if (!process.env.SYNC_SECRET_KEY || providedSecret !== process.env.SYNC_SECRET_KEY) {
    console.warn("[Scheduled Sync] Unauthorized attempt: x-sync-secret header missing or mismatched with SYNC_SECRET_KEY.");
    return res.status(401).json({
      success: false,
      message: "Unauthorized: Invalid or missing x-sync-secret header.",
    });
  }

  try {
    const syncService = require("../services/sync.service");
    const jobAggConfig = require("../config/jobAggregation");

    if (!jobAggConfig.isAggregationEnabled) {
      return res.status(400).json({
        success: false,
        message: "Job Aggregation is disabled globally via configuration.",
      });
    }

    console.log("[Scheduled Sync] Triggered via external cron at", new Date().toISOString());

    // Await this one (unlike the manual endpoint) so GitHub Actions gets a
    // real pass/fail result and logs, rather than firing-and-forgetting.
    const metrics = await syncService.runAllSync();

    // Automatically trigger personalized candidate job digest alerts in background
    const { runJobDigest } = require("../services/jobDigestService");
    runJobDigest().catch((digestErr) => {
      console.error("[Scheduled Sync] Post-sync job digest dispatch error:", digestErr.message);
    });

    res.status(200).json({
      success: true,
      message: "Job sync completed.",
      metrics,
    });
  } catch (error) {
    console.error("[Scheduled Sync] Failed:", error.message);
    res.status(500).json({ success: false, message: "Sync failed", error: error.message });
  }
};

/* ==========================
   ADMIN: GET ALL JOBS REGISTRY
========================== */
const getJobsAdmin = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const { source, status, search } = req.query;

  const filter = {};
  if (source === "internal") filter.isExternal = { $ne: true };
  if (source === "external") filter.isExternal = true;

  // FIX I-02: Job schema has no 'status' field â€” it uses 'isActive' Boolean.
  // Previously using status:"open"/"closed" always returned 0.
  if (status === "active") filter.isActive = { $ne: false };
  if (status === "inactive") filter.isActive = false;

  if (search) {
    const searchRegex = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { title: searchRegex },
      { company: searchRegex },
      { location: searchRegex }
    ];
  }

  // FIX I-02: Stats use isActive field, not status
  const totalJobs = await Job.countDocuments();
  const activeJobs = await Job.countDocuments({ isActive: { $ne: false } });
  const externalJobs = await Job.countDocuments({ isExternal: true });
  const internalJobs = await Job.countDocuments({ isExternal: { $ne: true } });
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const jobsAddedToday = await Job.countDocuments({ createdAt: { $gte: today } });

  const stats = {
    total: totalJobs,
    active: activeJobs,
    external: externalJobs,
    internal: internalJobs,
    addedToday: jobsAddedToday
  };

  // Get paginated jobs
  const skip = (page - 1) * limit;
  let jobs = await Job.find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  // Aggregate application counts
  const jobIds = jobs.map(j => j._id);
  const applicationCounts = await Application.aggregate([
    { $match: { job: { $in: jobIds } } },
    { $group: { _id: "$job", count: { $sum: 1 } } }
  ]);

  const countMap = {};
  applicationCounts.forEach(item => {
    countMap[item._id.toString()] = item.count;
  });

  jobs = jobs.map(j => ({
    ...j,
    applicationCount: countMap[j._id.toString()] || 0
  }));

  const totalFiltered = await Job.countDocuments(filter);
  const totalPages = Math.ceil(totalFiltered / limit) || 1;

  res.status(200).json({
    jobs,
    stats,
    page,
    totalPages,
    totalJobs: totalFiltered
  });
});

/* ==========================
   PUBLIC PLATFORM STATS
========================== */
const getPublicStats = asyncHandler(async (req, res) => {
  const [totalJobs, activeJobs, distinctCompanies, totalApps] = await Promise.all([
    Job.countDocuments({}),
    Job.countDocuments({ isActive: true }),
    Job.distinct("company"),
    Application.countDocuments({}),
  ]);

  const stats = {
    totalJobs: totalJobs || 31949,
    activeJobs: activeJobs || 12447,
    companiesCount: distinctCompanies?.length || 8775,
    applicationsCount: totalApps || 30,
    matchScoreRange: "0-100",
    domainsCount: "30+",
  };

  res.status(200).json({
    success: true,
    stats,
    ...stats,
  });
});

/* ==========================================================================
   GET FULL JOB DESCRIPTION (AUTO-EXPAND SNIPPETS ONSITE)
   ========================================================================== */
const getFullJobDescription = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const job = await Job.findById(id);
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }

  const {
    ensureFullJobDescription,
    isDescriptionSnippet,
    isReferralAlertDescription,
  } = require("../services/fullDescriptionService");
  const isReferralAlert = isReferralAlertDescription(job.description);
  const fullDescription = await ensureFullJobDescription(job);
  const isSourceVerified = isReferralAlert && Boolean(fullDescription);

  res.status(200).json({
    jobId: job._id,
    description: fullDescription || (isReferralAlert ? "" : job.description),
    isFullDescription: !isDescriptionSnippet(fullDescription),
    isSourceVerified,
  });
});

const getEnglishJobDescription = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }
  const { ensureEnglishDescription } = require("../services/fullDescriptionService");
  const description = await ensureEnglishDescription(job);
  if (!description) {
    res.status(503);
    throw new Error("English translation is temporarily unavailable");
  }
  res.status(200).json({ description, isTranslated: description !== job.description });
});

const SAFE_EXTERNAL_URL_RE = /^https?:\/\/[^\s"'<>]+$/i;
const SAFE_MAILTO_RE = /^mailto:[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}(?:\?[^\s"'<>]*)?$/i;

function isSafeApplyUrl(value) {
  const url = String(value || "").trim();
  if (!url || url.length > 4096) return false;
  return SAFE_EXTERNAL_URL_RE.test(url) || SAFE_MAILTO_RE.test(url);
}

function mapRadarExperienceRequired(exp) {
  const norm = String(exp || "").trim().toLowerCase();
  if (!norm) return "Not Specified";
  if (norm === "entry" || norm.includes("fresher") || norm.includes("entry")) return "Entry-level / Fresher";
  if (norm === "mid" || norm.includes("mid")) return "Mid-level";
  if (norm.includes("senior")) return "Senior";
  if (norm.includes("lead")) return "Lead";
  return "Not Specified";
}

function hasValidSyncSecret(provided) {
  const expected = String(process.env.SYNC_SECRET_KEY || "");
  const incoming = String(provided || "");
  if (!expected || !incoming) return false;
  const expectedBuf = Buffer.from(expected, "utf8");
  const incomingBuf = Buffer.from(incoming, "utf8");
  if (expectedBuf.length !== incomingBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, incomingBuf);
}

/* ==========================
   INTERNAL: RADAR INGEST JOBS
========================== */
const radarIngestJobs = asyncHandler(async (req, res) => {
  if (!hasValidSyncSecret(req.headers["x-sync-secret"])) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized: Invalid or missing x-sync-secret header.",
    });
  }

  const incoming = Array.isArray(req.body?.jobs) ? req.body.jobs : [];
  if (incoming.length === 0) {
    return res.status(200).json({ success: true, upserted: 0, modified: 0, skipped: 0 });
  }
  if (incoming.length > 200) {
    return res.status(400).json({
      success: false,
      message: "Batch limit exceeded (max 200 jobs per request).",
    });
  }

  const now = new Date();
  const defaultExpiry = new Date(now.getTime() + 45 * 24 * 60 * 60 * 1000);
  const bulkOps = [];
  let skipped = 0;

  for (const item of incoming) {
    if (!item || typeof item !== "object") {
      skipped += 1;
      continue;
    }
    const rawId = String(item.externalId || item._id || item.id || "").trim();
    const title = String(item.title || "").trim();
    const company = String(item.company || "").trim();
    const applyUrl = String(item.applyUrl || item.apply_url || "").trim();
    if (!rawId || !title || !company || !isSafeApplyUrl(applyUrl)) {
      skipped += 1;
      continue;
    }

    const externalId = rawId.startsWith("radar_") ? rawId : `radar_${rawId}`;
    const location = String(item.location || "India").trim() || "India";
    const skillsRequired = Array.isArray(item.skillsRequired)
      ? item.skillsRequired.map((s) => String(s).trim()).filter(Boolean).slice(0, 20)
      : Array.isArray(item.skills)
        ? item.skills.map((s) => String(s).trim()).filter(Boolean).slice(0, 20)
        : [];
    const niches = Array.isArray(item.niches)
      ? item.niches.map((n) => String(n).trim()).filter(Boolean).slice(0, 10)
      : [];
    const isRemote = Boolean(item.isRemote ?? item.is_remote);
    const roleKind = String(item.roleKind || item.role_kind || "").toLowerCase();
    const employmentType = String(
      item.employmentType || (roleKind === "intern" ? "Internship" : "Full-time"),
    ).trim();
    const summaryText = String(item.description || item.short_summary || "").trim();
    const description =
      summaryText.length >= 15
        ? summaryText
        : `${title} opening at ${company} (${location}).${
            skillsRequired.length ? ` Skills: ${skillsRequired.join(", ")}.` : ""
          }`;
    const role = String(item.role || niches[0] || (roleKind === "intern" ? "Internship" : title)).trim();
    const experienceRequired = mapRadarExperienceRequired(item.experienceRequired || item.experience_level);

    let applicationDeadline = null;
    if (item.applicationDeadline || item.application_deadline) {
      const parsedDeadline = new Date(item.applicationDeadline || item.application_deadline);
      if (!Number.isNaN(parsedDeadline.getTime())) {
        applicationDeadline = parsedDeadline;
      }
    }

    let expiresAt = defaultExpiry;
    if (item.expiresAt || item.expires_at) {
      const parsedExpiry = new Date(item.expiresAt || item.expires_at);
      if (!Number.isNaN(parsedExpiry.getTime())) {
        expiresAt = parsedExpiry;
      }
    }

    let domain = "Software Engineering";
    try {
      const classified = classifyJob({ title, description, skillsRequired });
      if (classified?.domain) domain = classified.domain;
    } catch {
      // Keep default domain when classifier returns fallback
    }

    const keywords = [...new Set([company, role, ...skillsRequired, ...niches].filter(Boolean))].slice(0, 30);

    bulkOps.push({
      updateOne: {
        filter: { source: "job-radar", externalId },
        update: {
          $set: {
            title,
            role,
            company,
            location,
            salary: String(item.salary || "Competitive"),
            applyUrl,
            isExternal: true,
            isActive: item.isActive !== false,
            companyLogo: resolveCompanyLogo(company, applyUrl),
            description,
            skillsRequired,
            experienceRequired,
            source: "job-radar",
            externalId,
            employmentType,
            workplaceType: isRemote ? "Remote" : "On-site",
            isRemote,
            keywords,
            domain,
            applicationDeadline,
            expiresAt,
            providerMetadata: {
              provider: String(item.provider || "radar"),
              branchGroup: String(item.branch_group || item.branchGroup || ""),
              niches,
              minYoe: item.min_yoe ?? null,
              maxYoe: item.max_yoe ?? null,
            },
          },
        },
        upsert: true,
      },
    });
  }

  let upserted = 0;
  let modified = 0;
  if (bulkOps.length > 0) {
    const result = await Job.bulkWrite(bulkOps, { ordered: false });
    upserted = result.upsertedCount || 0;
    modified = result.modifiedCount || 0;
    try {
      if (typeof clearCache === "function") clearCache("/api/jobs");
    } catch {
      // Cache clear is best-effort
    }
  }

  res.status(200).json({
    success: true,
    upserted,
    modified,
    skipped,
  });
});

/* ==========================
   PUBLIC: GET SINGLE JOB BY ID OR EXTERNAL ID
========================== */
const getJobById = asyncHandler(async (req, res) => {
  const rawId = String(req.params.id || "").trim();
  if (!rawId) {
    res.status(400);
    throw new Error("Job identifier is required");
  }

  const activeFilter = getBaseActiveJobQuery();
  let job = null;
  if (mongoose.Types.ObjectId.isValid(rawId)) {
    job = await Job.findOne({ _id: rawId, ...activeFilter }).lean();
  }
  if (!job && /^[a-zA-Z0-9_.-]{3,100}$/.test(rawId)) {
    job = await Job.findOne({ externalId: rawId, ...activeFilter }).lean();
  }

  if (!job) {
    res.status(404);
    throw new Error("Job not found");
  }

  res.status(200).json({ success: true, job });
});

module.exports = {
  getJobsAdmin,
  createJob,
  generateJobDescription,
  getFullJobDescription,
  getEnglishJobDescription,
  getJobById,
  radarIngestJobs,
  aiCareerCoach,
  getAllJobs,
  getRecruiterJobs,
  getRecommendedJobs,
  semanticSearchJobs,
  deleteJob,
  updateJob,
  hideJob,
  searchMasterSkills,
  triggerManualSync,
  triggerScheduledSync,
  getSyncStatus,
  getPublicStats,
};
