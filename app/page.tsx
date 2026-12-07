import { ApplyForm } from "@/components/ApplyForm";
import { ProductPhotoView } from "@/components/ProductPhoto";
import { berryPhoto, originalPhoto, sourPhoto } from "@/components/product-photos";
import { sportListUnavailable, type SportChoice } from "@/lib/apply-sport";
import { listSports } from "@/lib/catalog";
import { supabaseConfigured } from "@/lib/env";
import { ABOUT_US } from "@/lib/about-copy";
import { TEAM_KEEP_ABOUT } from "@/lib/quote-copy";
import { openResume } from "@/lib/resume";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ resume?: string }> }) {
  const { resume } = await searchParams;
  const initialResume = resume ? await openResume(resume) : null;
  let sports: SportChoice[] = [];
  let sportsError = false;
  const configured = supabaseConfigured();
  if (!configured) {
    sportsError = true;
    console.error("sport list failed: supabase is not configured");
  } else {
    try {
      sports = await listSports();
      if (sportListUnavailable(sports)) {
        sports = [];
        sportsError = true;
        console.error("sport list failed: no sports with product names");
      }
    } catch (error) {
      sports = [];
      sportsError = true;
      console.error("sport list failed", error instanceof Error ? error.message : "error");
    }
  }

  return (
    <main>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow">Alberta teams, clubs and groups</span>
            <h1>Raise more.<br /><em>Stress less.</em></h1>
            <p className="lede">
              Freeze-dried candy fundraisers for local groups. Supporters pay online, we make and deliver the order, and your organizer hands it out.
            </p>
            <div className="stats">
              <div><strong className="stat-phrase">Pay online or by order sheet</strong></div>
              <div><strong>$0</strong><span>upfront to your group</span></div>
            </div>
            <p>{TEAM_KEEP_ABOUT}</p>
            <p><a className="btn btn-gold" href="#apply">Start my fundraiser</a></p>
          </div>
          <div>
            {!configured && <p className="lede">The application form needs the server environment before it can save.</p>}
            <ApplyForm sports={sports} sportsError={sportsError} initialResume={initialResume} />
          </div>
        </div>
      </section>

      <section className="section alt" id="how">
        <div className="wrap">
          <p className="kicker">The process</p>
          <h2>Up and running fast</h2>
          <p className="sub">From the first quote to the first sale. We handle the shop. You hand out the order.</p>
          <p>{TEAM_KEEP_ABOUT}</p>
          <div className="grid-3" style={{ marginTop: 28 }}>
            <article className="panel">
              <div className="step-no">01</div>
              <h3>Calculate your fundraiser</h3>
              <p>Tell us about your group. The estimate stays on this page. No paperwork.</p>
            </article>
            <article className="panel">
              <div className="step-no">02</div>
              <h3>Share your link</h3>
              <p>Each participant gets a link to text. Buyers can split one order across several participants.</p>
            </article>
            <article className="panel">
              <div className="step-no">03</div>
              <h3>We deliver, you hand out</h3>
              <p>Buyers pay by card. We produce the candy and deliver it in bulk to the organizer.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="section" id="products">
        <div className="wrap">
          <p className="kicker">What we sell</p>
          <h2>Rainbow candy shells</h2>
          <p className="sub">Three flavours, sold by the bag. Original, Berry, and Sour.</p>
          <div className="grid-3" style={{ marginTop: 28 }}>
            <article className="panel">
              <ProductPhotoView photo={originalPhoto} />
              <p className="kicker">Orange rim</p>
              <h3>Original</h3>
              <p>The classic rainbow candy shell. The stand-in picture stays until the real bag photo is ready.</p>
            </article>
            <article className="panel">
              <ProductPhotoView photo={berryPhoto} />
              <p className="kicker">Red rim</p>
              <h3>Berry</h3>
              <p>The berry rainbow candy shell. The stand-in picture stays until the real bag photo is ready.</p>
            </article>
            <article className="panel">
              <ProductPhotoView photo={sourPhoto} />
              <p className="kicker">Lime rim</p>
              <h3>Sour</h3>
              <p>The sour rainbow candy shell. The stand-in picture stays until the real bag photo is ready.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="section navy" id="why">
        <div className="wrap">
          <p className="kicker" style={{ color: "#e8c85a" }}>Why groups choose us</p>
          <h2>Fundraising that's easy to run.</h2>
          <div className="grid-3" style={{ marginTop: 28 }}>
            <article className="panel">
              <h3>Nothing to pay up front.</h3>
              <p>No upfront cost. [NEEDS CHRIS'S SHIPPING-MINIMUM WORDING]</p>
            </article>
            <article className="panel">
              <h3>Easy payments.</h3>
              <p>Supporters pay online, and parents can log cash orders and pay the total by card. Your organizer has nothing to count.</p>
            </article>
            <article className="panel">
              <h3>We handle the candy.</h3>
              <p>We make your whole order and deliver it to your organizer, ready to hand out.</p>
            </article>
          </div>
          <p style={{ marginTop: 28 }}>Bags are $12 (GST included), and your group keeps $5 on every bag. That's about 42% of every sale, and you can watch progress live.</p>
          <p style={{ marginTop: 16 }}><a className="btn btn-gold" href="#apply">Calculate your fundraiser</a></p>
        </div>
      </section>

      <section className="section alt" id="about">
        <div className="wrap about-us">
          <h2>{ABOUT_US.heading}</h2>
          <p className="sub about-tagline">{ABOUT_US.tagline}</p>
          <p className="about-body">{ABOUT_US.body}</p>
          <p className="about-signoff">{ABOUT_US.signOff}</p>
        </div>
      </section>
    </main>
  );
}
