import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  MapPin,
  Search,
  UserRound,
  X,
} from "lucide-react";
import { Link, useLocation } from "wouter";

import { useAuth } from "../auth/AuthProvider";
import {
  landingCategories,
  landingEvents,
} from "../data/landing";

import "./landing-page.css";

export function LandingPage() {
  const [location, navigate] = useLocation();
  const { user, isLoading } = useAuth();

  const [city, setCity] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [activeEvent, setActiveEvent] = useState(0);
  const [destinationOpen, setDestinationOpen] = useState(false);

  const event = landingEvents[activeEvent];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveEvent((current) => (current + 1) % landingEvents.length);
    }, 4500);

    return () => window.clearInterval(timer);
  }, []);

  const nearbyEvents = useMemo(() => {
    if (!selectedCategory) {
      return landingEvents.slice(0, 2);
    }

    const matching = landingEvents.filter(
      (item) => item.category === selectedCategory,
    );

    const remaining = landingEvents.filter(
      (item) => item.category !== selectedCategory,
    );

    return [...matching, ...remaining].slice(0, 2);
  }, [selectedCategory]);

  const popularCities = [
    "Una",
    "Chandigarh",
    "Amritsar",
    "Delhi",
    "Manali",
    "Shimla",
  ];

  const handleExplore = () => {
    const params = new URLSearchParams();

    if (city.trim()) {
      params.set("city", city.trim());
    }

    if (selectedCategory) {
      params.set("category", selectedCategory);
    }

    const query = params.toString();

    setDestinationOpen(false);

    navigate(query ? `/discover?${query}` : "/discover");
  };

  const handleCitySelect = (value: string) => {
    setCity(value);
  };

  const handleEventClick = () => {
    navigate("/signup");
  };

  const handleCategorySelect = (category: string) => {
    setSelectedCategory((current) =>
      current === category ? "" : category,
    );
  };

  return (
    <div className="landing-page">
      {location === "/" ? (
        <div className="landing-nav-spacer" aria-hidden="true" />
      ) : (
        <nav className="landing-nav landing-shell">
          <Link href="/" className="landing-wordmark">
            <span className="landing-brand-dot" />
            amigo
          </Link>

          <div className="landing-links">
            <Link href="/discover">Discover</Link>
            <Link href="/clans">Communities</Link>
            <Link href="/events?list=1">List an event</Link>
            {!isLoading && user ? (
              <Link
                href="/profile"
                className="landing-account"
                title="Open your profile"
              >
                <UserRound size={16} />
                {`${user.firstName} ${user.lastName}`.trim() || user.userName}
              </Link>
            ) : !isLoading ? (
              <>
                <Link href="/login">Log in</Link>
                <Link
                  href="/signup"
                  className="landing-nav-button"
                >
                  Get started
                </Link>
              </>
            ) : null}
          </div>
        </nav>
      )}

      <main>
        <section className="landing-hero landing-shell">
          <div className="landing-copy">
            <h1>
              Find your
              <br />
              people.
              <br />
              <span className="landing-heading-accent">
                Go together.
              </span>
            </h1>

            <p className="landing-description">
              Discover something you love, meet people who get you,
              and make a plan that gets you out the door.
            </p>

            <div className="landing-discovery">
              <button
                type="button"
                className="landing-search-box"
                onClick={() => setDestinationOpen(true)}
              >
                <div className="landing-search-icon">
                  <MapPin
                    size={20}
                    strokeWidth={1.8}
                  />
                </div>

                <div className="landing-search-content">
                  <span>EXPLORE YOUR CITY</span>

                  <strong>
                    {city || "Where do you want to go?"}
                  </strong>
                </div>

                <div className="landing-search-button">
                  <Search
                    size={19}
                    strokeWidth={2}
                  />
                </div>
              </button>
            </div>

            <div className="landing-nearby">
              <div className="landing-nearby-heading">
                <div>
                  <span>HAPPENING AROUND YOU</span>

                  <strong>
                    Things worth stepping out for.
                  </strong>
                </div>

                <Link href="/discover">
                  See all
                  <ArrowUpRight size={14} />
                </Link>
              </div>

              <div className="landing-nearby-list">
                {nearbyEvents.map((item) => (
                  <button
                    type="button"
                    className="landing-nearby-item"
                    key={item.title}
                    onClick={handleEventClick}
                  >
                    <div className="landing-nearby-marker">
                      <CalendarDays
                        size={17}
                        strokeWidth={1.7}
                      />
                    </div>

                    <div className="landing-nearby-content">
                      <span>
                        {item.category.toUpperCase()}
                      </span>

                      <strong>{item.title}</strong>

                      <small>
                        {item.location} · {item.date}
                      </small>
                    </div>

                    <ChevronRight
                      size={17}
                      strokeWidth={1.7}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="landing-feature-wrap">
            <button
              type="button"
              className="landing-feature-card"
              onClick={handleEventClick}
              aria-label={`Explore ${event.title}`}
            >
              <div
                className="landing-feature-image"
                key={event.image}
              >
                <img
                  src={event.image}
                  alt={event.title}
                />

                <div className="landing-feature-overlay" />

                <div className="landing-feature-category">
                  {event.category}
                </div>

                <div className="landing-feature-arrow">
                  <ArrowUpRight
                    size={21}
                    strokeWidth={1.8}
                  />
                </div>
              </div>

              <div className="landing-feature-content">
                <div className="landing-feature-topline">
                  <span>HAPPENING NEAR YOU</span>
                </div>

                <h2>{event.title}</h2>

                <div className="landing-feature-meta">
                  <span>
                    <MapPin
                      size={15}
                      strokeWidth={1.8}
                    />
                    {event.location}
                  </span>

                  <span>{event.date}</span>
                </div>

                <div className="landing-feature-footer">
                  <strong>
                    {event.going} people going
                  </strong>

                  <span>
                    {event.lookingForBuddy} looking for a buddy
                  </span>
                </div>
              </div>
            </button>

            <div className="landing-slider">
              {landingEvents.map((item, index) => (
                <button
                  key={item.title}
                  type="button"
                  className={
                    index === activeEvent
                      ? "landing-slider-dot active"
                      : "landing-slider-dot"
                  }
                  onClick={() => setActiveEvent(index)}
                  aria-label={`Show ${item.title}`}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="landing-host-section">
          <div className="landing-host-shell landing-shell">
            <div className="landing-host-copy">
              <span className="landing-host-eyebrow">
                FOR THE PEOPLE WHO MAKE IT HAPPEN
              </span>
              <h2>
                Got something
                <br />
                <em>worth showing up for?</em>
              </h2>
              <p>
                Bring your event to Amigo. Share the details, find your
                crowd, and make it easier for good people to show up together.
              </p>
              <Link
                href="/events?list=1"
                className="landing-host-button"
              >
                List your first event
                <ArrowRight size={18} />
              </Link>
              <span className="landing-host-note">
                Your event will be reviewed before it goes live.
              </span>
            </div>

            <div className="landing-host-art" aria-hidden="true">
              <div className="landing-host-orbit landing-host-orbit-one" />
              <div className="landing-host-orbit landing-host-orbit-two" />
              <div className="landing-host-ticket">
                <div className="landing-host-ticket-top">
                  <span className="landing-host-ticket-mark">
                    <span className="landing-brand-dot" />
                    amigo
                  </span>
                  <span>YOUR EVENT</span>
                </div>
                <div className="landing-host-ticket-center">
                  <div className="landing-host-calendar">
                    <CalendarDays size={24} strokeWidth={1.7} />
                  </div>
                  <strong>
                    A little something
                    <br />
                    worth sharing.
                  </strong>
                  <span>YOUR NEXT GREAT GATHERING STARTS HERE</span>
                </div>
                <div className="landing-host-ticket-bottom">
                  <span>YOUR IDEA</span>
                  <span className="landing-host-ticket-arrow">
                    <ArrowUpRight size={17} />
                  </span>
                </div>
              </div>
              <div className="landing-host-stamp">
                <span>GOOD PLANS</span>
                <strong>START<br />WITH YOU</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-secondary landing-shell">
          <div className="landing-secondary-heading">
            <div>
              <span>HOW AMIGO WORKS</span>

              <h2>
                From “maybe”
                <br />
                to <em>meet you there.</em>
              </h2>
            </div>

            <p>
              Amigo helps you discover something worth doing,
              find people who fit the vibe, and actually make
              the plan.
            </p>
          </div>

          <div className="landing-steps">
            <article>
              <span>01</span>

              <div>
                <h3>Find a thing</h3>

                <p>
                  Discover events, activities and plans happening
                  around your city.
                </p>
              </div>
            </article>

            <article>
              <span>02</span>

              <div>
                <h3>Find your people</h3>

                <p>
                  Meet people based on interests, event preferences
                  and compatibility.
                </p>
              </div>
            </article>

            <article>
              <span>03</span>

              <div>
                <h3>Go together</h3>

                <p>
                  Turn an interesting event into an actual plan
                  with someone you would enjoy going with.
                </p>
              </div>
            </article>
          </div>
        </section>

        <section className="landing-bottom-cta">
          <div className="landing-shell">
            <span>YOUR NEXT GOOD STORY</span>

            <h2>
              Stop saying
              <br />
              <em>“we should.”</em>
            </h2>

            <Link
              href="/signup"
              className="landing-bottom-button"
            >
              Get started
              <ArrowRight size={18} />
            </Link>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-main landing-shell">
          <div className="landing-footer-brand">
            <Link href="/" className="landing-wordmark">
              <span className="landing-brand-dot" />
              amigo
            </Link>
            <p>
              Good things happen when you find your people.
            </p>
          </div>

          <nav className="landing-footer-links" aria-label="Footer navigation">
            <div>
              <span>EXPLORE</span>
              <Link href="/discover">Discover events</Link>
              <Link href="/clans">Communities</Link>
            </div>
            <div>
              <span>HOST</span>
              <Link href="/events?list=1">List an event</Link>
              <Link href="/login">Log in</Link>
            </div>
          </nav>

          <div className="landing-footer-cta">
            <span>HAVE A PLAN IN MIND?</span>
            <Link href="/events?list=1">
              Bring it to Amigo
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
        <div className="landing-footer-bottom landing-shell">
          <span>© {new Date().getFullYear()} Amigo</span>
          <span>Made for finding your people.</span>
        </div>
      </footer>

      {destinationOpen && (
        <div
          className="destination-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setDestinationOpen(false);
            }
          }}
        >
          <div
            className="destination-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="destination-title"
          >
            <div className="destination-header">
              <div>
                <span className="destination-eyebrow">
                  DESTINATION
                </span>

                <h2 id="destination-title">
                  Where would you like to go?
                </h2>
              </div>

              <button
                type="button"
                className="destination-close"
                onClick={() => setDestinationOpen(false)}
                aria-label="Close destination search"
              >
                <X size={21} />
              </button>
            </div>

            <div className="destination-search">
              <Search
                size={22}
                strokeWidth={1.8}
              />

              <input
                autoFocus
                value={city}
                onChange={(event) =>
                  setCity(event.target.value)
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    handleExplore();
                  }
                }}
                placeholder="Search city, area or landmark"
                aria-label="Search city, area or landmark"
              />
            </div>

            <p className="destination-helper">
              Choose a city first. Then pick the kind of thing
              you want to do.
            </p>

            <section className="destination-section">
              <div className="destination-section-heading">
                <span>POPULAR PLACES</span>
              </div>

              <div className="destination-chips">
                {popularCities.map((place) => (
                  <button
                    key={place}
                    type="button"
                    className={
                      city === place
                        ? "destination-chip selected"
                        : "destination-chip"
                    }
                    onClick={() =>
                      handleCitySelect(place)
                    }
                  >
                    <MapPin size={14} />
                    {place}

                    {city === place && (
                      <Check size={13} />
                    )}
                  </button>
                ))}
              </div>
            </section>

            <section className="destination-section">
              <div className="destination-section-heading">
                <span>WHAT DO YOU FEEL LIKE?</span>

                {selectedCategory && (
                  <button
                    type="button"
                    className="destination-clear"
                    onClick={() =>
                      setSelectedCategory("")
                    }
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="destination-category-grid">
                {landingCategories
                  .slice(0, 6)
                  .map((category) => {
                    const selected =
                      selectedCategory === category.label;

                    return (
                      <button
                        key={category.label}
                        type="button"
                        className={
                          selected
                            ? "destination-category selected"
                            : "destination-category"
                        }
                        onClick={() =>
                          handleCategorySelect(
                            category.label,
                          )
                        }
                      >
                        <span className="destination-category-icon">
                          {category.emoji}
                        </span>

                        <span>{category.label}</span>

                        {selected && (
                          <Check size={15} />
                        )}
                      </button>
                    );
                  })}
              </div>
            </section>

            <button
              type="button"
              className="destination-submit"
              onClick={handleExplore}
            >
              <span>
                {city
                  ? `Explore ${city}`
                  : "Explore what's happening"}
              </span>

              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}