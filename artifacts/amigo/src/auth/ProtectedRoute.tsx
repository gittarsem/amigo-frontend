import { useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useAuth } from "./AuthProvider";

export function ProtectedRoute({
  children,
}: {
  children: ReactNode;
}) {
  const [, navigate] = useLocation();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate("/login");
    }
  }, [isAuthenticated, isLoading, navigate]);

  if (isLoading) {
    return (
      <main className="min-h-screen grid place-items-center bg-[#f7f4ee]">
        <div className="text-sm tracking-[0.18em] uppercase text-black/45">
          Loading Amigo
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return <>{children}</>;
}