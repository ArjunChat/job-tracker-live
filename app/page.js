import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";

export default async function Home() {
  const { data: { user } } = await supabaseServer().auth.getUser();
  if (user) redirect("/dashboard");
  return (
    <>
      <header className="top"><span className="brand"><span className="logo">JT</span>Job Tracker Live</span><Link className="btn sm" href="/login">Sign in</Link></header>
      <section className="band">
        <div className="kick">Any industry · Any role</div>
        <h1>Tell us what you want. Get a live job tracker.</h1>
        <p>Describe the job you are after. We find matching roles from Google for Jobs, The Muse and other job boards, check every link, rank the newest and best fits first, and keep track of every application until you get an offer.</p>
        <div className="steps">
          <div><b>1</b><span>Create an account with your email and a password.</span></div>
          <div><b>2</b><span>Upload your resume, or describe your search in a sentence. We fill in the rest.</span></div>
          <div><b>3</b><span>Your tracker refreshes every day, and whenever you press Refresh.</span></div>
        </div>
        <p style={{ marginTop: 20 }}><Link className="btn" href="/login">Get started</Link></p>
      </section>
      <section className="features">
        <div><h3>Live, checked roles</h3><p>New postings every day. Links that are dead or expired are removed before you see them.</p></div>
        <div><h3>Every application in one place</h3><p>Move roles from Saved to Applied, Interview and Offer, with dates, interview times and notes.</p></div>
        <div><h3>Your schedule</h3><p>Interviews, deadlines and follow-ups with countdowns, a prep checklist, practice questions and Google Calendar links.</p></div>
        <div><h3>Emails in one click</h3><p>Follow-ups, thank-you notes and referral requests drafted for each application.</p></div>
        <div><h3>Insights that keep you going</h3><p>Your funnel, response rates, weekly activity and your application streak.</p></div>
        <div><h3>Works on your phone</h3><p>Add it to your home screen and use it like an app. Export everything to a spreadsheet any time.</p></div>
      </section>
    </>
  );
}
