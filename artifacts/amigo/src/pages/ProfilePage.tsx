import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Camera,
  Check,
  Loader2,
  LocateFixed,
  MapPin,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useLocation } from "wouter";

import { profileApi } from "../api/profileApi";
import { useAuth } from "../auth/AuthProvider";
import { uploadImageToCloudinary } from "../lib/cloudinary";
import type { ProfileResponse } from "../types/profile";
import "../styles/profile.css";

type LocationStatus = "idle" | "gps" | "network" | "ready" | "failed";

type ReverseGeocodeResponse = {
  address?: {
    city?: string;
    town?: string;
    municipality?: string;
    village?: string;
    county?: string;
    state?: string;
    region?: string;
  };
};

type NetworkLocationResponse = {
  city?: string;
  region?: string;
};

function formatCity(city: string | undefined, region: string | undefined) {
  const normalizedCity = city?.trim();
  const normalizedRegion = region?.trim();

  if (!normalizedCity) {
    throw new Error("A city could not be determined.");
  }

  if (
    normalizedRegion &&
    normalizedRegion.toLowerCase() !== normalizedCity.toLowerCase()
  ) {
    return `${normalizedCity}, ${normalizedRegion}`;
  }

  return normalizedCity;
}

function getGpsCity(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location services are unavailable."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const query = new URLSearchParams({
            format: "jsonv2",
            lat: String(coords.latitude),
            lon: String(coords.longitude),
            zoom: "10",
            addressdetails: "1",
          });
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?${query}`,
            { headers: { Accept: "application/json" } },
          );

          if (!response.ok) {
            throw new Error("Reverse geocoding failed.");
          }

          const data =
            (await response.json()) as ReverseGeocodeResponse;
          const address = data.address;
          const city =
            address?.city ??
            address?.town ??
            address?.municipality ??
            address?.village ??
            address?.county;
          const region = address?.state ?? address?.region;

          resolve(formatCity(city, region));
        } catch (error) {
          reject(error);
        }
      },
      reject,
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 600000,
      },
    );
  });
}

async function getNetworkCity(): Promise<string> {
  const response = await fetch("https://ipapi.co/json/", {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error("Network location lookup failed.");
  }

  const data = (await response.json()) as NetworkLocationResponse;
  return formatCity(data.city, data.region);
}

function formatDateForInput(value: string | null | undefined): string {
  if (!value) {
    return "";
  }

  const isoDate = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  if (isoDate) {
    return isoDate[1];
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return value;
  }

  return [
    parsedDate.getFullYear(),
    String(parsedDate.getMonth() + 1).padStart(2, "0"),
    String(parsedDate.getDate()).padStart(2, "0"),
  ].join("-");
}

function parseDateFromInput(value: string): string | null {
  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return "";
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmedValue);
  const displayMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmedValue);
  if (!isoMatch && !displayMatch) {
    return null;
  }

  const year = isoMatch?.[1] ?? displayMatch?.[3];
  const month = isoMatch?.[2] ?? displayMatch?.[2];
  const day = isoMatch?.[3] ?? displayMatch?.[1];
  if (!year || !month || !day) {
    return null;
  }

  const parsedDate = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day)),
  );

  if (
    parsedDate.getUTCFullYear() !== Number(year) ||
    parsedDate.getUTCMonth() !== Number(month) - 1 ||
    parsedDate.getUTCDate() !== Number(day)
  ) {
    return null;
  }

  return `${year}-${month}-${day}`;
}

function getLatestEligibleBirthDate(): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 18);

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function isAtLeast18(dateOfBirth: string): boolean {
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  const today = new Date();
  let age = today.getFullYear() - year;

  if (
    today.getMonth() + 1 < month ||
    (today.getMonth() + 1 === month && today.getDate() < day)
  ) {
    age -= 1;
  }

  return age >= 18;
}

export default function ProfilePage() {
  const [, navigate] = useLocation();
  const { updateUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState("");
  const [avatarError, setAvatarError] = useState("");
  const [bio, setBio] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [city, setCity] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [locationStatus, setLocationStatus] =
    useState<LocationStatus>("idle");
  const [editingLocation, setEditingLocation] = useState(false);

  const detectLocation = useCallback(async () => {
    setLocationStatus("gps");

    try {
      const detectedCity = await getGpsCity();
      setCity(detectedCity);
      setLocationStatus("ready");
      return;
    } catch {
      setLocationStatus("network");
    }

    try {
      const detectedCity = await getNetworkCity();
      setCity(detectedCity);
      setLocationStatus("ready");
    } catch {
      setLocationStatus("failed");
      setEditingLocation(true);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await profileApi.getProfile();
      setProfile(data);
      const resolvedImage = data.profileImageUrl ?? null;
      setProfileImageUrl(resolvedImage);
      if (resolvedImage) {
        updateUser({ profileImageUrl: resolvedImage });
      }
      setBio(data.bio ?? "");
      setDateOfBirth(formatDateForInput(data.dateOfBirth));
      setGender(data.gender ?? "");
      setCity(data.city ?? "");
      setLocationStatus(data.city?.trim() ? "ready" : "idle");
    } catch {
      setError("We couldn't load your profile. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [updateUser]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (profile && !profile.city?.trim()) {
      void detectLocation();
    }
  }, [detectLocation, profile]);

  const handleAvatarSelect = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setAvatarError("");
    setAvatarNotice("");
    setUploadingAvatar(true);

    try {
      const { secureUrl } = await uploadImageToCloudinary(file);
      await profileApi.updateProfile({ profileImageUrl: secureUrl });
      setAvatarBroken(false);
      setProfileImageUrl(secureUrl);
      setProfile((current) =>
        current ? { ...current, profileImageUrl: secureUrl } : current,
      );
      updateUser({ profileImageUrl: secureUrl });
      setAvatarNotice("Profile photo updated");
    } catch (err) {
      setAvatarError(
        err instanceof Error
          ? err.message
          : "We couldn't upload your photo right now. Please try again.",
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError("");
    setAvatarNotice("");
    setUploadingAvatar(true);

    try {
      await profileApi.updateProfile({ profileImageUrl: null });
      setProfileImageUrl(null);
      setProfile((current) =>
        current ? { ...current, profileImageUrl: null } : current,
      );
      updateUser({ profileImageUrl: null });
    } catch (err) {
      setAvatarError(
        err instanceof Error
          ? err.message
          : "Could not remove profile picture.",
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleContinue = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setError("");

    if (bio.trim().length < 20) {
      setError("Your bio must be at least 20 characters.");
      return;
    }

    if (!dateOfBirth.trim()) {
      setError("Enter your date of birth.");
      return;
    }

    const parsedDate = parseDateFromInput(dateOfBirth);
    if (!parsedDate) {
      setError("Enter a valid date of birth.");
      return;
    }

    if (!isAtLeast18(parsedDate)) {
      setError("You must be at least 18 years old to continue.");
      return;
    }

    setSaving(true);
    try {
      await profileApi.updateProfile({
        bio: bio.trim(),
        dateOfBirth: parsedDate,
        gender,
        city: city.trim(),
        ...(profileImageUrl ? { profileImageUrl } : {}),
      });

      navigate("/interests");
    } catch {
      setError("We couldn't save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="profile-loading">
        <Loader2 className="loading-spinner" size={26} />
        <p>Setting up your Amigo profile...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <main className="profile-page profile-page-state">
        <div className="profile-error" role="alert">
          <h2>Something went wrong.</h2>
          <p>{error}</p>
          <button
            type="button"
            className="continue-button"
            onClick={() => void loadProfile()}
          >
            Try again
            <ArrowRight size={18} />
          </button>
        </div>
      </main>
    );
  }

  const avatarInitial =
    profile.firstName?.trim().charAt(0).toUpperCase() ||
    profile.userName?.trim().charAt(0).toUpperCase() ||
    "A";
  const fullName =
    `${profile.firstName ?? ""} ${profile.lastName ?? ""}`.trim() ||
    profile.userName;
  const isDetecting =
    locationStatus === "gps" || locationStatus === "network";

  return (
    <main className="profile-page">
      <div className="profile-orb orb-one" />
      <div className="profile-orb orb-two" />

      <nav className="profile-progress-bar" aria-label="Onboarding progress">
        <div className="profile-progress">
          <div
            className="progress-step active"
            aria-current="step"
          >
            <span>1</span>
            <label>Profile</label>
          </div>
          <div className="progress-line" />
          <div className="progress-step">
            <span>2</span>
            <label>Interests</label>
          </div>
          <div className="progress-line" />
          <div className="progress-step">
            <span>3</span>
            <label>Taste</label>
          </div>
        </div>
      </nav>

      <motion.section
        className="profile-intro"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <div className="profile-avatar-wrapper">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            aria-label="Upload profile picture"
            onChange={(event) => void handleAvatarSelect(event)}
          />
          <div className="profile-avatar-frame">
            {profileImageUrl && !avatarBroken ? (
              <img
                src={profileImageUrl}
                alt={fullName}
                className="profile-avatar"
                onError={() => setAvatarBroken(true)}
              />
            ) : (
              <div className="profile-avatar avatar-placeholder">
                {avatarInitial}
              </div>
            )}
            {uploadingAvatar && (
              <div
                className="profile-avatar-loading-overlay"
                role="status"
                aria-label="Uploading profile photo"
              >
                <Loader2 size={24} className="loading-spinner" />
              </div>
            )}
            <button
              type="button"
              className="profile-avatar-trigger"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              aria-label="Choose profile picture"
              title="Upload profile picture"
            >
              {uploadingAvatar ? (
                <Loader2 size={16} className="loading-spinner" />
              ) : (
                <Camera size={16} />
              )}
            </button>
          </div>
          <div className="profile-avatar-actions">
            <button
              type="button"
              className="profile-avatar-action"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
            >
              {uploadingAvatar
                ? "Uploading..."
                : profileImageUrl
                  ? "Change photo"
                  : "Add photo"}
            </button>
            {profileImageUrl && !uploadingAvatar && (
              <button
                type="button"
                className="profile-avatar-action danger"
                onClick={() => void handleRemoveAvatar()}
                aria-label="Remove profile picture"
              >
                <Trash2 size={12} />
                Remove
              </button>
            )}
          </div>
          {avatarNotice && (
            <p className="profile-avatar-hint" role="status">
              {avatarNotice}
            </p>
          )}
          {avatarError && (
            <p className="profile-avatar-error" role="alert">
              {avatarError}
            </p>
          )}
        </div>

        <div className="profile-intro-copy">
          <span className="profile-eyebrow">
            LET&apos;S BUILD YOUR PROFILE
          </span>
          <h1>{fullName}</h1>
          <p className="profile-username">@{profile.userName}</p>
          <div className="profile-location-summary">
            <MapPin size={16} aria-hidden="true" />
            <span>{city || "Your city helps us find your people."}</span>
          </div>
          {(profile.emailVerified || profile.faceVerified) && (
            <span className="account-verified">
              <ShieldCheck size={14} />
              Account verified
            </span>
          )}
        </div>
      </motion.section>

      <motion.form
        className="profile-card"
        onSubmit={(event) => void handleContinue(event)}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08, duration: 0.4 }}
      >
        <div className="profile-card-heading">
          <div>
            <span className="section-eyebrow">YOUR DETAILS</span>
            <h2>Profile information</h2>
            <p>
              Add a little more about yourself to help Amigo make better
              recommendations.
            </p>
          </div>
        </div>

        <label className="profile-field">
          <span>Bio</span>
          <textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="Tell people what kind of person they might meet."
            minLength={20}
            maxLength={240}
            required
            rows={4}
          />
        </label>

        <div className="profile-fields-row">
          <label className="profile-field">
            <span>Date of birth</span>
            <input
              type="date"
              autoComplete="bday"
              value={dateOfBirth}
              onChange={(event) => setDateOfBirth(event.target.value)}
              max={getLatestEligibleBirthDate()}
              required
            />
          </label>

          <label className="profile-field">
            <span>Gender</span>
            <select
              value={gender}
              onChange={(event) => setGender(event.target.value)}
            >
              <option value="">Prefer not to say</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="NON_BINARY">Non-binary</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
        </div>

        <div className="profile-field">
          <span>Location</span>
          <div className="location-controls">
            {isDetecting ? (
              <div className="location-field location-field-status" role="status">
                <Loader2 size={18} className="loading-spinner" />
                <span>
                  {locationStatus === "gps"
                    ? "Detecting your location..."
                    : "Detecting your city..."}
                </span>
              </div>
            ) : editingLocation || locationStatus === "failed" ? (
              <div className="location-fallback">
                {locationStatus === "failed" && (
                  <p>Couldn&apos;t detect your location</p>
                )}
                <label className="location-field">
                  <MapPin size={18} aria-hidden="true" />
                  <input
                    type="text"
                    autoComplete="address-level2"
                    value={city}
                    onChange={(event) => {
                      setCity(event.target.value);
                      setLocationStatus("ready");
                    }}
                    placeholder="Enter your city"
                  />
                </label>
              </div>
            ) : (
              <div className="location-field">
                <MapPin size={18} aria-hidden="true" />
                <span>{city || "Waiting to detect your city..."}</span>
                {city && <Check size={16} className="location-check" />}
              </div>
            )}

            <div className="location-actions">
              <button
                type="button"
                className="location-action"
                onClick={() => setEditingLocation((editing) => !editing)}
                disabled={isDetecting}
              >
                {editingLocation ? "Done" : "Change manually"}
              </button>
              <button
                type="button"
                className="location-action"
                onClick={() => {
                  setEditingLocation(false);
                  void detectLocation();
                }}
                disabled={isDetecting}
              >
                <LocateFixed size={15} />
                {isDetecting ? "Detecting..." : "Detect again"}
              </button>
            </div>
          </div>
        </div>

        {error && (
          <p className="profile-form-error" role="alert">
            {error}
          </p>
        )}

        <div className="profile-card-footer">
          <p className="profile-note">
            You can update these details later from your profile.
          </p>
          <button
            type="submit"
            className="continue-button"
            disabled={saving}
          >
            {saving ? "Saving..." : "Continue to interests"}
            {!saving && <ArrowRight size={18} />}
          </button>
        </div>
      </motion.form>
    </main>
  );
}
