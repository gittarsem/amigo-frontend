import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Check,
  Camera,
  Drama,
  Laugh,
  Music2,
  Palette,
  Trophy,
  Cpu,
  Film,
  Utensils,
  Sparkles,
} from "lucide-react";
import { useLocation } from "wouter";

import { interestApi } from "../api/interestApi";
import type { Interest } from "../types/interests";

import "../styles/interests.css";

const INTERESTS: Interest[] = [
  // Music
  { category: "MUSIC", tag: "BOLLYWOOD_MUSIC" },
  { category: "MUSIC", tag: "INDIE_MUSIC" },
  { category: "MUSIC", tag: "EDM" },
  { category: "MUSIC", tag: "ROCK" },
  { category: "MUSIC", tag: "HIP_HOP" },
  { category: "MUSIC", tag: "SUFI" },
  { category: "MUSIC", tag: "MUSIC_FESTIVALS" },

  // Comedy
  { category: "COMEDY", tag: "STAND_UP_COMEDY" },
  { category: "COMEDY", tag: "IMPROV" },

  // Sports
  { category: "SPORTS", tag: "CRICKET" },
  { category: "SPORTS", tag: "FOOTBALL" },
  { category: "SPORTS", tag: "KABADDI" },

  // Movies
  { category: "MOVIES", tag: "BOLLYWOOD_FILMS" },
  { category: "MOVIES", tag: "HOLLYWOOD_FILMS" },
  { category: "MOVIES", tag: "ANIME" },

  // Theatre
  { category: "THEATRE", tag: "THEATRE" },
  { category: "THEATRE", tag: "MUSICALS" },

  // Photography
  { category: "PHOTOGRAPHY", tag: "PHOTOGRAPHY" },

  // Arts & Crafts
  { category: "ARTS_AND_CRAFTS", tag: "POTTERY" },

  // Food
  { category: "FOOD", tag: "FOOD_FESTIVALS" },

  // Technology
  { category: "TECHNOLOGY", tag: "CODING" },
  { category: "TECHNOLOGY", tag: "TECH" },
  { category: "TECHNOLOGY", tag: "STARTUPS" },
  { category: "TECHNOLOGY", tag: "AI" },
];

const CATEGORY_ORDER = [
  "MUSIC",
  "COMEDY",
  "SPORTS",
  "MOVIES",
  "THEATRE",
  "PHOTOGRAPHY",
  "ARTS_AND_CRAFTS",
  "FOOD",
  "TECHNOLOGY",
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  MUSIC: "Music",
  COMEDY: "Comedy",
  SPORTS: "Sports",
  MOVIES: "Movies",
  THEATRE: "Theatre",
  PHOTOGRAPHY: "Photography",
  ARTS_AND_CRAFTS: "Arts & Crafts",
  FOOD: "Food",
  TECHNOLOGY: "Technology",
};

const CATEGORY_META: Record<
  string,
  {
    description: string;
    icon: typeof Music2;
  }
> = {
  MUSIC: {
    description: "The sounds you'd actually show up for.",
    icon: Music2,
  },
  COMEDY: {
    description: "Laughs, shows and good times.",
    icon: Laugh,
  },
  SPORTS: {
    description: "Games, matches and competition.",
    icon: Trophy,
  },
  MOVIES: {
    description: "Films, anime and stories worth watching.",
    icon: Film,
  },
  THEATRE: {
    description: "Live performances and stage experiences.",
    icon: Drama,
  },
  PHOTOGRAPHY: {
    description: "Capturing moments and seeing things differently.",
    icon: Camera,
  },
  ARTS_AND_CRAFTS: {
    description: "Making, creating and getting hands-on.",
    icon: Palette,
  },
  FOOD: {
    description: "Food experiences worth showing up for.",
    icon: Utensils,
  },
  TECHNOLOGY: {
    description: "Things you build, explore and obsess over.",
    icon: Cpu,
  },
};

const INTEREST_LABELS: Record<string, string> = {
  BOLLYWOOD_MUSIC: "Bollywood Music",
  INDIE_MUSIC: "Indie Music",
  EDM: "EDM",
  ROCK: "Rock",
  HIP_HOP: "Hip Hop",
  SUFI: "Sufi",
  MUSIC_FESTIVALS: "Music Festivals",
  STAND_UP_COMEDY: "Stand-up Comedy",
  IMPROV: "Improv",
  CRICKET: "Cricket",
  FOOTBALL: "Football",
  KABADDI: "Kabaddi",
  BOLLYWOOD_FILMS: "Bollywood Films",
  HOLLYWOOD_FILMS: "Hollywood Films",
  ANIME: "Anime",
  THEATRE: "Theatre",
  MUSICALS: "Musicals",
  PHOTOGRAPHY: "Photography",
  POTTERY: "Pottery",
  FOOD_FESTIVALS: "Food Festivals",
  CODING: "Coding",
  TECH: "Tech",
  STARTUPS: "Startups",
  AI: "AI",
};

export default function InterestsPage() {
  const [, navigate] = useLocation();
  const [selected, setSelected] = useState<Interest[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;

    const loadInterests = async () => {
      try {
        const data = await interestApi.getInterests();

        if (mounted) {
          setSelected(data.interests);
        }
      } catch (error) {
        console.error("Failed to load interests:", error);
      }
    };

    void loadInterests();

    return () => {
      mounted = false;
    };
  }, []);

  const grouped = useMemo(() => {
    return INTERESTS.reduce<Record<string, Interest[]>>(
      (acc, interest) => {
        if (!acc[interest.category]) {
          acc[interest.category] = [];
        }

        acc[interest.category].push(interest);
        return acc;
      },
      {},
    );
  }, []);
  const orderedGroups = useMemo(
    () =>
      CATEGORY_ORDER.map((category) => ({
        category,
        interests: grouped[category] ?? [],
      })),
    [grouped],
  );

  const isSelected = (interest: Interest) =>
    selected.some(
      (item) =>
        item.category === interest.category &&
        item.tag === interest.tag,
    );

  const toggleInterest = (interest: Interest) => {
    if (isSelected(interest)) {
      setSelected((current) =>
        current.filter(
          (item) =>
            !(
              item.category === interest.category &&
              item.tag === interest.tag
            ),
        ),
      );

      return;
    }

    if (selected.length >= 20) {
      return;
    }

    setSelected((current) => [...current, interest]);
  };

  const saveInterests = async () => {
    if (!selected.length || saving) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      await interestApi.updateInterests({
        interests: selected,
      });
      navigate("/taste-profile");
    } catch (error) {
      console.error("Failed to save interests:", error);
      setError("We couldn't save your interests. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const selectionProgress = Math.min(
    (selected.length / 20) * 100,
    100,
  );

  return (
    <main className="interests-page">
      <div className="interests-background">
        <div className="interests-orb interests-orb-one" />
        <div className="interests-orb interests-orb-two" />
        <div className="interests-grid" />
      </div>

      <nav className="interests-progressbar" aria-label="Onboarding progress">
        <div className="interests-progress">
          <div className="interests-progress-step completed">
            <span className="interests-progress-number">
              <Check size={13} strokeWidth={3} />
            </span>
            <span>Profile</span>
          </div>

          <div className="interests-progress-line active" />

          <div className="interests-progress-step current" aria-current="step">
            <span className="interests-progress-number">2</span>
            <span>Interests</span>
          </div>

          <div className="interests-progress-line" />

          <div className="interests-progress-step">
            <span className="interests-progress-number">3</span>
            <span>Taste</span>
          </div>
        </div>
      </nav>

      <section className="interests-container">
        <motion.div
          className="interests-intro"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className="interests-intro-copy">
            <div className="intro-badge">
              <Sparkles size={14} />
              <span>STEP 02 OF 03</span>
            </div>

            <h1>
              Pick your <span>interests.</span>
            </h1>

            <p>
              Choose what you enjoy. We’ll use it to find events and people
              that feel like your kind of thing.
            </p>
          </div>

          <div className="selection-progress-wrapper">
            <div className="selection-count">
              <strong>{selected.length.toString().padStart(2, "0")}</strong>
              <span>of 20 selected</span>
            </div>
            <div className="selection-progress-info">
              <span>
                {selected.length
                  ? "Your profile is taking shape"
                  : "Select at least one to continue"}
              </span>
            </div>

            <div className="selection-progress-track">
              <motion.div
                className="selection-progress-fill"
                initial={{ width: 0 }}
                animate={{
                  width: `${selectionProgress}%`,
                }}
                transition={{
                  duration: 0.4,
                  ease: "easeOut",
                }}
              />
            </div>
          </div>
        </motion.div>

        <div className="interest-groups">
          {orderedGroups.map(
            ({ category, interests }, categoryIndex) => {
              const meta = CATEGORY_META[category];

              const Icon = meta.icon;

              const categorySelectedCount =
                interests.filter(isSelected).length;

              return (
                <motion.section
                  key={category}
                  className="interest-group"
                  initial={{
                    opacity: 0,
                    y: 25,
                  }}
                  whileInView={{
                    opacity: 1,
                    y: 0,
                  }}
                  viewport={{
                    once: true,
                    amount: 0.15,
                  }}
                  transition={{
                    duration: 0.5,
                    delay: categoryIndex * 0.04,
                  }}
                >
                  <div className="interest-group-header">
                    <div className="category-icon">
                      <Icon size={19} strokeWidth={1.8} />
                    </div>

                    <div className="category-copy">
                      <div className="category-title-row">
                        <h2>{CATEGORY_LABELS[category]}</h2>

                        <AnimatePresence>
                          {categorySelectedCount > 0 && (
                            <motion.span
                              className="category-count"
                              initial={{
                                opacity: 0,
                                scale: 0.7,
                              }}
                              animate={{
                                opacity: 1,
                                scale: 1,
                              }}
                              exit={{
                                opacity: 0,
                                scale: 0.7,
                              }}
                            >
                              {categorySelectedCount}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>

                      <p>{meta.description}</p>
                    </div>
                  </div>

                  <div className="interest-chips">
                    {interests.map((interest) => {
                      const active =
                        isSelected(interest);

                      return (
                        <motion.button
                          key={`${interest.category}-${interest.tag}`}
                          type="button"
                          className={`interest-chip ${
                            active ? "active" : ""
                          }`}
                          onClick={() =>
                            toggleInterest(interest)
                          }
                          whileHover={{
                            y: -3,
                            scale: 1.02,
                          }}
                          whileTap={{
                            scale: 0.95,
                          }}
                          transition={{
                            type: "spring",
                            stiffness: 400,
                            damping: 20,
                          }}
                        >
                          <AnimatePresence mode="wait">
                            {active ? (
                              <motion.span
                                key="check"
                                className="chip-check"
                                initial={{
                                  opacity: 0,
                                  scale: 0.5,
                                }}
                                animate={{
                                  opacity: 1,
                                  scale: 1,
                                }}
                                exit={{
                                  opacity: 0,
                                  scale: 0.5,
                                }}
                              >
                                <Check
                                  size={14}
                                  strokeWidth={3}
                                />
                              </motion.span>
                            ) : (
                              <motion.span
                                key="plus"
                                className="chip-plus"
                                initial={{
                                  opacity: 0,
                                }}
                                animate={{
                                  opacity: 0.45,
                                }}
                              >
                                +
                              </motion.span>
                            )}
                          </AnimatePresence>

                          <span>
                            {INTEREST_LABELS[interest.tag] ??
                              interest.tag}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.section>
              );
            },
          )}
        </div>

        {error && (
          <p className="interests-error" role="alert">
            {error}
          </p>
        )}

        <motion.div
          className="interests-bottom"
          initial={{
            opacity: 0,
            y: 30,
          }}
          animate={{
            opacity: 1,
            y: 0,
          }}
          transition={{
            delay: 0.4,
          }}
        >
          <div className="bottom-message">
            <div className="bottom-spark">
              <Sparkles size={16} />
            </div>

            <div>
              <strong>
                {selected.length
                  ? "Looking good."
                  : "Your vibe starts here."}
              </strong>

              <span>
                {selected.length
                  ? "Choose a few more if you want."
                  : "Pick at least one interest to continue."}
              </span>
            </div>
          </div>

          <motion.button
            type="button"
            className="interests-continue-button"
            disabled={!selected.length || saving}
            onClick={saveInterests}
            whileHover={
              selected.length && !saving
                ? {
                    scale: 1.02,
                    y: -2,
                  }
                : undefined
            }
            whileTap={
              selected.length && !saving
                ? {
                    scale: 0.98,
                  }
                : undefined
            }
          >
            <span>
              {saving
                ? "Saving..."
                : "Continue to taste"}
            </span>

            {!saving && (
              <span className="continue-icon">
                <ArrowRight size={18} />
              </span>
            )}
          </motion.button>
        </motion.div>
      </section>
    </main>
  );
}