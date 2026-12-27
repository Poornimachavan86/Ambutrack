import { useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import heroImage from '../assets/hero.png'

function LandingPage() {
  const pageRef = useRef(null)

  useLayoutEffect(() => {
    const context = gsap.context(() => {
      gsap.from('[data-hero-reveal]', {
        y: 26,
        opacity: 0,
        duration: 0.9,
        stagger: 0.12,
        ease: 'power3.out',
      })
      gsap.from('.preview-card', {
        x: 42,
        opacity: 0,
        rotateY: -12,
        duration: 1.1,
        delay: 0.25,
        ease: 'power3.out',
      })
      gsap.from('.landing-roles a', {
        y: 24,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        delay: 0.65,
        ease: 'power2.out',
      })
    }, pageRef)

    return () => context.revert()
  }, [])

  return (
    <main className="landing-page" ref={pageRef}>
      <nav className="landing-nav">
        <Link className="landing-brand" to="/">
          <span>M</span>
          <b>MediRoute</b>
        </Link>
        <div>
          <Link to="/login">Patient login</Link>
          <Link to="/admin/login">Admin login</Link>
        </div>
      </nav>
      <section className="landing-hero" style={{ '--hero-image': `url(${heroImage})` }}>
        <div className="landing-copy">
          <span className="eyebrow" data-hero-reveal>IOT TIME-SERIES ANALYTICS</span>
          <h1 data-hero-reveal>Observe every signal.<br /><em>Understand every trend.</em></h1>
          <p data-hero-reveal>
            MediRoute analyzes connected-device telemetry, historical measurements,
            Wokwi simulations, and explicitly labeled synthetic datasets from one
            source-aware operations workspace.
          </p>
          <div className="landing-actions" data-hero-reveal>
            <Link className="button button-primary" to="/admin/login">Open analytics workspace</Link>
            <Link className="button landing-secondary" to="/login">Account access</Link>
          </div>
          <div className="landing-proof" data-hero-reveal>
            <span><b>Source</b> labeled telemetry</span>
            <span><b>Historical</b> stored readings</span>
            <span><b>Role</b> protected access</span>
          </div>
        </div>
        <div className="landing-preview">
          <div className="preview-glow" />
          <div className="preview-card">
            <div className="preview-top">
              <span>DATA SOURCE STATUS</span>
              <i />
            </div>
            <div className="preview-map">
              <span className="map-road road-one" />
              <span className="map-road road-two" />
              <span className="map-pulse pulse-one" />
              <span className="map-pulse pulse-two" />
              <span className="map-pulse pulse-three" />
              <b className="preview-ambulance">+</b>
            </div>
            <div className="preview-metrics">
              <span><small>Actual</small><b>Source verified</b></span>
              <span><small>Wokwi</small><b>Clearly labeled</b></span>
              <span><small>Synthetic</small><b>Never physical</b></span>
            </div>
          </div>
        </div>
      </section>
      <section className="landing-roles">
        <Link to="/admin/login"><span>01</span><b>Analytics</b><p>Explore stored measurements and time-series trends.</p></Link>
        <Link to="/admin/login"><span>02</span><b>Fleet</b><p>Monitor source-labeled connected-device telemetry.</p></Link>
        <Link to="/admin/login"><span>03</span><b>Anomalies</b><p>Inspect statistically unusual observations.</p></Link>
        <Link to="/admin/login"><span>04</span><b>Reports</b><p>Filter, analyze, and export historical data.</p></Link>
      </section>
    </main>
  )
}

export default LandingPage
