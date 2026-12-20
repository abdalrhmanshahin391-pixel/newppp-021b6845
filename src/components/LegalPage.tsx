import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { parseLegal } from "@/components/legal/legal-parse";
import { SITE_DOMAIN, SUPPORT_EMAIL, SUPPORT_REPLY } from "@/lib/legal-content";
import "@/components/legal/legal.css";

const PAGES = {
  "/terms": "Terms of Service",
  "/privacy-policy": "Privacy Policy",
  "/refund-policy": "Refund Policy",
  "/copyright": "Copyright",
  "/contact": "Contact",
} as const;
type LegalPath = keyof typeof PAGES;

const LINKABLE = new RegExp(
  `(${SUPPORT_EMAIL.replace(/\./g, "\\.")}|${SITE_DOMAIN.replace(/\./g, "\\.")}/(?:terms|privacy-policy|refund-policy|pricing|contact)|paddle\\.net)`,
  "g",
);

/** Makes the support email, our own policy pages and paddle.net clickable inside legal text. */
function linkify(text: string): ReactNode[] {
  return text.split(LINKABLE).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part === SUPPORT_EMAIL)
      return (
        <a key={i} href={`mailto:${SUPPORT_EMAIL}`} dir="ltr">
          {part}
        </a>
      );
    if (part === "paddle.net")
      return (
        <a key={i} href="https://paddle.net" target="_blank" rel="noopener noreferrer">
          {part}
        </a>
      );
    const path = part.slice(SITE_DOMAIN.length) as LegalPath | "/pricing";
    return (
      <Link key={i} to={path}>
        {part}
      </Link>
    );
  });
}

/** Shared frame for the legal pages and the contact page. */
export function LegalShell({
  title,
  lead,
  updated,
  current,
  aside,
  children,
}: {
  title: string;
  lead: string;
  updated?: string | null;
  current: LegalPath;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="rita-cream legal-page" dir="ltr" lang="en">
      <SiteHeader />
      <main className="legal-main">
        <header className="legal-hero">
          <nav className="legal-tabs" aria-label="Legal pages">
            {(Object.keys(PAGES) as LegalPath[]).map((path) => (
              <Link
                key={path}
                to={path}
                className="legal-tab"
                aria-current={path === current ? "page" : undefined}
              >
                {PAGES[path]}
              </Link>
            ))}
          </nav>
          <h1>{title}</h1>
          <p className="legal-lead">{lead}</p>
          {updated && <p className="legal-updated">Last updated: {updated}</p>}
        </header>
        <div className="legal-layout">
          {aside && <aside className="legal-aside">{aside}</aside>}
          <div className="legal-body">{children}</div>
        </div>
      </main>
    </div>
  );
}

export function LegalHelp() {
  return (
    <section className="legal-help" aria-label="Questions">
      <Mail size={20} aria-hidden="true" />
      <div>
        <h2>Questions about this page?</h2>
        <p>
          Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. We reply {SUPPORT_REPLY}.
          For a charge or invoice you can also use{" "}
          <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">
            paddle.net
          </a>
          .
        </p>
      </div>
    </section>
  );
}

export function LegalPage({
  title,
  lead,
  content,
  current,
}: {
  title: string;
  lead: string;
  content: string;
  current: Exclude<LegalPath, "/contact">;
}) {
  const doc = parseLegal(content);
  return (
    <LegalShell
      title={title}
      lead={lead}
      updated={doc.updated}
      current={current}
      aside={
        <nav aria-label="On this page" className="legal-toc">
          <p>On this page</p>
          <ol>
            {doc.sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>
                  <span>{section.number}</span>
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      }
    >
      <article className="legal-article">
        {doc.sections.map((section) => {
          const items: ReactNode[] = [];
          let list: string[] = [];
          const flush = () => {
            if (list.length)
              items.push(
                <ul key={`l${items.length}`}>
                  {list.map((text, i) => (
                    <li key={i}>{linkify(text)}</li>
                  ))}
                </ul>,
              );
            list = [];
          };
          for (const block of section.blocks) {
            if (block.kind === "li") {
              list.push(block.text);
              continue;
            }
            flush();
            items.push(<p key={`p${items.length}`}>{linkify(block.text)}</p>);
          }
          flush();
          return (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-h`}>
              <h2 id={`${section.id}-h`}>
                <span className="legal-num">{section.number}</span>
                {section.title}
              </h2>
              {items}
            </section>
          );
        })}
      </article>
      <LegalHelp />
    </LegalShell>
  );
}
