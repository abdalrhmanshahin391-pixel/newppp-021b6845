/**
 * The Copyright page (/copyright): who owns Uzywa's material, what learners may do with it, the
 * rules for what they upload or share, and how anyone reports a copyright problem.
 *
 * Kept apart from ./legal-content.ts so it can change without touching the Terms, Refund and
 * Privacy texts. Same format, read by LegalPage: a heading is a line like "4. Reporting a copy"
 * (a number, a dot, a short title); a line that starts with "- " is a list item; every other line
 * is a paragraph.
 */

import {
  SELLER_CITY,
  SELLER_NAME,
  SITE_DOMAIN,
  SITE_NAME,
  SUPPORT_EMAIL,
  SUPPORT_REPLY,
} from "./legal-content.ts";

export const COPYRIGHT_UPDATED = "2 January 2027";

export const COPYRIGHT_EN = `Last updated: ${COPYRIGHT_UPDATED}

1. Who owns ${SITE_NAME}
${SITE_NAME} is operated by ${SELLER_NAME}, of ${SELLER_CITY}. The ${SITE_NAME} name and logo, the software, the site design, and the lessons, exercises, audio, video clips and other learning material in ${SITE_NAME} belong to us or to the people and companies who licensed them to us. They are protected by copyright and other laws.
© 2026 ${SITE_NAME}. All rights reserved.

2. What you may do with our material
Your account gives you a personal, non-transferable right to use ${SITE_NAME} and its material for your own learning while your account is active. Our Terms of Service at ${SITE_DOMAIN}/terms set out the full rules.
Without our written permission, you may not:
- copy, download in bulk, record or scrape our lessons, audio, video or other material;
- resell, republish or share our material outside ${SITE_NAME};
- use our material to train an AI model or to build another product or service.

3. Other people's work
Our lessons are written for ${SITE_NAME}. The library and the lessons also use some works that other people made, which we may use because their copyright has ended or because they carry an open licence:
- Classic books in English, such as Treasure Island and Pride and Prejudice, are in the public domain in the United States. Our copies are made from the Standard Ebooks editions.
- The fairy tales, legends and classics that name an older author or tradition, in German, French, Spanish, Armenian, Japanese and Korean, are our own retellings or shortened versions of old works.
- The German medical books come from German Wikibooks (de.wikibooks.org), where volunteers write them, under the Creative Commons Attribution-ShareAlike 4.0 licence (CC BY-SA 4.0). Each book names its authors and its source on its first pages and keeps that licence, so section 2 does not limit what the licence allows.
- The scenes from the film Sintel are © Blender Foundation and are used under the Creative Commons Attribution 3.0 licence (CC BY 3.0).
If you own the rights to something you see in ${SITE_NAME} and do not want it here, tell us as section 5 explains and we will look at it straight away.

4. What you upload and share
You keep the rights to what you write, say or upload, as section 11 of our Terms of Service explains.
Only upload or share material that you own or have permission to use. Flashcard decks and anything else you make public in ${SITE_NAME} must not copy someone else's protected work.
We may remove anything that appears to break someone's copyright. We close the accounts of people who do so again and again.

5. Reporting a copyright problem
If you believe that something in ${SITE_NAME} copies your work without permission, email ${SUPPORT_EMAIL} with "Copyright notice" in the subject. Please include:
- your name, postal address, phone number and email address;
- the work that you say has been copied;
- the link to the page or content in ${SITE_NAME}, so we can find it;
- a statement that you believe in good faith that the use is not allowed by you, your agent or the law;
- a statement that the information in your notice is accurate and that you own the rights or are allowed to act for the owner;
- your name typed or signed as your signature.
We reply to every notice ${SUPPORT_REPLY}. When a notice is complete and valid, we remove the content or block access to it, and we tell the person who posted it.

6. If your content was removed
If you believe that your content was removed by mistake, email ${SUPPORT_EMAIL} with "Copyright reply" in the subject. Tell us which content was removed and where it was, and why you have the right to use it. We pass your reply to the person who sent the notice, and we may put the content back if they do not show us that they have taken legal action.

7. Our name and logo
"${SITE_NAME}", "يوزيوا", "Emith" and the ${SITE_NAME} logo are our brand names. Please do not use them in a way that suggests that we made, support or approve your product or service.
If you see our material copied outside ${SITE_NAME}, we would be grateful if you told us at ${SUPPORT_EMAIL}.

8. Contact
${SELLER_NAME}
${SELLER_CITY}
Email: ${SUPPORT_EMAIL} (we reply ${SUPPORT_REPLY})`;
