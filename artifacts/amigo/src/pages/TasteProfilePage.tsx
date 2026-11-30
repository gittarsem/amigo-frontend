import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "@workspace/api-client-react";
import { motion } from "framer-motion";
import {
  AudioLines,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  House,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useLocation } from "wouter";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import { tasteProfileApi } from "../api/tasteProfileApi";
import type {
  TasteProfileResponse,
  TasteQuestion,
} from "../types/tasteProfile";

import "../styles/taste-profile.css";

function isProfileNotGenerated(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 400) {
    return false;
  }

  const data = error.data;
  const message =
    typeof data === "object" && data !== null && "message" in data
      ? data.message
      : undefined;

  return (
    message === "Taste profile has not been generated yet" ||
    error.message.includes("Taste profile has not been generated yet")
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

function formatLabel(value: string): string {
  const specialLabels: Record<string, string> = {
    AI: "AI",
    EDM: "EDM",
    HIP_HOP: "Hip Hop",
  };

  return (
    specialLabels[value] ??
    value
      .toLowerCase()
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  );
}

export default function TasteProfilePage() {
  const [, navigate] = useLocation();
  const [profile, setProfile] = useState<TasteProfileResponse | null>(null);
  const [questions, setQuestions] = useState<TasteQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [activeQuestion, setActiveQuestion] = useState(0);
  const questionsTrackRef = useRef<HTMLDivElement>(null);
  const scrollSettleTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;

    const loadTasteProfile = async () => {
      setLoading(true);
      setLoadError("");

      try {
        let data: TasteProfileResponse | null;

        try {
          data = await tasteProfileApi.getProfile();
        } catch (error) {
          if (!isProfileNotGenerated(error)) {
            throw error;
          }
          data = null;
        }

        if (!active) return;
        setProfile(data);

        if (!data?.initialized) {
          const questionData = await tasteProfileApi.getQuestions();
          if (active) {
            setQuestions(questionData);
          }
        } else {
          setQuestions([]);
        }
      } catch (error) {
        if (active) {
          setLoadError(getErrorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadTasteProfile();

    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const answeredCount = useMemo(
    () => questions.filter((question) => answers[question.id]).length,
    [answers, questions],
  );

  useEffect(() => {
    setActiveQuestion(0);
    questionsTrackRef.current?.scrollTo({ left: 0 });
  }, [questions]);

  useEffect(
    () => () => {
      if (scrollSettleTimeoutRef.current !== null) {
        window.clearTimeout(scrollSettleTimeoutRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const track = questionsTrackRef.current;
    if (!track) {
      return;
    }

    track.scrollTo({
      left: activeQuestion * track.clientWidth,
      behavior: "smooth",
    });
  }, [activeQuestion]);

  const handleQuestionsScroll = () => {
    const track = questionsTrackRef.current;
    if (!track || track.clientWidth === 0) {
      return;
    }

    if (scrollSettleTimeoutRef.current !== null) {
      window.clearTimeout(scrollSettleTimeoutRef.current);
    }

    scrollSettleTimeoutRef.current = window.setTimeout(() => {
      const currentTrack = questionsTrackRef.current;
      if (!currentTrack || currentTrack.clientWidth === 0) {
        return;
      }

      const nextIndex = Math.round(
        currentTrack.scrollLeft / currentTrack.clientWidth,
      );
      setActiveQuestion(Math.min(nextIndex, questions.length - 1));
      scrollSettleTimeoutRef.current = null;
    }, 140);
  };

  const selectAnswer = (questionId: string, optionId: string) => {
    setAnswers((current) => ({
      ...current,
      [questionId]: optionId,
    }));
    setSubmitError("");
    setActiveQuestion((current) =>
      Math.min(current + 1, questions.length - 1),
    );
  };

  const generateProfile = async () => {
    const formattedAnswers = questions.map((question) => ({
      questionId: question.id,
      optionId: answers[question.id],
    }));

    if (
      !questions.length ||
      formattedAnswers.some((answer) => !answer.optionId) ||
      generating
    ) {
      return;
    }

    setGenerating(true);
    setSubmitError("");

    try {
      const result = await tasteProfileApi.generate({
        answers: formattedAnswers,
      });

      setProfile(result);
      setQuestions([]);
      setAnswers({});

      const postSignupRedirect = window.sessionStorage.getItem(
        "amigo:post-signup-redirect",
      );
      if (postSignupRedirect) {
        window.sessionStorage.removeItem("amigo:post-signup-redirect");
        navigate(postSignupRedirect);
      }
    } catch (error) {
      setSubmitError(getErrorMessage(error));
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return (
      <main className="taste-page taste-state-page">
        <div className="taste-background" aria-hidden="true">
          <div className="taste-orb taste-orb-one" />
          <div className="taste-orb taste-orb-two" />
        </div>
        <div className="taste-loading-card">
          <div className="taste-loading-icon">
            <AudioLines size={25} />
          </div>
          <p>Understanding your vibe...</p>
        </div>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="taste-page taste-state-page">
        <div className="taste-background" aria-hidden="true">
          <div className="taste-orb taste-orb-one" />
          <div className="taste-orb taste-orb-two" />
        </div>
        <section className="taste-error-card" role="alert">
          <span className="taste-eyebrow">TASTE FINGERPRINT</span>
          <h1>We couldn't load your questions.</h1>
          <p>{loadError}</p>
          <button
            className="taste-primary-button"
            type="button"
            onClick={() => setLoadAttempt((attempt) => attempt + 1)}
          >
            <RefreshCw size={17} />
            Try again
          </button>
        </section>
      </main>
    );
  }

  if (profile?.initialized) {
    return <TasteResult profile={profile} />;
  }

  const allQuestionsAnswered =
    questions.length > 0 && answeredCount === questions.length;

  return (
    <main className="taste-page">
      <div className="taste-background" aria-hidden="true">
        <div className="taste-orb taste-orb-one" />
        <div className="taste-orb taste-orb-two" />
        <div className="taste-grid" />
      </div>

      <section className="taste-container">
        <motion.header
          className="taste-intro"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className="taste-intro-copy">
            <span className="taste-eyebrow">
              <Sparkles size={14} />
              STEP 03 OF 03
            </span>
            <h1>
              Let's understand
              <span> your vibe.</span>
            </h1>
            <p>
              A few quick picks help Amigo shape your taste fingerprint and
              find events and people that feel like your kind of thing.
            </p>
          </div>
          <div className="taste-answer-progress">
            <div className="taste-answer-count">
              <strong>{String(answeredCount).padStart(2, "0")}</strong>
              <span>of {questions.length} answered</span>
            </div>
            <div className="taste-progress-track">
              <motion.div
                className="taste-progress-fill"
                animate={{
                  width: questions.length
                    ? `${(answeredCount / questions.length) * 100}%`
                    : "0%",
                }}
                transition={{ duration: 0.35, ease: "easeOut" }}
              />
            </div>
          </div>
        </motion.header>

        {questions.length === 0 ? (
          <section className="taste-empty-card">
            <div className="taste-empty-icon">
              <AudioLines size={26} />
            </div>
            <h2>No questions are available right now.</h2>
            <p>Please try again in a moment.</p>
            <button
              className="taste-secondary-button"
              type="button"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              <RefreshCw size={16} />
              Reload questions
            </button>
          </section>
        ) : (
          <div
            className="taste-questions"
            ref={questionsTrackRef}
            onScroll={handleQuestionsScroll}
            aria-label="Taste profile questions"
          >
            {questions.map((question, index) => (
              <motion.section
                key={question.id}
                className="taste-question"
                aria-label={`Question ${index + 1} of ${questions.length}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.06, 0.3) }}
              >
                <div className="taste-question-heading">
                  <span className="taste-question-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <span className="taste-question-label">
                      QUESTION {String(index + 1).padStart(2, "0")}
                    </span>
                    <h2>{question.question}</h2>
                  </div>
                  {answers[question.id] && (
                    <span className="taste-question-complete" aria-label="Answered">
                      <Check size={15} />
                    </span>
                  )}
                </div>

                <div className="taste-options" role="group" aria-label={question.question}>
                  {question.options.map((option) => {
                    const active = answers[question.id] === option.id;

                    return (
                      <button
                        key={option.id}
                        className={`taste-option${active ? " active" : ""}`}
                        type="button"
                        aria-pressed={active}
                        onClick={() => selectAnswer(question.id, option.id)}
                      >
                        <span className="taste-option-indicator">
                          {active && <Check size={13} strokeWidth={3} />}
                        </span>
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </motion.section>
            ))}
          </div>
        )}

        {questions.length > 1 && (
          <nav className="taste-question-navigation" aria-label="Question navigation">
            <button
              className="taste-question-nav-button"
              type="button"
              onClick={() => setActiveQuestion((index) => Math.max(0, index - 1))}
              disabled={activeQuestion === 0}
            >
              <ChevronLeft size={17} />
              Previous
            </button>
            <span className="taste-question-position" aria-live="polite">
              {String(activeQuestion + 1).padStart(2, "0")}
              <span> / {String(questions.length).padStart(2, "0")}</span>
            </span>
            <button
              className="taste-question-nav-button"
              type="button"
              onClick={() =>
                setActiveQuestion((index) =>
                  Math.min(questions.length - 1, index + 1),
                )
              }
              disabled={activeQuestion === questions.length - 1}
            >
              Next
              <ChevronRight size={17} />
            </button>
          </nav>
        )}
      </section>

      {questions.length > 0 && (
        <div className="taste-submit-bar">
          <div className="taste-submit-inner">
            <div className="taste-submit-hint" aria-live="polite">
              {submitError ? (
                <span className="taste-submit-error">{submitError}</span>
              ) : (
                <span>
                  {allQuestionsAnswered
                    ? "Your fingerprint is ready to come to life."
                    : `${questions.length - answeredCount} ${
                        questions.length - answeredCount === 1
                          ? "answer"
                          : "answers"
                      } left`}
                </span>
              )}
            </div>
            <button
              className="taste-primary-button"
              type="button"
              disabled={!allQuestionsAnswered || generating}
              onClick={() => void generateProfile()}
            >
              {generating ? (
                <>
                  <RefreshCw className="taste-spin" size={17} />
                  Creating your fingerprint...
                </>
              ) : (
                <>
                  <Sparkles size={17} />
                  Create my taste profile
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {generating && <FingerprintLoader />}
    </main>
  );
}

function FingerprintLoader() {
  return (
    <div className="taste-generating-overlay" role="status" aria-live="polite">
      <motion.div
        className="taste-generating-card"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
      >
        <div className="fingerprint-art">
          <motion.div
            className="fingerprint-glow"
            animate={{ scale: [0.92, 1.08, 0.92], opacity: [0.35, 0.7, 0.35] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
          />
          <svg
            className="fingerprint-svg"
            viewBox="0 0 120 120"
            fill="none"
            aria-hidden="true"
          >
            <motion.path
              d="M60 14c-22 0-40 18-40 40m80 0c0-22-18-40-40-40"
              pathLength={1}
              initial={{ pathLength: 0.15, opacity: 0.3 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            />
            <motion.path
              d="M31 55c0-16 13-29 29-29s29 13 29 29c0 21-4 36-12 49"
              pathLength={1}
              initial={{ pathLength: 0.2, opacity: 0.35 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 1.9, repeat: Infinity, ease: "easeInOut", delay: 0.15 }}
            />
            <motion.path
              d="M43 57c0-9 8-17 17-17s17 8 17 17c0 22-2 34-8 47"
              pathLength={1}
              initial={{ pathLength: 0.1, opacity: 0.25 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 1.7, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
            />
            <motion.path
              d="M55 59c0-3 2-5 5-5s5 2 5 5c0 20 0 33-4 43"
              pathLength={1}
              initial={{ pathLength: 0.15, opacity: 0.3 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut", delay: 0.45 }}
            />
            <motion.path
              d="M20 61c1 20 5 35 13 48m67-48c-1 16-3 29-8 40"
              pathLength={1}
              initial={{ pathLength: 0.15, opacity: 0.3 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
            />
          </svg>
          <motion.span
            className="fingerprint-scan"
            animate={{ y: [-33, 33, -33], opacity: [0, 1, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
        <span className="taste-eyebrow">PERSONALIZING YOUR PROFILE</span>
        <h2>Creating your fingerprint</h2>
        <p>Putting your answers together to find your kind of thing.</p>
        <div className="fingerprint-loading-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </motion.div>
    </div>
  );
}

function TasteResult({ profile }: { profile: TasteProfileResponse }) {
  const [, navigate] = useLocation();
  const dimensions = Object.entries(profile.dimensions)
    .map(([name, value]) => ({
      name,
      label: formatLabel(name),
      value: Math.max(0, Math.min(100, ((value + 1) / 2) * 100)),
    }))
    .filter((dimension) => Number.isFinite(dimension.value))
    .sort((first, second) => second.value - first.value)
    .slice(0, 8);
  const tags = Object.entries(profile.tags)
    .filter(([, score]) => Number.isFinite(score) && score > 0)
    .sort(([, first], [, second]) => second - first)
    .slice(0, 6);

  return (
    <main className="taste-page taste-result-page">
      <div className="taste-background" aria-hidden="true">
        <div className="taste-orb taste-orb-one" />
        <div className="taste-orb taste-orb-two" />
        <div className="taste-grid" />
      </div>
      <section className="taste-container">
        <motion.header
          className="taste-result-header"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <span className="taste-eyebrow">YOUR TASTE PROFILE</span>
          <h1>
            This is <span>your vibe.</span>
          </h1>
          <p>
            This is your starting point. Amigo will keep learning what makes
            an event or connection feel right for you.
          </p>
          <div className="taste-result-actions">
            <button
              className="taste-primary-button"
              type="button"
              onClick={() => navigate("/")}
            >
              <House size={17} />
              Go to home
              <ArrowRight size={17} />
            </button>
            <button
              className="taste-secondary-button"
              type="button"
              onClick={() => navigate("/events?list=1")}
            >
              <CalendarDays size={17} />
              List your event
            </button>
          </div>
        </motion.header>

        <section className="taste-result-grid">
          <div className="taste-result-card taste-chart-card">
            <div className="taste-card-heading">
              <div>
                <span className="taste-card-eyebrow">YOUR TASTE PROFILE</span>
                <h2>Your vibe at a glance</h2>
              </div>
              <span className="taste-card-icon">
                <AudioLines size={19} />
              </span>
            </div>

            <div className="taste-chart-layout">
              <div className="taste-pie-wrap">
                {dimensions.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dimensions}
                        dataKey="value"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius="62%"
                        outerRadius="88%"
                        paddingAngle={3}
                        stroke="none"
                        animationDuration={850}
                      >
                        {dimensions.map((dimension, index) => (
                          <Cell
                            key={dimension.name}
                            fill={TASTE_CHART_COLORS[index % TASTE_CHART_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value, _name, item) => [
                          `${Math.round(Number(value))}%`,
                          item.payload.label,
                        ]}
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid rgba(40, 40, 40, 0.08)",
                          boxShadow: "0 8px 24px rgba(35, 30, 20, 0.1)",
                          fontSize: 12,
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="taste-chart-empty">Your vibe is taking shape</div>
                )}
                {dimensions.length > 0 && (
                  <div className="taste-chart-center" aria-hidden="true">
                    <svg
                      className="taste-chart-fingerprint"
                      viewBox="0 0 64 64"
                      fill="none"
                    >
                      <path d="M32 8C18.7 8 8 18.7 8 32" />
                      <path d="M56 32C56 18.7 45.3 8 32 8" />
                      <path d="M15 33c0-9.4 7.6-17 17-17s17 7.6 17 17c0 11.7-2 18.8-6.2 25" />
                      <path d="M22 34c0-5.5 4.5-10 10-10s10 4.5 10 10c0 11.5-1.1 17.1-4.1 22.7" />
                      <path d="M29 34c0-1.7 1.3-3 3-3s3 1.3 3 3c0 10.1-.4 15.6-2 20.5" />
                      <path d="M8.5 39.5c1.1 7 3.2 12.5 6.4 17" />
                      <path d="M55.5 39.5c-.6 5.2-1.8 9.5-3.8 13.3" />
                    </svg>
                  </div>
                )}
              </div>

              <div className="taste-chart-legend">
                {dimensions.map((dimension, index) => (
                  <motion.div
                    className="taste-legend-item"
                    key={dimension.name}
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.06 }}
                  >
                    <span
                      className="taste-legend-dot"
                      style={{
                        backgroundColor:
                          TASTE_CHART_COLORS[index % TASTE_CHART_COLORS.length],
                      }}
                    />
                    <span>{dimension.label}</span>
                    <strong>{Math.round(dimension.value)}%</strong>
                  </motion.div>
                ))}
                {!dimensions.length && (
                  <p className="taste-no-signals">
                    Your taste profile will become clearer as Amigo learns more.
                  </p>
                )}
              </div>
            </div>
          </div>

          <aside className="taste-result-card taste-signals-card">
            <div className="taste-card-heading">
              <div>
                <span className="taste-card-eyebrow">YOUR INTERESTS</span>
                <h2>Things you might love</h2>
              </div>
              <span className="taste-card-icon">
                <Sparkles size={19} />
              </span>
            </div>
            {tags.length ? (
              <div className="taste-tags">
                {tags.map(([tag], index) => (
                  <motion.span
                    key={tag}
                    className="taste-tag"
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: Math.min(index * 0.04, 0.35) }}
                  >
                    {formatLabel(tag)}
                  </motion.span>
                ))}
              </div>
            ) : (
              <p className="taste-no-signals">
                Your interests will appear here as Amigo learns more about you.
              </p>
            )}
          </aside>
        </section>
      </section>
    </main>
  );
}

const TASTE_CHART_COLORS = [
  "#ff6545",
  "#6ba8a3",
  "#8b83c6",
  "#e9a23b",
  "#4f86c6",
  "#d779a8",
  "#6eaa63",
  "#d16d55",
];
