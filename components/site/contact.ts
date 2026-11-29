import { site as cv } from "@/lib/site";

// shortcut: hard-coded CV date, upgrade when the CV PDF is generated from content.
export const CV_UPDATED = "Nov 2026";
export const CV_HREF = "/cv.pdf";

export const contactLinks = [
  { label: "Email", href: `mailto:${cv.links.email}` },
  { label: "LinkedIn", href: cv.links.linkedin },
  { label: "GitHub", href: cv.links.github },
];

/** Header "Links" menu. */
export const socialLinks = [
  { label: "GitHub", href: cv.links.github },
  { label: "LinkedIn", href: cv.links.linkedin },
  { label: "Instagram", href: cv.links.instagram },
];

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const longMonths = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2027-06" → "June 2027", for sentences. */
export function monthYearLong(ym: string): string {
  const [y, m] = ym.split("-");
  return `${longMonths[Number(m) - 1]} ${y}`;
}

/** "2027-06" → "Jun 2027". Split, not Date, so no timezone shift. */
export function monthYear(ym: string): string {
  const [y, m] = ym.split("-");
  return `${months[Number(m) - 1]} ${y}`;
}
