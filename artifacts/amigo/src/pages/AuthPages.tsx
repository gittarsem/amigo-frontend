import { FormEvent, useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight, ArrowLeft, Loader2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import {
  validateApprovedEmail,
  validateApprovedEmailFormat,
} from "../lib/profileSetupUtils";

function AuthLayout({
  children,
  eyebrow,
  title,
  description,
}: {
  children: React.ReactNode;
  eyebrow: string;
  title: string;
  description: string;
}) {
  const [, navigate] = useLocation();

  return (
    <main className="min-h-screen bg-[#f7f4ee] px-5 py-6 md:px-10">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl flex-col">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="flex items-center gap-2"
          >
            <span className="h-3 w-3 rounded-full bg-[#ff6545]" />
            <span className="text-xl font-bold tracking-[-0.05em]">
              amigo
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex items-center gap-2 text-sm text-black/55 hover:text-black"
          >
            <ArrowLeft size={15} />
            Back
          </button>
        </div>

        <div className="grid flex-1 place-items-center py-12">
          <div className="w-full max-w-md">
            <div className="mb-8">
              <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[#b52848]">
                {eyebrow}
              </p>

              <h1 className="text-5xl font-medium leading-[0.95] tracking-[-0.055em] text-[#202942] md:text-6xl">
                {title}
              </h1>

              <p className="mt-5 text-base leading-7 text-[#69738d]">
                {description}
              </p>
            </div>

            {children}
          </div>
        </div>
      </div>
    </main>
  );
}

function Field({
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  autoComplete,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-bold uppercase tracking-[0.14em] text-black/50">
        {label}
      </span>

      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full rounded-2xl border border-black/10 bg-white px-5 py-4 text-base outline-none transition focus:border-[#ff6545] focus:ring-4 focus:ring-[#ff6545]/10"
      />
    </label>
  );
}

export function LoginPage() {
  const [, navigate] = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      await login({
        email: email.trim(),
        password,
      });

      const requestedRedirect = new URLSearchParams(
        window.location.search,
      ).get("redirect");
      const redirect =
        requestedRedirect?.startsWith("/") &&
        !requestedRedirect.startsWith("//")
          ? requestedRedirect
          : "/";

      navigate(redirect);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Good to see you."
      description="Sign in and get back to finding people, plans and things worth showing up for."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          placeholder="you@example.com"
          autoComplete="email"
        />

        <Field
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          placeholder="Your password"
          autoComplete="current-password"
        />

        {error && (
          <div className="rounded-2xl bg-[#b52848]/8 px-4 py-3 text-sm text-[#b52848]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-between rounded-full bg-[#ff6545] px-6 py-4 font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              Signing in
              <Loader2 className="animate-spin" size={18} />
            </>
          ) : (
            <>
              Sign in
              <ArrowRight size={18} />
            </>
          )}
        </button>

        <p className="text-center text-sm text-black/50">
          New to Amigo?{" "}
          <Link
            href="/signup"
            className="font-semibold text-black hover:text-[#b52848]"
          >
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export function SignupPage() {
  const [, navigate] = useLocation();
  const { signup } = useAuth();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [userName, setUserName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    setError("");

    if (
      !firstName.trim() ||
      !lastName.trim() ||
      !userName.trim() ||
      !email.trim() ||
      !password
    ) {
      setError("Please complete all fields.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);

    try {
      const emailValidation = await validateApprovedEmail(email);
      if (!emailValidation.valid) {
        setError(
          emailValidation.error ??
            "Use a valid @amigo.com or @iiitu.ac.in email address.",
        );
        setLoading(false);
        return;
      }

      await signup({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        userName: userName.trim(),
        email: emailValidation.normalized,
        password,
      });

      // New user flow:
      // Signup → Profile → Interests → Taste Profile → Home
      navigate("/profile/setup");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create your account.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      eyebrow="Start your Amigo"
      title="Make room for more."
      description="Create your account first. Then we'll learn what kind of people, places and plans feel like you."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <Field
            label="First name"
            value={firstName}
            onChange={setFirstName}
            placeholder="Aarav"
            autoComplete="given-name"
          />

          <Field
            label="Last name"
            value={lastName}
            onChange={setLastName}
            placeholder="Mehta"
            autoComplete="family-name"
          />
        </div>

        <Field
          label="Username"
          value={userName}
          onChange={setUserName}
          placeholder="aarav"
          autoComplete="username"
        />

        <div>
          <Field
            label="Email"
            type="email"
            value={email}
            onChange={setEmail}
            placeholder="you@amigo.com or rollno@iiitu.ac.in"
            autoComplete="email"
          />
          {!email.trim() ? (
            <p className="mt-1.5 text-xs text-black/50">
              Approved domains: @amigo.com and @iiitu.ac.in
            </p>
          ) : (() => {
            const check = validateApprovedEmailFormat(email);
            return (
              <p
                className={`mt-1.5 text-xs ${
                  check.valid ? "text-emerald-700" : "text-[#b52848]"
                }`}
              >
                {check.valid
                  ? `Approved domain (@${check.domain})`
                  : check.error}
              </p>
            );
          })()}
        </div>

        <Field
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          placeholder="At least 8 characters"
          autoComplete="new-password"
        />

        {error && (
          <div className="rounded-2xl bg-[#b52848]/8 px-4 py-3 text-sm text-[#b52848]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-between rounded-full bg-[#ff6545] px-6 py-4 font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              Creating account
              <Loader2
                className="animate-spin"
                size={18}
              />
            </>
          ) : (
            <>
              Continue
              <ArrowRight size={18} />
            </>
          )}
        </button>

        <p className="text-center text-sm text-black/50">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-black hover:text-[#b52848]"
          >
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}