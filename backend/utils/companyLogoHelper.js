/**
 * Enterprise Company Logo Helper & Auto-Resolution Engine
 * Powered by Google's Global Favicon CDN (gstatic.com):
 * - 100% Gmail Image Proxy Compatible (No rate limits, no Cloudflare anti-bot blocks)
 * - Globally distributed, high-speed, returns 128x128 PNGs
 * - Handles custom recruiter uploads (Cloudinary/S3) as well as automated domain mapping
 */

const VERIFIED_ENTERPRISE_MAP = {
  "google": "https://avatars.githubusercontent.com/u/1342004?s=200&v=4",
  "microsoft": "https://avatars.githubusercontent.com/u/6154722?s=200&v=4",
  "microsoft corporation": "https://avatars.githubusercontent.com/u/6154722?s=200&v=4",
  "amazon": "https://avatars.githubusercontent.com/u/859467?s=200&v=4",
  "apple": "https://icon.horse/icon/apple.com",
  "meta": "https://avatars.githubusercontent.com/u/69631?s=200&v=4",
  "meta platforms": "https://avatars.githubusercontent.com/u/69631?s=200&v=4",
  "facebook": "https://avatars.githubusercontent.com/u/69631?s=200&v=4",
  "netflix": "https://avatars.githubusercontent.com/u/1429010?s=200&v=4",
  "spotify": "https://avatars.githubusercontent.com/u/251374?s=200&v=4",
  "uber": "https://avatars.githubusercontent.com/u/327277?s=200&v=4",
  "airbnb": "https://avatars.githubusercontent.com/u/698437?s=200&v=4",
  "stripe": "https://avatars.githubusercontent.com/u/856813?s=200&v=4",
  "databricks": "databricks.com",
  "datadog": "datadoghq.com",
  "tcs": "tcs.com",
  "tata consultancy services": "tcs.com",
  "infosys": "infosys.com",
  "infosys limited": "infosys.com",
  "infosys consulting": "infosys.com",
  "wipro": "wipro.com",
  "accenture": "accenture.com",
  "cognizant": "cognizant.com",
  "capgemini": "capgemini.com",
  "capgemini engineering": "capgemini.com",
  "deloitte": "deloitte.com",
  "ibm": "ibm.com",
  "cisco": "cisco.com",
  "intel": "intel.com",
  "nvidia": "nvidia.com",
  "oracle": "oracle.com",
  "salesforce": "salesforce.com",
  "hcl": "hcltech.com",
  "hcltech": "hcltech.com",
  "hcl technologies": "hcltech.com",
  "tech mahindra": "techmahindra.com",
  "persistent systems": "persistent.com",
  "firstsource": "firstsource.com",
  "firstsource solutions": "firstsource.com",
  "barclays": "barclays.com",
  "hsbc": "hsbc.com",
  "jpmorgan": "jpmorganchase.com",
  "jpmorgan chase": "jpmorganchase.com",
  "jp morgan": "jpmorganchase.com",
  "goldman sachs": "goldmansachs.com",
  "morgan stanley": "morganstanley.com",
  "kpmg": "kpmg.com",
  "kpmg india": "kpmg.com",
  "ey": "ey.com",
  "ey (ernst & young)": "ey.com",
  "ernst & young": "ey.com",
  "pwc": "pwc.com",
  "pricewaterhousecoopers": "pwc.com",
  "swiggy": "swiggy.com",
  "abb": "abb.com",
  "abb india": "abb.com",
  "abb group": "abb.com",
  "kiwi": "gokiwi.in",
  "ridecell": "ridecell.com",
  "sculptsoft": "sculptsoft.com",
  "credgenics": "credgenics.com",
  "appbrew": "appbrew.tech",
  "aiqon": "aiqon.in",
  "tekworks": "tekworks.in",
  "klimb": "klimb.io",
  "flipkart": "flipkart.com",
  "flipkart minutes": "flipkart.com",
  "snowflake": "snowflake.com",
  "acclime": "acclime.com",
  "acclime india": "acclime.com",
  "rentomojo": "rentomojo.com",
  "codemonk": "codemonk.io",
  "babaclick": "babaclick.com",
  "vanco ai": "vanco.ai",
  "vanco": "vanco.ai",
  "innoventes": "innoventestech.com",
  "innoventes technologies": "innoventestech.com",
  "stitch": "stitch.co",
  "stitch financial technologies": "stitch.co",
  "blinkit": "blinkit.com",
  "stan": "getstan.app",
  "hevo data": "hevodata.com",
  "hevo": "hevodata.com",
  "larsen & toubro (l&t)": "larsentoubro.com",
  "larsen & toubro": "larsentoubro.com",
  "l&t": "larsentoubro.com",
  "rupeek": "rupeek.com",
  "stratzy ai": "stratzy.in",
  "stratzy": "stratzy.in",
  "videosdk": "videosdk.live",
  "videosdk.live": "videosdk.live",
  "bureau": "bureau.id",
  "keploy": "keploy.io",
  "nasdaq": "nasdaq.com",
  "centraal bureau voor de statistiek": "cbs.nl",
  "cbs": "cbs.nl",
  "trigent": "trigent.com",
  "trigent software": "trigent.com",
  "trigent software private limited": "trigent.com",
  "rotzinger": "rotzingergroup.com",
  "rotzinger group": "rotzingergroup.com",
  "swisspeak": "swisspeak.com",
  "swisspeak partners": "swisspeak.com",
  "swisspeak partners gmbh": "swisspeak.com",
  "mistral.ai": "mistral.ai",
  "mistral": "mistral.ai",
  "canonical": "canonical.com",
  "hp": "hp.com",
  "exl": "exlservice.com",
  "genpact": "genpact.com",
  "zensar technologies": "zensar.com",
  "ust": "ust.com",
  "birlasoft": "birlasoft.com",
  "coforge": "coforge.com",
  "bosch group": "bosch.com",
  "bosch": "bosch.com",
  "hexaware technologies": "hexaware.com",
  "hexaware": "hexaware.com",
  "target": "target.com",
  "unacademy": "unacademy.com",
  "jio": "jio.com",
  "paytm": "paytm.com",
  "servicenow": "servicenow.com",
  "airtel": "airtel.in",
  "yellow.ai": "yellow.ai",
  "yellow ai": "yellow.ai",
  "inito": "inito.com",
  "gocomet": "gocomet.com",
  "snapdeal": "snapdeal.com",
  "nxtpe": "nxtpe.com",
  "hackerrank": "hackerrank.com",
  "hook": "hookmusic.com",
  "hook music": "hookmusic.com",
  "aftershoot": "aftershoot.com",
  "nudge": "nudgenow.com",
  "provana": "provana.com",
  "vaidam": "vaidam.com",
  "vaidam health": "vaidam.com",
  "the economic times": "economictimes.indiatimes.com",
  "economic times": "economictimes.indiatimes.com",
  "simviz labs": "simvizlabs.com",
  "simviz": "simvizlabs.com",
  "rinnovar": "rinnovar.com",
  "tndrr": "tndrr.in",
  "green portfolio": "greenportfolio.co",
  "voyado": "voyado.com",
  "algouniversity": "github.com",
  "smallest.ai": "smallest.ai",
  "es magico": "esmagico.com",
  "krystelis": "krystelis.com",
  "krystelis ltd": "krystelis.com",
  "scaler": "scaler.com",
  "scaler academy": "scaler.com",
  "magic": "magicedtech.com",
  "magic edtech": "magicedtech.com",
  "bodhan ai": "bodhan.ai",
  "bodhan.ai": "bodhan.ai",
  "plutas.ai": "plutas.ai",
  "plutas ai": "plutas.ai",
  "aye finance": "ayefin.com",
  "aye": "ayefin.com",
  "pluang": "pluang.com",
  "kelp": "kelp.app",
  "kotak": "kotak.com",
  "kotak mahindra": "kotak.com",
  "kotak mahindra bank": "kotak.com",
  "cox & kings": "coxandkings.com",
  "cox and kings": "coxandkings.com",
  "kailasa capital": "kailasacapital.in",
  "kailasa capital advisors": "kailasacapital.in",
  "ethereal exploration guild": "etherealx.space",
  "ethereal exploration guild private limited": "etherealx.space",
  "etherealx": "etherealx.space",
  "revrag ai": "revrag.ai",
  "revrag.ai": "revrag.ai",
  "revrag": "revrag.ai",
  "magdox": "magdox.io",
  "ipnia": "ipnia.com",
  "vahan": "vahan.co",
  "vahan.ai": "vahan.ai",
  "noise": "gonoise.com",
  "gonoise": "gonoise.com",
  "urban harvest": "https://icon.horse/icon/uharvest.in",
  "urbanharvest": "https://icon.horse/icon/uharvest.in",
  "uharvest": "https://icon.horse/icon/uharvest.in",
  "gumbotech": "https://icon.horse/icon/gumbotech.com",
  "seabuddy": "https://icon.horse/icon/seabuddy.io",
  "koninklijk nederlands lucht- en ruimtevaartcentrum": "nlr.nl",
  "nlr": "nlr.nl",
  "artefact": "artefact.com",
  "training basket": "trainingbasket.in",
  "smart impulse": "smart-impulse.com",
  "pine labs": "pinelabs.com",
  "pinelabs": "pinelabs.com",
  "wayam ai": "https://icon.horse/icon/wayam.ai",
  "wayam": "https://icon.horse/icon/wayam.ai",
  "nua": "https://icon.horse/icon/nuawoman.com",
  "nua woman": "https://icon.horse/icon/nuawoman.com",
  "quess corp": "https://icon.horse/icon/quesscorp.com",
  "quess": "https://icon.horse/icon/quesscorp.com",
  "tarento": "tarento.com",
  "binocs": "https://icon.horse/icon/binocs.co",
  "binocs.co": "https://icon.horse/icon/binocs.co",
  "reldech": "https://icon.horse/icon/reldech.com",
  "reldech technologies": "https://icon.horse/icon/reldech.com",
  "key software": "https://keysoftwareservices.co.in/images/keyss-logo.png",
  "key software services": "https://keysoftwareservices.co.in/images/keyss-logo.png",
  "keyss": "https://keysoftwareservices.co.in/images/keyss-logo.png",
  "keyss.in": "https://keysoftwareservices.co.in/images/keyss-logo.png",
  "rypp": "https://icon.horse/icon/rypp.in",
  "rypp.in": "https://icon.horse/icon/rypp.in",
  "matrice ai": "https://icon.horse/icon/matrice.ai",
  "matrice": "https://icon.horse/icon/matrice.ai",
  "mhtechin": "https://icon.horse/icon/mhtechin.com",
  "milliman": "https://github.com/Milliman.png",
  "nextastra": "https://icon.horse/icon/nextastra.com",
  "nextastra technologies": "https://icon.horse/icon/nextastra.com",
  "nasdaq": "https://icon.horse/icon/nasdaq.com",
  "radixsol": "https://icon.horse/icon/radixsol.com",
  "giftbooks ai": "https://icon.horse/icon/giftbooks.ai",
  "giftbooks": "https://icon.horse/icon/giftbooks.ai",
  "smartsheet": "https://icon.horse/icon/smartsheet.com",
  "priceline": "https://icon.horse/icon/priceline.com",
  "vanguard": "https://upload.wikimedia.org/wikipedia/commons/f/fd/Vanguard.png",
  "everseen": "https://icon.horse/icon/everseen.com",
  "keywords studios": "https://icon.horse/icon/keywordsstudios.com",
  "shl": "https://icon.horse/icon/shl.com",
  "rsm": "https://icon.horse/icon/rsmus.com",
  "rsm us": "https://icon.horse/icon/rsmus.com",
  "rsm us llp": "https://icon.horse/icon/rsmus.com",
  "quickeee": "https://icon.horse/icon/quickeee.com",
  "clo virtual fashion": "https://github.com/clovirtualfashion.png",
  "c2l biz": "https://icon.horse/icon/c2lbiz.com",
  "c2l biz solutions": "https://icon.horse/icon/c2lbiz.com",
  "c2l biz solutions pvt ltd": "https://icon.horse/icon/c2lbiz.com",
  "deloitte.com": "https://icon.horse/icon/deloitte.com",
  "astra security": "https://icon.horse/icon/getastra.com",
  "netsmart": "https://icon.horse/icon/ntst.com",
  "slice": "https://icon.horse/icon/sliceit.com",
  "siemens healthineers": "https://icon.horse/icon/siemens-healthineers.com",
  "t-mobile": "https://icon.horse/icon/t-mobile.com",
  "shvintech": "https://icon.horse/icon/shvintech.com",
  "shvintech inc": "https://icon.horse/icon/shvintech.com",

  // Top Tech & Global Enterprises
  "finom": "https://icon.horse/icon/finom.co",
  "finom payments": "https://icon.horse/icon/finom.co",
  "mendix": "https://avatars.githubusercontent.com/u/133443?s=200&v=4",
  "mendix technology": "https://avatars.githubusercontent.com/u/133443?s=200&v=4",
  "coda": "https://icon.horse/icon/coda.io",
  "coda.io": "https://icon.horse/icon/coda.io",
  "codat": "codat.io",
  "openai": "openai.com",
  "figma": "figma.com",
  "kyndryl": "kyndryl.com",
  "standard chartered": "sc.com",
  "standard chartered bank": "sc.com",
  "samsara": "samsara.com",
  "deutsche bank": "db.com",
  "palantir": "palantir.com",
  "palantir technologies": "palantir.com",
  "brex": "brex.com",
  "celonis": "celonis.com",
  "reddit": "reddit.com",
  "gitlab": "gitlab.com",
  "scale ai": "scale.com",
  "affirm": "affirm.com",
  "coinbase": "coinbase.com",
  "pinterest": "pinterest.com",
  "twilio": "twilio.com",
  "ramp": "ramp.com",
  "notion": "notion.so",
  "deliveroo": "deliveroo.com",
  "robinhood": "robinhood.com",
  "asana": "asana.com",
  "perplexity": "perplexity.ai",
  "perplexity ai": "perplexity.ai",
  "instacart": "instacart.com",
  "livspace": "livspace.com",
  "vercel": "vercel.com",
  "synthesia": "synthesia.io",
  "enpal": "enpal.de",
  "carta": "carta.com",
  "chime": "chime.com",
  "invesco": "invesco.com",
  "hellofresh": "hellofresh.com",
  "elevenlabs": "elevenlabs.io",
  "pfizer": "pfizer.com",
  "morningstar": "morningstar.com",
  "doctolib": "doctolib.com",
  "airwallex": "airwallex.com",
  "ebay": "ebay.com",
  "qonto": "qonto.com",
  "nebius": "nebius.com",
  "h&m": "hm.com",
  "lendable": "lendable.com",
  "thermo fisher": "thermofisher.com",
  "thermo fisher scientific": "thermofisher.com",
  "reckitt": "reckitt.com",
  "gusto": "gusto.com",
  "bank of america": "bankofamerica.com",
  "jabil": "jabil.com",
  "warner bros": "wbd.com",
  "warner bros. discovery": "wbd.com",
  "bjak": "bjak.com",
  "moody's": "moodys.com",
  "elsevier": "elsevier.com",
  "novartis": "novartis.com",
  "danaher": "danaher.com",
  "teampicnic": "picnic.app",
  "picnic": "picnic.app",
  "pennylane": "pennylane.com",
  "cornerstone ondemand": "cornerstoneondemand.com",
  "eclerx": "eclerx.com",
  "the exploration company": "exploration.space",
  "arup": "arup.com",
  "weekday ai": "weekday.works",
  "te connectivity": "te.com",
  "capco": "capco.com",
  "taxtalente": "taxtalente.de",
  "graphcore": "graphcore.ai",
};

const GOOGLE_FAVICON_BASE =
  "https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=https://";

const JOB_BOARD_HOST_RE =
  /(^|\.)(adzuna|arbeitnow|linkedin|indeed|naukri|glassdoor|greenhouse|lever|ashbyhq|myworkdayjobs|workday|smartrecruiters|breezy|recruitee|jobvite|icims|taleo|successfactors|ziprecruiter|monster|foundit|internshala|wellfound|instahyre|cutshort|remotive|weworkremotely|skillbridge|applytojob|bamboohr|jobadder|jazzhr|teamtailor|personio|pinpointhq|rippling|deel|shine|timesjobs|dice|simplyhired|jooble|talent|careerjet|flexjobs)\./i;

const ENTITY_SUFFIX_RE =
  /\b(inc\.?|llc\.?|ltd\.?|limited|corp\.?|corporation|technologies|technology|solutions|services|group|gmbh|pvt\.?|private|co\.?|company|holdings|enterprises|b\.?v\.?|s\.?a\.?|s\.?r\.?l\.?|llp)\b/gi;

const LOGO_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const verifiedLogoCache = new Map();

function buildGoogleFaviconUrl(domain) {
  const cleanDomain = String(domain || "")
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/.*$/, "")
    .replace(/\?.*$/, "")
    .trim()
    .toLowerCase();

  if (!cleanDomain || !cleanDomain.includes(".") || cleanDomain.length < 4) {
    return "";
  }
  return `${GOOGLE_FAVICON_BASE}${encodeURIComponent(cleanDomain)}`;
}

function extractDomainFromUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  let clean = rawUrl.trim();

  if (clean.includes("gstatic.com") && clean.includes("url=")) {
    const match = clean.match(/url=([^&]+)/);
    if (match) clean = decodeURIComponent(match[1]);
  }
  if (clean.includes("icon.horse/icon/")) {
    clean = clean.replace(/^.*icon\.horse\/icon\//i, "").replace(/[?#].*$/, "");
  }
  if (clean.includes("unavatar.io/")) {
    clean = clean.replace(/^.*unavatar\.io\//i, "").replace(/[?#].*$/, "");
  }
  if (clean.includes("logo.clearbit.com/")) {
    clean = clean.replace(/^.*logo\.clearbit\.com\//i, "").replace(/[?#].*$/, "");
  }

  return clean
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/.*$/, "")
    .replace(/[?#].*$/, "")
    .trim()
    .toLowerCase();
}

function isSvgUrl(url) {
  if (!url || typeof url !== "string") return false;
  return /\.svg([?#]|$)/i.test(url.trim());
}

/**
 * Returns true only for raster image URLs safe to embed inside email clients (especially Gmail).
 * Explicitly rejects Cloudflare-fronted icon.horse, ui-avatars, deprecated clearbit/unavatar, and SVGs.
 */
function isEmailSafeLogoUrl(url) {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (isSvgUrl(trimmed)) return false;
  if (
    /icon\.horse|ui-avatars\.com|clearbit\.com|unavatar\.io|remotive\.com/i.test(
      trimmed,
    )
  ) {
    return false;
  }
  return true;
}

/**
 * Cleans scraper artifacts like "Artefactlinkedin" -> "Artefact" while preserving "LinkedIn".
 */
function cleanCompanyNameForLookup(company) {
  if (!company || typeof company !== "string") return "";
  let cleaned = company.trim().replace(/\s+/g, " ");
  if (cleaned.length > 10 && !/^linkedin(\s|$)/i.test(cleaned)) {
    cleaned = cleaned.replace(/linkedin$/i, "").trim();
  }
  return cleaned;
}

function normalizeCompanyName(company) {
  return cleanCompanyNameForLookup(company)
    .toLowerCase()
    .replace(ENTITY_SUFFIX_RE, "")
    .replace(/[^\w\s]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Returns a single uppercase alphanumeric initial for a company fallback avatar.
 */
function getCompanyInitial(company) {
  const cleaned = cleanCompanyNameForLookup(company);
  const match = cleaned.match(/[A-Za-z0-9]/);
  return match ? match[0].toUpperCase() : "S";
}

/**
 * Builds a reliable, Gmail-proxy-safe image URL powered by Google's Favicon CDN (gstatic.com)
 * or preserves verified direct raster URLs (GitHub avatars, Cloudinary, S3, Wikimedia PNG, etc.).
 */
function toReliableLogoUrl(domainOrUrl) {
  if (!domainOrUrl || typeof domainOrUrl !== "string") return "";
  const clean = domainOrUrl.trim();

  // Preserve verified direct raster assets (Cloudinary, AWS S3, Firebase, GitHub avatars, etc.)
  if (
    /^https?:\/\//i.test(clean) &&
    !clean.includes("unavatar.io") &&
    !clean.includes("clearbit.com") &&
    !clean.includes("gstatic.com") &&
    !clean.includes("icon.horse") &&
    !clean.includes("ui-avatars.com") &&
    !isSvgUrl(clean)
  ) {
    return clean;
  }

  const domain = extractDomainFromUrl(clean);
  if (!domain || domain.length < 2) return "";

  const baseName = domain.replace(/\.[a-z]{2,8}$/i, "");
  if (
    VERIFIED_ENTERPRISE_MAP[baseName] &&
    /^https?:\/\//i.test(VERIFIED_ENTERPRISE_MAP[baseName]) &&
    isEmailSafeLogoUrl(VERIFIED_ENTERPRISE_MAP[baseName])
  ) {
    return VERIFIED_ENTERPRISE_MAP[baseName];
  }
  if (
    VERIFIED_ENTERPRISE_MAP[domain] &&
    /^https?:\/\//i.test(VERIFIED_ENTERPRISE_MAP[domain]) &&
    isEmailSafeLogoUrl(VERIFIED_ENTERPRISE_MAP[domain])
  ) {
    return VERIFIED_ENTERPRISE_MAP[domain];
  }

  return buildGoogleFaviconUrl(domain);
}

/**
 * Resolves a mapped domain (if any) from VERIFIED_ENTERPRISE_MAP or embedded domain in company name.
 */
function findMappedDomainOrUrl(company) {
  const raw = cleanCompanyNameForLookup(company);
  if (!raw) return "";
  const lower = raw.toLowerCase();

  if (VERIFIED_ENTERPRISE_MAP[lower]) {
    return VERIFIED_ENTERPRISE_MAP[lower];
  }

  const domainMatch = raw.match(
    /\b([a-zA-Z0-9-]+\.(?:ai|io|com|co|org|net|de|nl|in|tech|app|space|so|works))\b/i,
  );
  if (domainMatch) {
    return domainMatch[1].toLowerCase();
  }

  const normalized = normalizeCompanyName(raw);
  if (normalized && VERIFIED_ENTERPRISE_MAP[normalized]) {
    return VERIFIED_ENTERPRISE_MAP[normalized];
  }

  for (const [key, value] of Object.entries(VERIFIED_ENTERPRISE_MAP)) {
    if (key.length >= 4) {
      const regex = new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (regex.test(lower) || (normalized && regex.test(normalized))) {
        return value;
      }
    }
  }

  return "";
}

/**
 * Resolves a reliable, email-safe logo image URL for any employer or company name (synchronous).
 */
function resolveCompanyLogo(company, existingLogo) {
  // Normalize existing logo URL if valid and not a ui-avatars placeholder
  if (
    existingLogo &&
    typeof existingLogo === "string" &&
    existingLogo.trim().length > 0 &&
    !existingLogo.includes("ui-avatars.com")
  ) {
    const normalizedExisting = toReliableLogoUrl(existingLogo);
    if (normalizedExisting) return normalizedExisting;
  }

  if (!company || typeof company !== "string") return "";

  const mapped = findMappedDomainOrUrl(company);
  if (mapped) {
    const reliable = toReliableLogoUrl(mapped);
    if (reliable) return reliable;
  }

  // Derived brand domain slug via Google Favicon CDN (gstatic.com)
  const raw = cleanCompanyNameForLookup(company);
  const normalized = normalizeCompanyName(raw);
  const cleanSlug = (normalized || raw.toLowerCase()).replace(/[^a-z0-9]/g, "");
  if (cleanSlug.length >= 2) {
    return buildGoogleFaviconUrl(`${cleanSlug}.com`);
  }

  return "";
}

/**
 * Uses Clearbit's public autocomplete API to discover a verified company domain.
 * Only accepts results that closely match the normalized company name.
 */
async function lookupCompanyDomain(company, timeoutMs = 3500) {
  const cleaned = cleanCompanyNameForLookup(company);
  const normalizedTarget = normalizeCompanyName(cleaned);
  if (!cleaned || normalizedTarget.length < 2) return "";

  try {
    const res = await fetch(
      `https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(cleaned)}`,
      { signal: AbortSignal.timeout(timeoutMs) },
    );
    if (!res.ok) return "";
    const results = await res.json();
    if (!Array.isArray(results) || results.length === 0) return "";

    const compactTarget = normalizedTarget.replace(/\s+/g, "");

    // Prefer exact normalized match
    const exactMatch = results.find((entry) => {
      if (!entry?.domain || !entry?.name) return false;
      const normName = normalizeCompanyName(entry.name);
      return normName === normalizedTarget || normName.replace(/\s+/g, "") === compactTarget;
    });
    if (exactMatch?.domain) {
      return extractDomainFromUrl(exactMatch.domain);
    }

    // Secondary: strict slug match against domain base (only for targets >= 4 chars)
    if (compactTarget.length >= 4) {
      const slugMatch = results.find((entry) => {
        if (!entry?.domain) return false;
        const domain = extractDomainFromUrl(entry.domain);
        const domainBase = domain.split(".")[0].replace(/[^a-z0-9]/g, "");
        return domainBase === compactTarget;
      });
      if (slugMatch?.domain) {
        return extractDomainFromUrl(slugMatch.domain);
      }
    }

    return "";
  } catch {
    return "";
  }
}

/**
 * Verifies a candidate logo URL over HTTP so broken, SVG, placeholder, or blocked images
 * never reach an email inbox.
 */
async function verifyLogoImageUrl(url, timeoutMs = 4000) {
  if (!isEmailSafeLogoUrl(url)) return false;

  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status !== 200) {
      try { await res.body?.cancel(); } catch {}
      return false;
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.startsWith("image/") || contentType.includes("svg")) {
      try { await res.body?.cancel(); } catch {}
      return false;
    }

    if (res.headers.get("x-icon-fallback") === "true") {
      try { await res.body?.cancel(); } catch {}
      return false;
    }

    // Google gstatic returns content-location when it resolved a real site icon
    if (/gstatic\.com/i.test(url) && !res.headers.get("content-location")) {
      try { await res.body?.cancel(); } catch {}
      return false;
    }

    const lenHeader = res.headers.get("content-length");
    if (lenHeader !== null && Number(lenHeader) < 100) {
      try { await res.body?.cancel(); } catch {}
      return false;
    }

    const buf = await res.arrayBuffer();
    return buf.byteLength >= 100;
  } catch {
    return false;
  }
}

function extractCompanyDomainFromApplyUrl(applyUrl) {
  if (!applyUrl || typeof applyUrl !== "string") return "";
  try {
    const parsed = new URL(applyUrl);
    if (!/^https?:$/i.test(parsed.protocol)) return "";
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    if (!host || JOB_BOARD_HOST_RE.test(host)) return "";
    return host;
  } catch {
    return "";
  }
}

/**
 * Asynchronously resolves and HTTP-verifies an email-safe raster company logo.
 * Priority:
 *  1. Verified enterprise map / existing valid raster URL
 *  2. Embedded domain in company name or non-job-board applyUrl host
 *  3. Clearbit Autocomplete verified domain -> Google gstatic favicon CDN
 *  4. Derived domain slug (.com / .in) -> Google gstatic favicon CDN
 * Returns "" if NO live-verified raster logo can be found so email falls back to capital initial.
 */
async function resolveVerifiedEmailLogo(job = {}) {
  const company = typeof job.company === "string" ? job.company : "";
  const existingLogo = typeof job.companyLogo === "string" ? job.companyLogo : "";
  const location = typeof job.location === "string" ? job.location : "";
  const applyUrl = typeof job.applyUrl === "string" ? job.applyUrl : "";
  const website = typeof job.website === "string" ? job.website : "";

  const cacheKey = `${cleanCompanyNameForLookup(company).toLowerCase()}|${existingLogo.trim()}`;
  const cached = verifiedLogoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  const candidateUrls = [];
  const seen = new Set();
  const addCandidate = (url) => {
    if (!url || seen.has(url) || !isEmailSafeLogoUrl(url)) return;
    seen.add(url);
    candidateUrls.push(url);
  };

  // 1. Mapped verified enterprise entry
  const mapped = findMappedDomainOrUrl(company);
  if (mapped) {
    addCandidate(toReliableLogoUrl(mapped));
  }

  // 2. Existing stored logo (only if email-safe; normalize icon.horse/unavatar/clearbit to gstatic)
  if (existingLogo && !existingLogo.includes("ui-avatars.com")) {
    addCandidate(toReliableLogoUrl(existingLogo));
  }

  // 3. Direct company website / non-job-board applyUrl host
  const siteDomain =
    extractCompanyDomainFromApplyUrl(website) ||
    extractCompanyDomainFromApplyUrl(applyUrl);
  if (siteDomain) {
    addCandidate(buildGoogleFaviconUrl(siteDomain));
  }

  // Verify fast deterministic candidates first
  for (const candidate of candidateUrls) {
    if (await verifyLogoImageUrl(candidate)) {
      verifiedLogoCache.set(cacheKey, {
        url: candidate,
        expiresAt: Date.now() + LOGO_CACHE_TTL_MS,
      });
      return candidate;
    }
  }

  // 4. Discover official company domain via Clearbit Autocomplete
  const discoveredDomain = await lookupCompanyDomain(company);
  if (discoveredDomain) {
    const discoveredUrl = buildGoogleFaviconUrl(discoveredDomain);
    if (discoveredUrl && !seen.has(discoveredUrl)) {
      seen.add(discoveredUrl);
      if (await verifyLogoImageUrl(discoveredUrl)) {
        verifiedLogoCache.set(cacheKey, {
          url: discoveredUrl,
          expiresAt: Date.now() + LOGO_CACHE_TTL_MS,
        });
        return discoveredUrl;
      }
    }
  }

  // 5. Fallback slug guess only if verified by Google Favicon CDN
  const normalized = normalizeCompanyName(company);
  const compactSlug = normalized.replace(/[^a-z0-9]/g, "");
  const slugCandidates = [];
  if (compactSlug.length >= 3 && compactSlug.length <= 32) {
    if (/\bindia\b/i.test(location)) {
      slugCandidates.push(`${compactSlug}.in`);
    }
    slugCandidates.push(`${compactSlug}.com`);
  }

  for (const domain of slugCandidates) {
    const candidate = buildGoogleFaviconUrl(domain);
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    if (await verifyLogoImageUrl(candidate)) {
      verifiedLogoCache.set(cacheKey, {
        url: candidate,
        expiresAt: Date.now() + LOGO_CACHE_TTL_MS,
      });
      return candidate;
    }
  }

  // No verified logo found -> cache empty string so email renders capital-letter avatar
  verifiedLogoCache.set(cacheKey, {
    url: "",
    expiresAt: Date.now() + LOGO_CACHE_TTL_MS,
  });
  return "";
}

/**
 * Resolves and verifies logos for every job in an email batch.
 * Guarantees each returned job has `_resolvedEmailLogo` (verified URL or "") and `_logoStatus`.
 */
async function resolveEmailLogosForJobs(jobs = []) {
  if (!Array.isArray(jobs) || jobs.length === 0) return [];
  return Promise.all(
    jobs.map(async (job) => {
      const verifiedUrl = await resolveVerifiedEmailLogo(job);
      return {
        ...job,
        _resolvedEmailLogo: verifiedUrl,
        _logoStatus: verifiedUrl ? "verified" : "fallback_initial",
      };
    }),
  );
}

function clearVerifiedLogoCache() {
  verifiedLogoCache.clear();
}

module.exports = {
  VERIFIED_ENTERPRISE_MAP,
  toReliableLogoUrl,
  resolveCompanyLogo,
  isEmailSafeLogoUrl,
  cleanCompanyNameForLookup,
  getCompanyInitial,
  lookupCompanyDomain,
  verifyLogoImageUrl,
  resolveVerifiedEmailLogo,
  resolveEmailLogosForJobs,
  clearVerifiedLogoCache,
};
