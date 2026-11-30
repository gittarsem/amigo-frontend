import { FormEvent, useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  X,
} from "lucide-react";
import { useLocation } from "wouter";

import { useAuth } from "../auth/AuthProvider";
import {
  validateApprovedEmail,
  validateApprovedEmailFormat,
} from "../lib/profileSetupUtils";

import "./auth-modal.css";

type AuthMode = "login" | "signup";

type AuthModalProps = {
  mode: AuthMode;
  onClose?: () => void;
};

export function AuthModal({
  mode: initialMode,
  onClose,
}: AuthModalProps) {
  const [, navigate] = useLocation();
  const { login, signup } = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [userName, setUserName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError("");
  }, [initialMode]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  });

  const handleClose = () => {
    if (onClose) {
      onClose();
      return;
    }

    navigate("/");
  };

  const switchMode = () => {
    setError("");

    setMode((current) =>
      current === "login" ? "signup" : "login"
    );
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setError("");
    setIsSubmitting(true);

    try {
      const params = new URLSearchParams(window.location.search);
      const requestedRedirect = params.get("redirect");
      const redirect =
        requestedRedirect?.startsWith("/") && !requestedRedirect.startsWith("//")
          ? requestedRedirect
          : null;

      if (mode === "login") {
        await login({
          email: email.trim(),
          password,
        });

        navigate(redirect ?? "/");
        return;
      }

      if (redirect) {
        window.sessionStorage.setItem("amigo:post-signup-redirect", redirect);
      }

      const emailValidation = await validateApprovedEmail(email);
      if (!emailValidation.valid) {
        setError(
          emailValidation.error ??
            "Use a valid @amigo.com or @iiitu.ac.in email address.",
        );
        setIsSubmitting(false);
        return;
      }

      await signup({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        userName: userName.trim(),
        email: emailValidation.normalized,
        password,
      });

      navigate("/profile/setup");
    } catch (err) {
      if (mode === "signup") {
        window.sessionStorage.removeItem("amigo:post-signup-redirect");
      }
      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.";

      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="auth-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <section
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <button
          type="button"
          className="auth-modal-close"
          onClick={handleClose}
          aria-label="Close"
        >
          <X size={22} />
        </button>

        <div className="auth-modal-inner">
          <div className="auth-brand">
            <span className="auth-brand-dot" />
            <span>amigo</span>
          </div>

          <div className="auth-modal-header">
            <span className="auth-kicker">
              {mode === "login"
                ? "WELCOME BACK"
                : "YOUR PEOPLE ARE OUT THERE"}
            </span>

            <h1 id="auth-modal-title">
              {mode === "login" ? (
                <>
                  Good to
                  <br />
                  <em>see you.</em>
                </>
              ) : (
                <>
                  Make room
                  <br />
                  <em>for more.</em>
                </>
              )}
            </h1>

            <p>
              {mode === "login"
                ? "Pick up where the good stuff starts."
                : "Create your account and start finding people to go with."}
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="auth-form"
          >
            {mode === "signup" && (
              <div className="auth-name-grid">
                <label>
                  <span>First name</span>

                  <input
                    type="text"
                    value={firstName}
                    onChange={(event) =>
                      setFirstName(event.target.value)
                    }
                    placeholder="Tarsem"
                    autoComplete="given-name"
                    required
                  />
                </label>

                <label>
                  <span>Last name</span>

                  <input
                    type="text"
                    value={lastName}
                    onChange={(event) =>
                      setLastName(event.target.value)
                    }
                    placeholder="Gulab"
                    autoComplete="family-name"
                  />
                </label>
              </div>
            )}

            {mode === "signup" && (
              <label>
                <span>Username</span>

                <div className="auth-input-wrap">
                  <span className="auth-input-prefix">
                    @
                  </span>

                  <input
                    type="text"
                    value={userName}
                    onChange={(event) =>
                      setUserName(event.target.value)
                    }
                    placeholder="yourusername"
                    autoComplete="username"
                    required
                  />
                </div>
              </label>
            )}

            <label>
              <span>Email</span>

              <div className="auth-input-wrap">
                <Mail size={17} />

                <input
                  type="email"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder={
                    mode === "signup"
                      ? "you@amigo.com or rollno@iiitu.ac.in"
                      : "you@example.com"
                  }
                  autoComplete="email"
                  required
                />
              </div>
              {mode === "signup" && (() => {
                if (!email.trim()) {
                  return (
                    <small className="mt-1 block text-xs text-black/50">
                      Approved domains: @amigo.com and @iiitu.ac.in
                    </small>
                  );
                }
                const check = validateApprovedEmailFormat(email);
                return (
                  <small
                    className={`mt-1 block text-xs ${
                      check.valid ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {check.valid
                      ? `Approved domain (@${check.domain})`
                      : check.error}
                  </small>
                );
              })()}
            </label>

            <label>
              <span>Password</span>

              <div className="auth-input-wrap">
                <LockKeyhole size={17} />

                <input
                  type={
                    showPassword ? "text" : "password"
                  }
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="••••••••"
                  autoComplete={
                    mode === "login"
                      ? "current-password"
                      : "new-password"
                  }
                  minLength={8}
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() =>
                    setShowPassword(
                      (current) => !current
                    )
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={17} />
                  ) : (
                    <Eye size={17} />
                  )}
                </button>
              </div>

              {mode === "signup" && (
                <small className="auth-password-hint">
                  <Check size={13} />
                  At least 8 characters
                </small>
              )}
            </label>

            {error && (
              <div
                className="auth-error"
                role="alert"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              className="auth-submit"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? mode === "login"
                  ? "Signing in..."
                  : "Creating account..."
                : mode === "login"
                  ? "Log in"
                  : "Create account"}

              {!isSubmitting && (
                <ArrowRight size={17} />
              )}
            </button>
          </form>

          <div className="auth-divider">
            <span />
            <small>or</small>
            <span />
          </div>

          <button
            type="button"
            className="auth-social-button"
            disabled
            title="Google authentication will be added later"
          >
            <span className="google-mark">
              G
            </span>

            Continue with Google

            <small>Coming soon</small>
          </button>

          <p className="auth-legal">
            By continuing, you agree to Amigo's{" "}
            <button type="button">
              Terms
            </button>
            ,{" "}
            <button type="button">
              Privacy Policy
            </button>{" "}
            and{" "}
            <button type="button">
              Community Guidelines
            </button>
            .
          </p>

          <div className="auth-switch">
            <span>
              {mode === "login"
                ? "New to Amigo?"
                : "Already have an account?"}
            </span>

            <button
              type="button"
              onClick={switchMode}
            >
              {mode === "login"
                ? "Create an account"
                : "Log in"}
            </button>
          </div>

          <div className="auth-footer-line">
            Friendship, not swipes.
          </div>
        </div>
      </section>
    </div>
  );
}