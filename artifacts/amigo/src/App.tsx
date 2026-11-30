import { type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Redirect, Route, Switch, useLocation } from "wouter";
import { Toaster } from "sonner";
import { TooltipProvider } from "./components/ui/tooltip";

import { ErrorBoundary } from "./components/error-boundary";
import { AuthProvider, useAuth } from "./auth/AuthProvider";

import { LandingPage } from "./pages/LandingPage";
import { AuthModal } from "./components/AuthModel";
import { Avatar } from "./components/amigo-ui";
import { NotificationBell } from "./components/NotificationBell";
import AdminEventsPage from "./pages/AdminEventsPage";
import ExplorePage from "./pages/ExplorePage";
import MyAmigosPage from "./pages/MyAmigosPage";
import NotificationsPage from "./pages/NotificationsPage";
import PublicProfilePage from "./pages/PublicProfilePage";
import PlanTripPage from "./pages/PlanTripPage";
import TripPage from "./pages/TripPage";
import MyTripsPage from "./pages/MyTripsPage";

import {
  DiscoverPage,
  EventPage,
  BuddiesPage,
  RecommendedBuddiesPage,
  ProfilePage as MyProfilePage,
  ClansPage,
  ClanPage,
  PlansPage,
  MessagesPage,
  SearchPage,
  SettingsPage,
  LoginEntry,
  SignupEntry,
  NotFoundPage,
} from "./pages/pages";

import ProfileOnboardingPage from "./pages/ProfilePage";
import InterestsPage  from "./pages/InterestsPage";
import TasteProfilePage from "./pages/TasteProfilePage";

import {
  ArrowLeft,
  Compass,
  Luggage,
  Ticket,
  UserRound,
  Users,
} from "lucide-react";

function AuthModalRoute({ mode }: { mode: "login" | "signup" }) {
  return (
    <>
      <LandingPage />
      <AuthModal mode={mode} />
    </>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function AppShell({ children }: { children: ReactNode }) {
  const [location, navigate] = useLocation();
  const { user, isAuthenticated } = useAuth();

  const isLandingPage = location === "/";
  const isAuthPage =
    location === "/login" ||
    location === "/signup";

  const isPublicPage =
    location === "/" ||
    location === "/explore" ||
    location === "/discover" ||
    location === "/events" ||
    location.startsWith("/events/") ||
    location === "/clans" ||
    location.startsWith("/clans/") ||
    location.startsWith("/profile/");

  const showHeader = !isAuthPage;

  const isOnboardingPage =
    location === "/profile/setup" ||
    location === "/interests" ||
    location.startsWith("/taste-profile");

  const showListEventAction =
    showHeader &&
    !isOnboardingPage &&
    user?.role !== "ADMIN" &&
    location !== "/events" &&
    location !== "/discover";
  const isMobileNavVisible = showHeader;
  const isEventsPage = location === "/events" || location.startsWith("/events/") || location.startsWith("/discover");
  const isExplorePage = location === "/explore";
  const isCommunitiesPage = location === "/clans" || location.startsWith("/clans/");
  const isMyAmigosPage = location === "/my-amigos" || location.startsWith("/my-amigos");
  const isTripsPage = location === "/trips" || location.startsWith("/trips/");
  const showTripsNav = isAuthenticated && user?.role !== "ADMIN";

  const navigateToProfile = () => {
    navigate(
      isAuthenticated
        ? "/profile"
        : `/login?redirect=${encodeURIComponent("/profile")}`,
    );
  };

  return (
    <div className={`min-h-screen${isLandingPage ? " landing-route" : ""}`}>
      {showHeader && (
        <header
          className={`amigo-app-header fixed inset-x-0 top-0 z-40 ${
            location === "/profile/setup" ? "profile-app-header" : ""
          }`}
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 md:px-6">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="wordmark"
              aria-label="Go to Amigo home"
            >
              <span className="brand-dot" />
              amigo
            </button>

            <nav className="desktop-nav" aria-label="Main navigation">
              <button
                type="button"
                className={isExplorePage ? "active" : ""}
                aria-current={isExplorePage ? "page" : undefined}
                onClick={() => navigate("/explore")}
              >
                Explore
              </button>
              <button
                type="button"
                className={isEventsPage ? "active" : ""}
                aria-current={isEventsPage ? "page" : undefined}
                onClick={() => navigate("/events")}
              >
                Events
              </button>
              <button
                type="button"
                className={isCommunitiesPage ? "active" : ""}
                aria-current={isCommunitiesPage ? "page" : undefined}
                onClick={() => navigate("/clans")}
              >
                Communities
              </button>
              {user?.role !== "ADMIN" && (
                <button
                  type="button"
                  className={isMyAmigosPage ? "active" : ""}
                  aria-current={isMyAmigosPage ? "page" : undefined}
                  onClick={() => navigate("/my-amigos")}
                >
                  My Amigos
                </button>
              )}
              {showTripsNav && (
                <button
                  type="button"
                  className={isTripsPage ? "active" : ""}
                  aria-current={isTripsPage ? "page" : undefined}
                  onClick={() => navigate("/trips")}
                >
                  Trips
                </button>
              )}
            </nav>

            <div className="app-header-actions flex items-center gap-2">
              {showListEventAction && !isLandingPage && (
                <button
                  type="button"
                  onClick={() => navigate("/events")}
                  className="button button-light"
                >
                  List an Event
                </button>
              )}

              {isAuthenticated && user ? (
                <>
                  <NotificationBell />
                  {user.role === "ADMIN" && location !== "/admin/events" && (
                    <button
                      type="button"
                      onClick={() => navigate("/admin/events")}
                      className="button button-light"
                    >
                      Admin portal
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate("/profile")}
                    className="button button-light inline-flex items-center gap-2"
                    style={{ paddingLeft: 6 }}
                  >
                    <Avatar
                      person={{
                        id: user.id,
                        name: `${user.firstName} ${user.lastName}`.trim() || user.userName,
                        firstName: user.firstName,
                        lastName: user.lastName,
                        userName: user.userName,
                        profileImageUrl: user.profileImageUrl,
                      }}
                      size="sm"
                    />
                    {`${user.firstName} ${user.lastName}`.trim() || user.userName}
                  </button>
                </>
              ) : (
                isPublicPage && (
                  <>
                    <button
                      type="button"
                      onClick={() => navigate("/login")}
                      className="button button-light"
                    >
                      Log in
                    </button>
                    {isLandingPage && (
                      <button
                        type="button"
                        onClick={() => navigate("/signup")}
                        className="button button-dark"
                      >
                        Get started
                      </button>
                    )}
                  </>
                )
              )}
            </div>
          </div>
        </header>
      )}

      {isMobileNavVisible && (
        <nav className="mobile-nav" aria-label="Mobile navigation">
          <button
            type="button"
            className={isExplorePage ? "active" : ""}
            aria-current={isExplorePage ? "page" : undefined}
            onClick={() => navigate("/explore")}
          >
            <Compass size={21} />
            <small>Explore</small>
          </button>
          <button
            type="button"
            className={isEventsPage ? "active" : ""}
            aria-current={isEventsPage ? "page" : undefined}
            onClick={() => navigate("/events")}
          >
            <Ticket size={21} />
            <small>Events</small>
          </button>
          <button
            type="button"
            className={isCommunitiesPage ? "active" : ""}
            aria-current={isCommunitiesPage ? "page" : undefined}
            onClick={() => navigate("/clans")}
          >
            <Users size={21} />
            <small>Communities</small>
          </button>
          {user?.role !== "ADMIN" && (
            <button
              type="button"
              className={isMyAmigosPage ? "active" : ""}
              aria-current={isMyAmigosPage ? "page" : undefined}
              onClick={() => navigate("/my-amigos")}
            >
              <Users size={21} />
              <small>My Amigos</small>
            </button>
          )}
          {showTripsNav && (
            <button
              type="button"
              className={isTripsPage ? "active" : ""}
              aria-current={isTripsPage ? "page" : undefined}
              onClick={() => navigate("/trips")}
            >
              <Luggage size={21} />
              <small>Trips</small>
            </button>
          )}
          <button
            type="button"
            className={location === "/profile" ? "active" : ""}
            aria-current={location === "/profile" ? "page" : undefined}
            onClick={navigateToProfile}
          >
            <UserRound size={21} />
            <small>Profile</small>
          </button>
        </nav>
      )}

      {children}

      {isAuthPage && (
        <button
          type="button"
          onClick={() => navigate("/")}
          className="fixed left-4 top-4 z-50 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm"
          aria-label="Back to Amigo"
        >
          <ArrowLeft size={16} />
          Back
        </button>
      )}
    </div>
  );
}

function RouteShell({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <ErrorBoundary>{children}</ErrorBoundary>
    </AppShell>
  );
}

function ProtectedRoute({
  children,
}: {
  children: ReactNode;
}) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-sm text-muted-foreground">
          Loading...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Redirect
        to={`/login?redirect=${encodeURIComponent(
          `${window.location.pathname}${window.location.search}${window.location.hash}`,
        )}`}
      />
    );
  }

  return <>{children}</>;
}

function AuthRedirect({
  children,
}: {
  children: ReactNode;
}) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return null;
  }

  if (isAuthenticated) {
    if (
      window.location.pathname === "/signup" &&
      window.sessionStorage.getItem("amigo:post-signup-redirect")
    ) {
      return <Redirect to="/profile/setup" />;
    }

    const params = new URLSearchParams(window.location.search);
    const requestedRedirect = params.get("redirect");
    const redirect =
      requestedRedirect?.startsWith("/") && !requestedRedirect.startsWith("//")
        ? requestedRedirect
        : "/";
    return <Redirect to={redirect} />;
  }

  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Switch>
      {/* Public */}

      <Route path="/">
        <RouteShell>
          <LandingPage />
        </RouteShell>
      </Route>

      <Route path="/discover">
        <RouteShell>
          <DiscoverPage />
        </RouteShell>
      </Route>

      <Route path="/events">
        <RouteShell>
          <DiscoverPage />
        </RouteShell>
      </Route>

      <Route path="/events/:eventId/plan">
        <RouteShell>
          <ProtectedRoute>
            <PlanTripPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/events/:eventId">
        <RouteShell>
          <EventPage />
        </RouteShell>
      </Route>

      <Route path="/clans">
        <RouteShell>
          <ClansPage />
        </RouteShell>
      </Route>

      <Route path="/clans/:clanId">
        <RouteShell>
          <ClanPage />
        </RouteShell>
      </Route>

      {/* Public profile */}

      <Route path="/profile/setup">
        <RouteShell>
          <ProtectedRoute>
            <ProfileOnboardingPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/profile">
        <RouteShell>
          <ProtectedRoute>
            <MyProfilePage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/my-profile">
        <Redirect to="/profile" />
      </Route>

      <Route path="/profile/:username">
        <RouteShell>
          <PublicProfilePage />
        </RouteShell>
      </Route>

      <Route path="/users/:username">
        <RouteShell>
          <PublicProfilePage />
        </RouteShell>
      </Route>

      {/* Authentication */}

      <Route path="/login">
        <RouteShell>
          <AuthRedirect>
            <AuthModalRoute mode="login" />
          </AuthRedirect>
        </RouteShell>
      </Route>

      <Route path="/signup">
        <RouteShell>
          <AuthRedirect>
            <AuthModalRoute mode="signup" />
          </AuthRedirect>
        </RouteShell>
      </Route>

      {/* Public Explore */}

      <Route path="/explore">
        <RouteShell>
          <ExplorePage />
        </RouteShell>
      </Route>

      <Route path="/home">
        <Redirect to="/explore" />
      </Route>

      <Route path="/admin/events">
        <RouteShell>
          <ProtectedRoute>
            <AdminEventsPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/my-amigos">
        <RouteShell>
          <ProtectedRoute>
            <MyAmigosPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/buddies">
        <RouteShell>
          <ProtectedRoute>
            <BuddiesPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/buddies/discover">
        <RouteShell>
          <ProtectedRoute>
            <RecommendedBuddiesPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/plans">
        <RouteShell>
          <ProtectedRoute>
            <PlansPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/trips">
        <RouteShell>
          <ProtectedRoute>
            <MyTripsPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/trips/:tripId">
        <RouteShell>
          <ProtectedRoute>
            <TripPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/messages">
        <RouteShell>
          <ProtectedRoute>
            <MessagesPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/notifications">
        <RouteShell>
          <ProtectedRoute>
            <NotificationsPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/search">
        <RouteShell>
          <ProtectedRoute>
            <SearchPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      <Route path="/settings">
        <RouteShell>
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      {/* Current user's profile */}

      {/* Interests */}

      <Route path="/interests">
        <RouteShell>
          <ProtectedRoute>
            <InterestsPage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      {/* Taste profile */}

      <Route path="/taste-profile">
        <RouteShell>
          <ProtectedRoute>
            <TasteProfilePage />
          </ProtectedRoute>
        </RouteShell>
      </Route>

      {/* Fallback */}

      <Route>
        <RouteShell>
          <NotFoundPage />
        </RouteShell>
      </Route>
    </Switch>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AppRoutes />

          <Toaster
            position="top-right"
            richColors
            closeButton
          />
        </TooltipProvider>
      </QueryClientProvider>
    </AuthProvider>
  );
}