import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { INDUSTRIES } from "@/lib/industries";
import HeroScene from "./hero-scene";

const FEATURES = [
  {
    id: "find", kick: "Find", title: "Fresh roles every day, matched to you",
    text: "Tell it what you want once. Every day it searches Google for Jobs, The Muse, Remotive, USAJOBS and more, then ranks what it finds by how new it is and how well it fits.",
    points: ["Every link is opened first, so dead and expired postings never reach you", "A one-line reason for each match, plus a priority", "Filter by keyword, job type, remote and salary"],
    img: "/landing/jobs.webp", w: 1180, h: 755, alt: "Find jobs table with ranked roles, fit, priority and checked links",
  },
  {
    id: "track", kick: "Track", title: "Every application, from saved to offer",
    text: "Track a role in one click, or paste any job link and the details fill in. Drag cards across Saved, Applied, Interview, Offer and Closed as things move.",
    points: ["Dates, interview times, notes and a contact on every card", "Follow-ups, thank-you notes and referral requests drafted for you", "A weekly goal, a response rate and export to a spreadsheet"],
    img: "/landing/board.webp", w: 1180, h: 572, alt: "Applications board with five stage columns", inset: { img: "/landing/email.webp", w: 560, h: 765, alt: "A drafted thank-you email" },
  },
  {
    id: "prepare", kick: "Prepare", title: "Walk into every interview ready",
    text: "Interviews, deadlines and follow-ups live on one schedule with countdowns, so nothing slips through an inbox again.",
    points: ["A prep checklist and practice questions for your field", "One click adds any event to Google Calendar", "Nudges when an application has gone quiet"],
    img: "/landing/schedule.webp", w: 1180, h: 755, alt: "Schedule with a week view, next interview and prep checklist",
  },
  {
    id: "improve", kick: "Improve", title: "See what’s working, and keep going",
    text: "A job search is long. Insights turns your own activity into progress you can see, and a tip for what to do next.",
    points: ["Your funnel from applied to interview to offer", "Applications per week against your goal", "A streak of weeks you kept applying"],
    img: "/landing/insights.webp", w: 1180, h: 480, alt: "Insights with a week streak, conversion rates and a weekly chart",
  },
];

const FAQ = [
  ["Is it free?", "Yes. Create an account with your email and a password and start straight away."],
  ["Where do the jobs come from?", "Google for Jobs (through JSearch), The Muse, Remotive, USAJOBS and Adzuna, plus a starter list of current postings. Duplicates are merged and every link is checked."],
  ["Is my resume stored?", "No. Your resume is read in your browser to fill in your search, and the file itself is never uploaded or saved."],
  ["Can other people see my applications?", "No. Each account can only ever read its own searches, jobs and applications."],
  ["Does it work on my phone?", "Yes. Open the site on your phone and choose Add to Home Screen to use it like an app."],
];

function Check() {
  return <svg className="lp-check" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10" /><path d="M5.5 10.5l3 3 6-7" /></svg>;
}

export default async function Home() {
  const { data: { user } } = await supabaseServer().auth.getUser();
  if (user) redirect("/dashboard");
  return (
    <div className="lp">
      <header className="top lp-nav">
        <span className="brand"><span className="logo">JT</span>Job Tracker Live</span>
        <nav className="lp-links" aria-label="Page sections"><a href="#features">Features</a><a href="#how">How it works</a><a href="#faq">FAQ</a></nav>
        <div className="row"><Link className="btn ghost sm" href="/login">Sign in</Link><Link className="btn sm" href="/login?mode=signup">Get started</Link></div>
      </header>

      <section className="lp-hero">
        <div className="lp-hero-copy">
          <span className="lp-pill">Free for students and job seekers</span>
          <h1>Your whole job search, <span>in one place.</span></h1>
          <p className="lp-lede">Live job matches every day, every application tracked from saved to offer, and every interview, deadline and follow-up on one schedule.</p>
          <div className="row lp-cta"><Link className="btn lp-big" href="/login?mode=signup">Create your free tracker</Link><a className="btn ghost lp-big" href="#features">See how it works</a></div>
          <ul className="lp-trust"><li>17 industries</li><li>Links checked daily</li><li>Works on your phone</li></ul>
        </div>
        <HeroScene>
          <div className="lp-browser"><div className="lp-dots"><i /><i /><i /></div><img src="/landing/schedule.webp" width="1180" height="755" alt="The tracker's schedule with the next interview and a prep checklist" /></div>
          <div className="lp-phone"><img src="/landing/phone.webp" width="780" height="1688" alt="" /></div>
        </HeroScene>
      </section>

      <section className="lp-pains" aria-label="The problem">
        <p className="lp-kick">Sound familiar?</p>
        <div className="lp-pain-grid">
          <div><s>Twelve job boards in twelve tabs</s><span>One ranked list, refreshed daily</span></div>
          <div><s>Clicking postings that already closed</s><span>Dead links removed before you see them</span></div>
          <div><s>A spreadsheet you stopped updating</s><span>A board that updates as you go</span></div>
          <div><s>A follow-up you forgot to send</s><span>Reminders and a drafted email</span></div>
        </div>
      </section>

      <div id="features" className="lp-features">
        {FEATURES.map((f, i) => (
          <section key={f.id} className={"lp-feature" + (i % 2 ? " flip" : "")}>
            <div className="lp-copy">
              <p className="lp-kick">{f.kick}</p>
              <h2>{f.title}</h2>
              <p className="lp-text">{f.text}</p>
              <ul className="lp-points">{f.points.map((p) => <li key={p}><Check />{p}</li>)}</ul>
            </div>
            <div className="lp-shot">
              <img src={f.img} width={f.w} height={f.h} alt={f.alt} loading="lazy" />
              {f.inset && <img className="lp-inset" src={f.inset.img} width={f.inset.w} height={f.inset.h} alt={f.inset.alt} loading="lazy" />}
            </div>
          </section>
        ))}
      </div>

      <section id="how" className="lp-how">
        <p className="lp-kick">How it works</p>
        <h2>Set up in about a minute</h2>
        <ol className="lp-steps">
          <li><b>1</b><h3>Create an account</h3><p>Just an email and a password.</p></li>
          <li><b>2</b><h3>Upload your resume</h3><p>Or fill in one simple prompt. We fill in your field, roles, location and level.</p></li>
          <li><b>3</b><h3>Your tracker goes live</h3><p>Matching roles appear right away and refresh every day on their own.</p></li>
        </ol>
        <div className="lp-industries">
          <p>Works across</p>
          <ul>{Object.keys(INDUSTRIES).map((k) => <li key={k}>{k}</li>)}<li className="more">and any field you type in</li></ul>
        </div>
      </section>

      <section id="faq" className="lp-faq">
        <h2>Questions</h2>
        {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      </section>

      <section className="lp-final">
        <h2>Start your tracker today</h2>
        <p>It takes about a minute, and it’s free.</p>
        <Link className="btn lp-big" href="/login?mode=signup">Create your free tracker</Link>
      </section>

      <footer className="lp-foot"><span className="brand"><span className="logo">JT</span>Job Tracker Live</span><span>Built with Next.js, Supabase and Vercel.</span></footer>
    </div>
  );
}
