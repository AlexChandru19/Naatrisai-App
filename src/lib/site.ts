/** Canonical site origin. Set NEXT_PUBLIC_SITE_URL in Vercel (e.g. https://naatrisai.in); falls back to the vercel.app URL. */
export const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://naatrisai.vercel.app").replace(/\/$/, "");
export const SITE_HOST = SITE.replace(/^https?:\/\//, "");

/**
 * Publisher details shown on /corrections and /about.
 * Fill in CONTACT.name and CONTACT.email to show a named contact and turn on the e-mail button on /corrections.
 * While both are empty the pages simply leave the contact out.
 */
export const CONTACT: { name: string; email: string } = { name: "", email: "" };

/** Hosting provider, named in the privacy notes on /about. */
export const HOSTING_PROVIDER = "Cloudflare";
