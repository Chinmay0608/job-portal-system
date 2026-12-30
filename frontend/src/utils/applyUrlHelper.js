export function isMailtoUrl(url) {
  return /^mailto:/i.test(String(url || "").trim());
}

/**
 * Convert a mailto: HR link into a Gmail web compose URL so candidates on web/desktop
 * open their browser Gmail directly instead of a native OS mail client.
 */
export function buildGmailComposeUrl(mailtoUrl, job = null) {
  const raw = String(mailtoUrl || "").trim();
  if (!isMailtoUrl(raw)) return raw;

  const withoutScheme = raw.slice("mailto:".length);
  const queryIndex = withoutScheme.indexOf("?");
  const rawTo = queryIndex === -1 ? withoutScheme : withoutScheme.slice(0, queryIndex);
  const rawQuery = queryIndex === -1 ? "" : withoutScheme.slice(queryIndex + 1);

  let recipient;
  try {
    recipient = decodeURIComponent(rawTo).trim();
  } catch {
    recipient = rawTo.trim();
  }

  const searchParams = new URLSearchParams(rawQuery);
  const subject =
    searchParams.get("subject") ||
    searchParams.get("su") ||
    (job?.title
      ? `Application for ${job.title}${job?.company ? ` - ${job.company}` : ""}`
      : "Job Application");
  const body =
    searchParams.get("body") ||
    (job?.title
      ? `Hi Hiring Team,\n\nI would like to apply for the ${job.title} role${
          job?.company ? ` at ${job.company}` : ""
        }.\n\nPlease find my resume attached.\n\nBest regards,`
      : "");

  const gmailParams = new URLSearchParams({
    view: "cm",
    fs: "1",
  });
  if (recipient) gmailParams.set("to", recipient);
  if (subject) gmailParams.set("su", subject);
  if (body) gmailParams.set("body", body);

  return `https://mail.google.com/mail/?${gmailParams.toString()}`;
}

export function getEffectiveApplyHref(applyUrl, job = null) {
  const raw = String(applyUrl || job?.applyUrl || "").trim();
  if (!raw) return "";
  return isMailtoUrl(raw) ? buildGmailComposeUrl(raw, job) : raw;
}
