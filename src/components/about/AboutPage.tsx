import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { ProHeader } from "@/components/home/procreate/ProHeader";
import { EmithSurgeonFilm } from "./EmithSurgeonFilm";
import "./about.css";

/** The team's earlier project, at the address the owner gave (Dec 2026). */
export const AQUAQBANK_URL = "https://www.aquaqbank.com";

/** Medical books that are in the German library, with the library's own covers. */
const BOOKS = [
  ["Anamnese und klinische Untersuchung", "anamnese-und-klinische-untersuchung"],
  ["Chirurgie", "chirurgie"],
  ["Innere Medizin", "innere-medizin"],
  ["Topographische Anatomie", "topographische-anatomie"],
  ["Pathologie", "pathologie"],
] as const;

/**
 * About us (Dec 2026, the owner's request and facts): who the team is, why they built Uzywa, the two
 * universities they study at, what Uzywa does for a serious learner, and AquaQBank, which they made
 * first. English only, like the site. The three AquaQBank figures are the owner's own. The universities
 * are named as the places where the team studies, never as partners.
 */
export function AboutPage() {
  return (
    <div className="uz-ab" lang="en" dir="ltr">
      <ProHeader variant="solid" />
      <main>
        <section className="uz-ab-hero" aria-labelledby="uz-ab-title">
          <div className="uz-ab-hero-copy">
            <p className="uz-ab-kicker">About us</p>
            <h1 id="uz-ab-title">We study medicine. We take languages just as seriously.</h1>
            <p className="uz-ab-lead">
              Uzywa is made by a team of medical students in Jordan and Armenia. We built it for
              people who learn German, or another language, because something real depends on it: a
              place at a university, a career, a life in a new country.
            </p>
            <div className="uz-ab-actions">
              <Link to="/learn" className="uz-ab-button">
                Start learning
              </Link>
              <a href="#why" className="uz-ab-more">
                Read our story
              </a>
            </div>
          </div>
          <div className="uz-ab-paper">
            <EmithSurgeonFilm />
          </div>
        </section>

        <section id="why" className="uz-ab-why" aria-labelledby="uz-ab-why-title">
          <h2 id="uz-ab-why-title">A daily streak is a good habit. It is not yet a language.</h2>
          <div className="uz-ab-why-text">
            <p>
              Many language apps are good at bringing you back every day. We wanted the next step:
              to open a whole book, stop at the sentence we didn&rsquo;t understand, and have
              someone explain it properly.
            </p>
            <p>
              Medicine taught us how to study. Go to the source. Ask why. Review before you forget.
              Uzywa brings that same method to learning a language.
            </p>
          </div>
        </section>

        <section className="uz-ab-unis" aria-labelledby="uz-ab-unis-title">
          <h2 id="uz-ab-unis-title">One team, two universities.</h2>
          <ul>
            <li className="uz-ab-uni">
              <span className="uz-ab-emblem uz-ab-emblem-mutah">
                <img
                  src="/about/mutah-emblem.webp"
                  alt="Emblem of Mutah University"
                  width={559}
                  height={640}
                  loading="lazy"
                  decoding="async"
                />
              </span>
              <h3>Mutah University</h3>
              <p>Al-Karak, Jordan</p>
            </li>
            <li className="uz-ab-uni">
              <span className="uz-ab-emblem uz-ab-emblem-ysmu">
                <img
                  src="/about/ysmu-emblem.webp"
                  alt="Emblem of Yerevan State Medical University after Mkhitar Heratsi"
                  width={640}
                  height={640}
                  loading="lazy"
                  decoding="async"
                />
              </span>
              <h3>Yerevan State Medical University</h3>
              <p>Yerevan, Armenia</p>
            </li>
          </ul>
          <p className="uz-ab-note">
            These are the universities where we study. Uzywa is our own project; neither university
            runs or endorses it.
          </p>
        </section>

        <section className="uz-ab-how" aria-label="How Uzywa helps you study">
          <article className="uz-ab-row">
            <div className="uz-ab-row-copy">
              <h2>Emith explains the page in front of you.</h2>
              <p>
                Select a word, a sentence or a paragraph in a book, and Emith, our AI study partner,
                explains it in simple words. A beginner can follow a page that looked out of reach,
                without leaving it to search for the rule.
              </p>
              <Link to="/books" className="uz-ab-link">
                Open the library
                <ArrowUpRight size={18} strokeWidth={2.2} aria-hidden="true" />
              </Link>
            </div>
            <figure className="uz-ab-shot">
              <img
                src="/home/services/book-reader.webp"
                alt="A German story open in Uzywa's reader, with the study helper beside the page"
                width={1262}
                height={884}
                loading="lazy"
                decoding="async"
              />
            </figure>
          </article>

          <article className="uz-ab-row uz-ab-row-flip">
            <div className="uz-ab-row-copy">
              <h2>Flashcards, made while you read and kept in order.</h2>
              <p>
                Turn the words you select into flashcards in a few taps and save them to your own
                decks. Uzywa brings each card back when it is time to review it, so your effort goes
                into remembering, not into making cards.
              </p>
              <Link to="/study" className="uz-ab-link">
                See your flashcards
                <ArrowUpRight size={18} strokeWidth={2.2} aria-hidden="true" />
              </Link>
            </div>
            <figure className="uz-ab-shot">
              <img
                src="/about/flashcards.webp"
                alt="Flashcards made from German words selected on the board"
                width={1600}
                height={952}
                loading="lazy"
                decoding="async"
              />
            </figure>
          </article>
        </section>

        <section className="uz-ab-germany" aria-labelledby="uz-ab-germany-title">
          <div className="uz-ab-germany-copy">
            <h2 id="uz-ab-germany-title">The road to Germany starts with German.</h2>
            <p>
              For a doctor who hopes to train or work there, the language comes first. So that is
              where we began: a path of German lessons from A1 to C1, and a shelf of German medical
              books to practise the words you will need at the bedside.
            </p>
            <p>
              The exams and the paperwork are still yours. We help you arrive with the language.
            </p>
          </div>
          <ul className="uz-ab-books" aria-label="German medical books in the library">
            {BOOKS.map(([title, file]) => (
              <li key={file}>
                <img
                  src={`/book-covers/de-med-${file}.webp`}
                  alt={title}
                  width={600}
                  height={900}
                  loading="lazy"
                  decoding="async"
                />
              </li>
            ))}
          </ul>
        </section>

        <section className="uz-ab-aqua" aria-labelledby="uz-ab-aqua-title">
          <div className="uz-ab-aqua-card">
            <div className="uz-ab-aqua-copy">
              <h2 id="uz-ab-aqua-title">Before Uzywa, we built AquaQBank.</h2>
              <p>
                Medical students in Yerevan had no single place to practise questions and find good
                study material. So we made one.
              </p>
              <dl className="uz-ab-figures">
                <div>
                  <dt>questions</dt>
                  <dd>20,000+</dd>
                </div>
                <div>
                  <dt>sources and PDFs</dt>
                  <dd>500+</dd>
                </div>
                <div>
                  <dt>students</dt>
                  <dd>500+</dd>
                </div>
              </dl>
              <a
                href={AQUAQBANK_URL}
                target="_blank"
                rel="noopener"
                className="uz-ab-button uz-ab-button-light"
              >
                Visit AquaQBank
                <ArrowUpRight size={18} strokeWidth={2.2} aria-hidden="true" />
              </a>
            </div>
            <figure className="uz-ab-aqua-shot">
              <img
                src="/about/aquaqbank.webp"
                alt="The home page of AquaQBank, our question bank for medical students"
                width={1384}
                height={760}
                loading="lazy"
                decoding="async"
              />
            </figure>
          </div>
        </section>

        <section className="uz-ab-end" aria-labelledby="uz-ab-end-title">
          <h2 id="uz-ab-end-title">Open a book. Ask Emith. Keep the words.</h2>
          <div className="uz-ab-actions">
            <Link to="/learn" className="uz-ab-button">
              Start learning
            </Link>
            <Link to="/contact" className="uz-ab-more">
              Contact us
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
