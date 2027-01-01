/**
 * Legal documents shipped with the app: Terms of Service, Refund Policy and Privacy Policy for
 * the site named in ./site.ts, written from scratch for the language-learning product.
 *
 * They are written for a Merchant of Record website review (Dodo Payments): a named seller, a clear
 * description of the digital product, prices in USD, delivery, the reseller wording,
 * auto-renewal and cancellation, a refund window, acceptable use, AI limits, privacy basics and
 * a real support contact with a stated reply time.
 *
 * Format, read by LegalPage: a heading is a line like "4. Your account" (a number, a dot, a short title); a line that starts
 * with "- " is a list item; every other line is a paragraph. Keep that shape when editing.
 */

import { SITE_DOMAIN, SITE_NAME, SUPPORT_EMAIL } from "./site.ts";

export { SITE_DOMAIN, SITE_NAME, SUPPORT_EMAIL };
// The seller named on every legal page. Dodo Payments compares the site with the account it verified
// (ID and bank account), so this has to be the real name of the person who holds that account.
export const SELLER_NAME = "Laith Ahmad Omar Shahin";
export const SELLER_CITY = "Yerevan, Armenia";
export const SUPPORT_REPLY = "within 2 business days";
/** Days after any payment (first, renewal or top-up) in which we refund in full, no reason needed. */
// The owner's choice (Dec 20 2026): 14 days. Requests come to us by email; Dodo Payments lets the
// seller issue a refund for 30 days from the payment.
export const REFUND_DAYS = 14;
export const LEGAL_UPDATED = "24 December 2026";
/** The Terms alone: the free account (Dec 28 2026). */
export const TERMS_UPDATED = "28 December 2026";
export const PRIVACY_UPDATED = "1 January 2027";

const RESELLER =
  "Our order process is conducted by our online reseller Dodo Payments. Dodo Payments is the Merchant of Record for all our orders. Dodo Payments handles billing, payment, tax and receipts, and processes refunds.";

export const TERMS_EN = `Last updated: ${TERMS_UPDATED}

1. About these terms
These Terms of Service ("Terms") are a binding agreement between you and ${SELLER_NAME}, who operates ${SITE_NAME} at ${SITE_DOMAIN}. "We", "us" and "${SITE_NAME}" mean that operator. "You" means the person who creates an account or uses the service.
By creating an account, using the service or buying a plan, you accept these Terms, our Refund Policy (${SITE_DOMAIN}/refund-policy) and our Privacy Policy (${SITE_DOMAIN}/privacy-policy). If you do not agree, please do not use ${SITE_NAME}.

2. Who we are
${SITE_NAME} is operated by ${SELLER_NAME}, an individual based in ${SELLER_CITY}.
Support email: ${SUPPORT_EMAIL}
We reply to every message ${SUPPORT_REPLY}. You can also reach us through our contact page at ${SITE_DOMAIN}/contact.

3. What ${SITE_NAME} is
${SITE_NAME} is an online language-learning service, delivered in your web browser, that helps you learn languages such as German and English. Depending on your plan, it includes:
- Our own language courses, from beginner (A1) to advanced (C1) level, with lessons, exercises, words and short video clips.
- A library of books at your level, with a reader and study tools that explain pages and passages.
- Spoken practice of the language you learn with Uzywa, an AI tutor that listens to you, replies by voice and corrects your mistakes.
- Emith, a written AI assistant that answers your questions about grammar, words and texts.
- Word lists, flashcards and review tools that track your progress.
- Study tools that turn notes, lectures and PDFs you upload into flashcards, short summaries and practice questions.
Everything in ${SITE_NAME} is software you use on your own, at any time. There are no live classes, no human teachers or tutors, and no one-to-one sessions with a person. The voice in calls is a computer-generated voice; it does not copy or imitate any real person.
Uzywa and Emith are study tools for learning a language. They are not people, and they are not a companion, dating, counselling or advice service.
${SITE_NAME} is a learning aid. It is not a school or university and does not award recognised certificates, credits or exam results.

4. Your account
You need an account to use ${SITE_NAME}. You must be at least 16 years old, or at least 13 with the permission of a parent or guardian who accepts these Terms for you.
You must give accurate details, keep your password private and tell us at ${SUPPORT_EMAIL} if you think someone else has used your account. You are responsible for activity on your account. An account is for one person; sharing your login or reselling access is not allowed.

5. Plans, allowances and prices
Our current plans, what each one includes and their prices are published at ${SITE_DOMAIN}/pricing. The details shown at checkout at the moment you pay are the final description of what you are buying.
- Free account: you can create an account at no cost and with no card. It opens the lessons, books, games and study tools, and includes a small amount of call time and a small number of Emith requests to try the service. The pricing page shows the current amounts. They are given once per person and do not renew; creating more accounts to get them again is not allowed. We may change or end what a free account includes. This does not affect a plan you have paid for.
- Plans with voice: monthly subscriptions that include a daily allowance of call minutes with ${SITE_NAME}, a monthly allowance of Emith requests and access to the learning paths and other features listed on the pricing page.
- ${SITE_NAME} Lite: plans without voice, paid for 3 months, 7 months or 1 year at a time. They include the lessons, books and a monthly allowance of Emith requests, but no calls, free conversation or whiteboard.
- Books Reader plan: a monthly subscription for the book reader and book study tools.
- Emith top-ups: one-time purchases of extra Emith requests for subscribers. A top-up does not renew and is not a subscription. Bought requests do not expire; they are used after the month's own requests, and only while you have a paid plan.
- Extra call time: one-time purchases of extra hours of calls with ${SITE_NAME}, for subscribers to a plan with calls (not Books Reader or ${SITE_NAME} Lite). It is used after the plan's own call minutes, does not expire while you are on a plan with calls, does not renew and is not a subscription.
- Books sold one by one: some books written by ${SITE_NAME} can be sold for a single payment, at the price shown on the book. A book you buy opens in the ${SITE_NAME} reader in your account. It is not a printed book, it does not renew and it is not a subscription.
Each written answer from Emith uses part of a request or more, according to its real length, as the pricing page explains. An answer that fails uses nothing. Talking in a call uses call minutes, not requests.
Unused daily call minutes do not carry over to the next day, and unused monthly allowances do not carry over to the next month, unless the pricing page says otherwise.
All prices are shown and charged in US dollars (USD).

6. Payment and our reseller, Dodo Payments
${RESELLER}
When you buy a plan, a top-up or a book, you buy it from Dodo Payments, who then provides ${SITE_NAME} to you on our behalf. The terms Dodo Payments shows at checkout also apply to your purchase.
Payment is made by credit or debit card (such as Visa and Mastercard) on Dodo Payments' secure checkout. We never see or store your full card number.
Dodo Payments adds any sales tax, VAT or GST that applies in your country and shows you the full total before you pay. Dodo Payments issues the receipt and invoice for every payment, and you can download invoices from Settings, in the Billing & invoices section.
Before you pay, the checkout asks you to agree to these Terms and our Refund Policy.

7. Subscriptions, automatic renewal and cancellation
Paid plans are subscriptions that renew automatically at the end of each billing period, at the price shown at checkout, until you cancel. The billing period is the one shown on the pricing page and at checkout: one month for monthly plans, and 3 months, 7 months or 1 year for ${SITE_NAME} Lite. Dodo Payments charges the card you used, or the card you later save, at each renewal.
You can cancel at any time in Settings, in the Billing & invoices section, by choosing "Cancel subscription", or by emailing ${SUPPORT_EMAIL}. You do not need to give a reason and there is no cancellation fee.
When you cancel, no further payments are taken and you keep your plan until the end of the billing period you already paid for. After that your account becomes a free account; your account and saved progress stay.
If a renewal payment fails, Dodo Payments may retry it. If it still fails, your plan can be paused or ended and your account becomes a free account.
We may change the price of a plan for future billing periods. If we do, we will email you at least 30 days before the new price applies to you, and you can cancel before then.

8. Changing your plan
You can move to a different plan from the pricing page. When you upgrade, the change applies straight away and Dodo Payments charges the difference for the rest of the current billing period. When you move to a cheaper plan, the change applies straight away and any credit for the unused part of the period is applied by Dodo Payments to your future payments. The checkout shows the amount before you confirm.

9. Delivery
${SITE_NAME} is a digital service and nothing is shipped. Your plan, top-up or book is added to your account automatically as soon as Dodo Payments confirms the payment, usually within a minute. If your purchase does not appear within 30 minutes, email ${SUPPORT_EMAIL} and we will fix it.

10. Refunds
Every payment, whether a first payment, a renewal, a top-up or a book, comes with a ${REFUND_DAYS}-day money-back guarantee, with no reason needed. The full policy is in our Refund Policy at ${SITE_DOMAIN}/refund-policy, which forms part of these Terms. Refunds are issued by Dodo Payments to your original payment method.

11. Your content
You keep ownership of anything you write, say or upload in ${SITE_NAME}, such as your messages, answers and files. You give us a limited permission to store and process it only to run the service for you, for example to transcribe what you say in a call so that Uzywa can reply. We do not sell your content.
You must have the right to share anything you upload, and it must not be unlawful, harmful or contain other people's personal data without their consent.

12. Our content and intellectual property
The ${SITE_NAME} software, design, brand, lessons, exercises, audio, video clips and other learning material belong to us or to those who licensed them to us. Your plan gives you a personal, non-transferable right to use them for your own learning while your account is active. You may not copy, download in bulk, resell, republish or use them to build a competing product.
Some books and film scenes in ${SITE_NAME} are in the public domain or under an open licence. Our Copyright page at ${SITE_DOMAIN}/copyright says where they come from. They keep their own licence, and nothing in these Terms takes away a right that the licence gives you.

13. AI features and their limits
Uzywa, Emith and other features use artificial intelligence to understand your speech and text and to write replies and explanations. AI output can be wrong, incomplete or unnatural. Use it as practice and check anything important, such as an official exam requirement or a translation you rely on. We do not promise that the service will make you reach a particular level or pass a particular exam.
Our library includes books about medicine for people who learn medical German. They are there for language practice only. Nothing in ${SITE_NAME} is medical, legal or financial advice.

14. Acceptable use
When you use ${SITE_NAME}, you must not:
- break the law or help anyone else do so;
- harass, threaten or abuse anyone, including through the AI tutor;
- use the AI features to make sexual, hateful or violent content, or to imitate a real person;
- try to get around plan allowances, payments or security, or access other people's accounts;
- use bots, scripts or scrapers, or overload or attack the service;
- share, sell or rent your account or our learning material;
- upload malware or content you have no right to share.
We may limit, suspend or close accounts that break these rules.

15. Availability and changes to the service
We work to keep ${SITE_NAME} available and improving, but we cannot promise it will always be uninterrupted or error-free. We may carry out maintenance and change, add or remove features. If we remove a paid feature that was a main reason for your plan, you may cancel and ask us to refund the unused part of your current month.

16. Suspension and termination
You can stop using ${SITE_NAME} and ask us to delete your account at any time, as described in our Privacy Policy.
We may suspend or close your account if you seriously or repeatedly break these Terms, use the service fraudulently, or if the law requires it. Unless the breach is serious, we will contact you first and give you a chance to fix it. If we close your account without such a reason, we refund the unused part of your current paid period.

17. Liability
Nothing in these Terms limits liability that cannot be limited by law, including liability for fraud, or for death or personal injury caused by negligence.
Subject to that, ${SITE_NAME} is provided "as is" and "as available". We are not liable for indirect or consequential loss, or for loss of data, profit or opportunity. Our total liability to you for all claims is limited to the amount you paid for ${SITE_NAME} in the 12 months before the claim.

18. Changes to these terms
We may update these Terms as the service changes. The date at the top always shows the current version. If a change materially affects you, we will tell you by email or in the app at least 14 days before it takes effect. If you keep using ${SITE_NAME} after that, the new Terms apply; if you do not agree, you can cancel.

19. Governing law and disputes
These Terms are governed by the laws of the Hashemite Kingdom of Jordan, and the courts of Amman have jurisdiction. If you are a consumer living in the European Union, the United Kingdom or another country with mandatory consumer protection, you keep the rights and the right to go to your local courts that your local law gives you.
Please contact us first at ${SUPPORT_EMAIL}; most problems can be solved quickly by email.

20. Contact
${SELLER_NAME}
${SELLER_CITY}
Email: ${SUPPORT_EMAIL} (we reply ${SUPPORT_REPLY})
Questions about a charge, invoice or refund can also be answered by Dodo Payments, our Merchant of Record, through the receipt email they send you.`;

export const REFUND_EN = `Last updated: ${LEGAL_UPDATED}

1. Summary
If you are not happy with ${SITE_NAME}, email ${SUPPORT_EMAIL} within ${REFUND_DAYS} days of any payment and you will get a full refund of that payment. You do not need to give a reason. This applies to first payments, renewals, Emith top-ups, extra call time and books bought one by one alike.

2. Who handles refunds
${RESELLER}
Refunds go back to the card you paid with. You can ask for a refund by emailing us at ${SUPPORT_EMAIL}, or by answering the receipt email Dodo Payments sent you.

3. ${REFUND_DAYS}-day money-back guarantee
Every payment for a plan is covered by a ${REFUND_DAYS}-day money-back guarantee, counted from the date of that payment. This includes your first payment and every renewal, and it applies even though ${SITE_NAME} is a digital service that you can use straight away. When a plan payment is refunded, that plan ends and your account becomes a free account; your account and saved progress stay.

4. Renewals
Each renewal, whether monthly or at the end of a ${SITE_NAME} Lite period, is covered by the same ${REFUND_DAYS}-day guarantee as your first payment. If a renewal charged you after you meant to stop, email us and we will refund it and cancel the plan.
To avoid future renewals, choose "Cancel subscription" in Settings, in the Billing & invoices section, at any time before the renewal date. You keep your plan until the end of the billing period you already paid for.

5. Top-ups and books
An Emith top-up is covered by the same ${REFUND_DAYS}-day money-back guarantee, counted from the date of purchase. When it is refunded, the top-up's remaining requests are removed from your account. The same applies to extra call time: when it is refunded, its remaining time is removed from your account. A book bought on its own has the same guarantee, and when it is refunded we remove it from your account.

6. After ${REFUND_DAYS} days
After ${REFUND_DAYS} days, and up to 30 days after the payment, we still refund in full when:
- you were charged twice for the same thing;
- you paid but the plan, top-up or book was never added to your account and we could not fix it;
- a paid feature you bought the plan for was unavailable for a long time and we could not fix it;
- we close your account without a reason under the Terms, in which case we refund the unused part of the current billing period.
We tell you when we issue such a refund. A request made after 30 days is answered by email, and we help however we can.

7. Cancelling and your rights
You can cancel future renewals at any time, with no fee and no reason needed. Your legal rights as a consumer are not affected by this policy.

8. How long it takes
We answer refund requests ${SUPPORT_REPLY}. Once a refund is approved, Dodo Payments returns the money to your original card. Your bank usually shows it within 5 to 10 business days.

9. Contact
${SELLER_NAME}, ${SELLER_CITY}
Email: ${SUPPORT_EMAIL} (we reply ${SUPPORT_REPLY})`;

export const PRIVACY_EN = `Last updated: ${PRIVACY_UPDATED}

1. Who we are
This policy explains how ${SELLER_NAME}, of ${SELLER_CITY}, who operates ${SITE_NAME} at ${SITE_DOMAIN}, collects and uses personal data. We are the controller of your data. For any privacy question or request, email ${SUPPORT_EMAIL}; we reply ${SUPPORT_REPLY}.

2. The data we collect
- Account details: your name, username, email address, the language you study and your interface language, an optional profile picture and your password, which we store only in hashed form.
- Learning data: your lesson and path progress, words and flashcards, answers to exercises, your Emith questions and their answers, and the books and pages you study.
- Practice calls: while you are in a call with Uzywa, your voice is processed so it can be turned into text and answered. We keep the written transcript of your conversations, not a recording of your voice, and only your last four conversations are kept.
- Usage and plan data: which features you use, call minutes and Emith requests used, your plan and its renewal date.
- Technical data: IP address, browser and device type, sign-in times, and the device records used to protect your account.
- Payment data: Dodo Payments, our Merchant of Record, processes all payments. We never receive your full card number. Dodo Payments shares with us your plan, payment status, order and invoice references, billing country, and the brand, last four digits and expiry date of your card, so we can show them in your settings.

3. How we use your data and why
- To create and run your account and give you the features of your plan, because it is needed to perform our contract with you.
- To process payments, renewals, refunds and invoices with Dodo Payments, because of our contract and our legal and tax obligations.
- To keep accounts safe, prevent abuse and fraud, and enforce plan allowances, because of our legitimate interest in a secure, fair service.
- To send service messages, such as sign-in emails, receipts and important changes to our terms, because of our contract and legitimate interests.
- To send optional reminders and push notifications, only if you turn them on. You can turn them off at any time in Settings.
We do not sell your personal data and we do not use it for advertising.

4. AI processing
To run practice calls, Emith, the book tools and the study tools, the text you type, the speech you say in calls, the pages you ask about and the notes or files you upload to study from are sent to the AI providers we use to turn speech into text, write replies and turn replies into speech. They process this data to answer your request and return the result to us. Please do not share sensitive personal information, such as health or financial details, in calls or questions.

5. Signing in with Google
If you choose "Continue with Google", Google shares with us only your name, your email address and your profile picture, after you agree on Google's own screen. We use them only to create your ${SITE_NAME} account, sign you in and show your name and picture in your profile. We do not ask for access to your Gmail, contacts, calendar or files, we do not sell this data or use it for advertising, and we share it only with the providers that run our sign-in and database. Our use of information received from Google follows the Google API Services User Data Policy, including its Limited Use requirements. You can remove ${SITE_NAME}'s access at any time in your Google Account settings, and you can ask us to delete the data at ${SUPPORT_EMAIL}.

6. Who we share data with
We share personal data only with service providers that help us run ${SITE_NAME}, under contracts that require them to protect it:
- our database, authentication and file storage provider;
- our website hosting and network security provider;
- Cloudflare, whose Turnstile check tells people from robots when you sign in, create an account or ask for a password link. It reads technical signals such as your IP address and browser details, and Cloudflare handles them under its own Turnstile Privacy Addendum;
- the AI providers that power calls, Emith and the book tools;
- our email and push-notification providers;
- Dodo Payments, for payments, invoices, tax and refunds.
We may also disclose data if the law requires it, or to protect our rights, users or the public.

7. International transfers
Our providers may store or process data outside your country, including in the European Union and the United States. Where the law requires it, these transfers are protected by standard contractual clauses or a similar safeguard.

8. How long we keep data
- Account and learning data: while your account is open.
- Practice call transcripts: only your last four conversations; older ones are deleted automatically.
- After you ask us to delete your account: 30 days, so a mistaken request can be reversed, then erased. We erase it sooner if you ask.
- Payment and invoice records: as long as tax law requires, normally up to 7 years.
- Security logs: up to 12 months.

9. Your rights
Depending on where you live, you can ask us to give you a copy of your data, correct it, delete it, limit or object to how we use it, or move it to another service, and you can withdraw consent you gave at any time. Email ${SUPPORT_EMAIL} from the address on your account and we will reply within 30 days. If you are in the European Economic Area or the United Kingdom, you can also complain to your local data protection authority.

10. How to delete your account
Email ${SUPPORT_EMAIL} from the address you signed up with, with "Delete my account" in the subject and your username in the message. We confirm the request, stop any active subscription and then erase your account, profile, progress, words, transcripts and uploads. Payment records that tax law requires us to keep are kept for that period only.

11. Cookies and local storage
We use only what ${SITE_NAME} needs to work: a sign-in token to keep you logged in, local storage for your settings and progress on your device, and simple counts of how features are used. Dodo Payments' checkout page uses its own cookies to process payments securely. We do not use advertising or cross-site tracking cookies. When you first visit, a banner asks whether you accept optional cookies, such as visit counts; the cookies above work either way, and Decline keeps any optional ones off. You can change your choice at any time from Cookie settings at the bottom of every page.

12. Children
${SITE_NAME} is for people aged 16 and over, or 13 and over with a parent's or guardian's permission. If we learn that we hold data about a younger child without that permission, we delete it.

13. Security
Data is encrypted in transit, passwords are hashed, and database access is limited so that each user can reach only their own data. No system is perfectly secure; if a breach affects your data, we will tell you and the authorities as the law requires.

14. Changes to this policy
When we update this policy, we change the date at the top. If a change is important, we tell you by email or in the app before it takes effect.

15. Contact
${SELLER_NAME}
${SELLER_CITY}
Email: ${SUPPORT_EMAIL} (we reply ${SUPPORT_REPLY})`;
