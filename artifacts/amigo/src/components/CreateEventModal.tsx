import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Loader2, MapPin, MapPinned, Search } from "lucide-react";
import { ApiError, customFetch } from "@workspace/api-client-react";
import {
  eventApi,
  type EventRequestDTO,
  type InterestCategory,
} from "../api/eventApi";
import { useAuth } from "../auth/AuthProvider";
import { FaceVerificationPanel } from "./FaceVerificationPanel";
import { LoadingRows } from "./amigo-ui";

export const EVENT_CATEGORY_OPTIONS: Array<{
  value: InterestCategory;
  label: string;
}> = [
  { value: "MOVIES", label: "Movies" },
  { value: "MUSIC", label: "Music" },
  { value: "THEATRE", label: "Theatre" },
  { value: "COMEDY", label: "Comedy" },
  { value: "ARTS_AND_CRAFTS", label: "Arts & crafts" },
  { value: "TECHNOLOGY", label: "Technology" },
  { value: "PHOTOGRAPHY", label: "Photography" },
  { value: "FOOD", label: "Food" },
  { value: "SPORTS", label: "Sports" },
];

export function toInterestCategory(value: string): InterestCategory {
  const normalized = value.trim().toUpperCase();
  const category = EVENT_CATEGORY_OPTIONS.find(
    (option) => option.value === normalized,
  );
  if (category) {
    return category.value;
  }

  const legacyCategories: Record<string, InterestCategory> = {
    ARTS: "ARTS_AND_CRAFTS",
    NIGHTLIFE: "MUSIC",
    OUTDOORS: "SPORTS",
    TECH: "TECHNOLOGY",
    COMMUNITY: "THEATRE",
    OTHER: "MUSIC",
  };
  return legacyCategories[normalized] ?? "MUSIC";
}

export const createEventDefaults: EventRequestDTO = {
  title: "",
  description: "",
  category: "MUSIC",
  tags: [],
  venueName: "",
  address: "",
  latitude: 0,
  longitude: 0,
  startTime: "",
  endTime: "",
  budget: null,
  organizerName: "",
  officialUrl: "",
  ticketUrl: "",
  posterUrl: "",
  supportingInformation: "",
  capacity: null,
};

export type LocationSearchResult = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  name?: string;
};

function isLocationSearchResult(value: unknown): value is LocationSearchResult {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const result = value as Record<string, unknown>;
  return (
    typeof result.place_id === "number" &&
    typeof result.display_name === "string" &&
    typeof result.lat === "string" &&
    typeof result.lon === "string"
  );
}

export function isUsableEventLocation(latitude: number, longitude: number) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180 &&
    (latitude !== 0 || longitude !== 0)
  );
}

async function searchNominatimLocations(
  query: string,
): Promise<LocationSearchResult[]> {
  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    addressdetails: "1",
    limit: "5",
  });
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    { headers: { Accept: "application/json" } },
  );
  if (!response.ok) {
    throw new Error(
      "Location search is temporarily unavailable. Please try again.",
    );
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isLocationSearchResult)) {
    throw new Error(
      "The location service returned an unexpected response. Please try again.",
    );
  }

  return data;
}

function toDatetimeLocalValue(value?: string | null): string {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) && !/[zZ]|[+-]\d{2}:\d{2}$/.test(value)) {
    return value.slice(0, 16);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value.slice(0, 16);
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type BuddyQuestionOption = {
  id: string;
  text: string;
};

export type BuddyQuestion = {
  id: string;
  dimension?: string;
  question: string;
  required?: boolean;
  options: BuddyQuestionOption[];
};

export async function loadQuestionnaireQuestions(
  endpoint: string,
): Promise<BuddyQuestion[]> {
  const response = await customFetch<unknown>(endpoint, { method: "GET" });
  const rawQuestions = Array.isArray(response)
    ? response
    : isRecordValue(response) && Array.isArray(response.questions)
      ? response.questions
      : null;

  if (!rawQuestions?.length) {
    throw new Error("The event questionnaire did not contain any questions.");
  }

  return rawQuestions.map((rawQuestion) => {
    if (
      !isRecordValue(rawQuestion) ||
      typeof rawQuestion.id !== "string" ||
      typeof rawQuestion.question !== "string" ||
      !Array.isArray(rawQuestion.options)
    ) {
      throw new Error("The event questionnaire response was invalid.");
    }

    const options = rawQuestion.options.map((rawOption) => {
      if (
        !isRecordValue(rawOption) ||
        typeof rawOption.id !== "string" ||
        typeof rawOption.text !== "string"
      ) {
        throw new Error("The event questionnaire options were invalid.");
      }

      return { id: rawOption.id, text: rawOption.text };
    });

    if (!options.length) {
      throw new Error("A question did not include any answer options.");
    }

    return {
      id: rawQuestion.id,
      question: rawQuestion.question,
      dimension:
        typeof rawQuestion.dimension === "string"
          ? rawQuestion.dimension
          : undefined,
      required:
        typeof rawQuestion.required === "boolean"
          ? rawQuestion.required
          : true,
      options,
    };
  });
}

export type CreateEventModalProps = {
  open: boolean;
  onClose: () => void;
  mode?: "create" | "edit";
  variant?: "user" | "admin";
  initialValues?: Partial<EventRequestDTO>;
  eventId?: string | number;
  onSuccess?: () => void;
};

export function CreateEventModal({
  open,
  onClose,
  mode = "create",
  variant = "user",
  initialValues,
  eventId,
  onSuccess,
}: CreateEventModalProps) {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [verifiedNow, setVerifiedNow] = useState(false);
  const isAdminVariant = variant === "admin";

  const [form, setForm] = useState<EventRequestDTO>(createEventDefaults);
  const [importUrl, setImportUrl] = useState("");
  const [tagDraft, setTagDraft] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [locationResults, setLocationResults] = useState<LocationSearchResult[]>(
    [],
  );
  const [locationSearching, setLocationSearching] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [firstTimeQuestions, setFirstTimeQuestions] = useState<BuddyQuestion[]>(
    [],
  );
  const [firstTimeAnswers, setFirstTimeAnswers] = useState<
    Record<string, string>
  >({});
  const [firstTimeQuestionIndex, setFirstTimeQuestionIndex] = useState(0);
  const [questionnaireStage, setQuestionnaireStage] = useState<
    "checking" | "form" | "answering" | "error"
  >("form");
  const [questionnaireError, setQuestionnaireError] = useState("");
  const [firstTimeRequired, setFirstTimeRequired] = useState(false);
  const [questionnaireCheckAttempt, setQuestionnaireCheckAttempt] = useState(0);
  const [status, setStatus] = useState<{
    tone: "info" | "success" | "error";
    message: string;
  } | null>(null);

  // Track fields edited manually so URL extraction never overwrites them unexpectedly.
  const dirtyFieldsRef = useRef<Set<keyof EventRequestDTO>>(new Set());

  useEffect(() => {
    if (open) {
      const defaults: EventRequestDTO = {
        ...createEventDefaults,
        organizerName: isAdminVariant ? "My Amigo" : "",
        ...(initialValues ?? {}),
      };
      setForm(defaults);
      setImportUrl(initialValues?.officialUrl ?? "");
      setTagDraft("");
      setLocationQuery(initialValues?.address ?? "");
      setLocationResults([]);
      setLocationError("");
      setLocationConfirmed(
        isUsableEventLocation(
          defaults.latitude ?? 0,
          defaults.longitude ?? 0,
        ),
      );
      setStatus(null);
      setIsImporting(false);
      setIsSubmitting(false);
      setFirstTimeQuestions([]);
      setFirstTimeAnswers({});
      setFirstTimeQuestionIndex(0);
      setQuestionnaireError("");
      setFirstTimeRequired(false);
      setQuestionnaireCheckAttempt(0);
      setQuestionnaireStage(
        !isAdminVariant && mode === "create" ? "checking" : "form",
      );
      dirtyFieldsRef.current.clear();
      return;
    }

    setImportUrl("");
    setStatus(null);
    setIsImporting(false);
    setIsSubmitting(false);
    setForm(createEventDefaults);
    setFirstTimeQuestions([]);
    setFirstTimeAnswers({});
    setFirstTimeQuestionIndex(0);
    setQuestionnaireError("");
    setFirstTimeRequired(false);
    setQuestionnaireCheckAttempt(0);
    setQuestionnaireStage("form");
    dirtyFieldsRef.current.clear();
  }, [open, initialValues, isAdminVariant, mode]);

  useEffect(() => {
    if (isAdminVariant || !open || mode !== "create" || isAuthLoading) {
      return;
    }

    if (!user) {
      setQuestionnaireStage("form");
      return;
    }

    let active = true;
    setQuestionnaireStage("checking");
    setQuestionnaireError("");

    const checkFirstTimeQuestionnaire = async () => {
      try {
        const statusResponse = await customFetch<{
          firstTimeQuestionnaireCompleted?: boolean;
        }>("/api/match/questionnaire/status", { method: "GET" });

        if (!active) {
          return;
        }

        if (statusResponse.firstTimeQuestionnaireCompleted === true) {
          setFirstTimeRequired(false);
          setQuestionnaireStage("form");
          return;
        }

        const questions = await loadQuestionnaireQuestions(
          "/api/match/questionnaire/first-time",
        );

        if (!active) {
          return;
        }

        if (questions.length !== 10) {
          throw new Error(
            "The first-time questionnaire must contain 10 questions.",
          );
        }

        setFirstTimeRequired(true);
        setFirstTimeQuestions(questions);
        setFirstTimeAnswers({});
        setFirstTimeQuestionIndex(0);
        setQuestionnaireStage("answering");
      } catch (error) {
        if (active) {
          setQuestionnaireError(
            error instanceof Error
              ? error.message
              : "We couldn't check your questionnaire status.",
          );
          setQuestionnaireStage("error");
        }
      }
    };

    void checkFirstTimeQuestionnaire();

    return () => {
      active = false;
    };
  }, [isAdminVariant, open, mode, user, isAuthLoading, questionnaireCheckAttempt]);

  const updateForm = <K extends keyof EventRequestDTO>(
    field: K,
    value: EventRequestDTO[K],
  ) => {
    dirtyFieldsRef.current.add(field);
    setForm((current) => ({ ...current, [field]: value }));
  };

  const normalizeDateTime = (value: string) => {
    if (!value) {
      return "";
    }

    if (value.length === 16) {
      return `${value}:00`;
    }

    return value;
  };

  const handleImport = async () => {
    const trimmed = importUrl.trim();
    if (!trimmed) {
      setStatus({
        tone: "error",
        message: "Paste the public webpage link for the event you want to add.",
      });
      return;
    }

    setIsImporting(true);
    setStatus({ tone: "info", message: "Fetching event details..." });

    try {
      const imported = await eventApi.importEventFromUrl(trimmed);
      const dirty = dirtyFieldsRef.current;

      const pickString = (
        field: keyof EventRequestDTO,
        importedVal: string | undefined | null,
        currentVal: string,
      ) => {
        if (!importedVal) return currentVal;
        if (dirty.has(field) && currentVal.trim()) return currentVal;
        return importedVal;
      };

      const nextStart = imported.startTime
        ? toDatetimeLocalValue(imported.startTime)
        : "";
      const nextEnd = imported.endTime
        ? toDatetimeLocalValue(imported.endTime)
        : "";

      let nextLatitude =
        !dirty.has("latitude") &&
        typeof imported.latitude === "number" &&
        isUsableEventLocation(imported.latitude, imported.longitude ?? 0)
          ? imported.latitude
          : form.latitude;
      let nextLongitude =
        !dirty.has("longitude") &&
        typeof imported.longitude === "number" &&
        isUsableEventLocation(imported.latitude ?? 0, imported.longitude)
          ? imported.longitude
          : form.longitude;
      let nextAddress = pickString("address", imported.address, form.address);
      const nextVenue = pickString(
        "venueName",
        imported.venueName,
        form.venueName,
      );

      let resolvedLocationConfirmed = isUsableEventLocation(
        nextLatitude,
        nextLongitude,
      );
      let geocodedResults: LocationSearchResult[] = [];

      // Prioritize coordinates from event page; if unavailable, geocode extracted address/venue
      if (!resolvedLocationConfirmed && !dirty.has("address")) {
        const geocodeQuery = [imported.venueName, imported.address]
          .filter(Boolean)
          .join(", ")
          .trim();
        if (geocodeQuery.length >= 2) {
          try {
            geocodedResults = await searchNominatimLocations(geocodeQuery);
            const firstValid = geocodedResults.find((res) =>
              isUsableEventLocation(Number(res.lat), Number(res.lon)),
            );
            if (firstValid) {
              nextLatitude = Number(firstValid.lat);
              nextLongitude = Number(firstValid.lon);
              if (!nextAddress.trim()) {
                nextAddress = firstValid.display_name;
              }
              resolvedLocationConfirmed = true;
            }
          } catch {
            // Geocoding fallback is best-effort; user can still search manually
          }
        }
      }

      const next: EventRequestDTO = {
        ...createEventDefaults,
        ...form,
        title: pickString("title", imported.title, form.title),
        description: pickString(
          "description",
          imported.description,
          form.description,
        ),
        category:
          !dirty.has("category") && imported.category
            ? toInterestCategory(imported.category)
            : form.category,
        tags:
          !dirty.has("tags") && imported.tags?.length
            ? imported.tags.slice(0, 15)
            : form.tags,
        startTime:
          !dirty.has("startTime") && nextStart ? `${nextStart}:00` : form.startTime,
        endTime:
          !dirty.has("endTime") && nextEnd ? `${nextEnd}:00` : form.endTime,
        venueName: nextVenue,
        address: nextAddress,
        latitude: nextLatitude,
        longitude: nextLongitude,
        officialUrl: pickString(
          "officialUrl",
          imported.officialUrl,
          form.officialUrl,
        ),
        ticketUrl: pickString("ticketUrl", imported.ticketUrl, form.ticketUrl),
        posterUrl: pickString("posterUrl", imported.posterUrl, form.posterUrl),
        organizerName: pickString(
          "organizerName",
          imported.organizerName,
          form.organizerName,
        ),
        budget:
          !dirty.has("budget") &&
          typeof imported.budget === "number" &&
          Number.isFinite(imported.budget)
            ? imported.budget
            : form.budget,
      };

      setForm(next);
      setLocationQuery(next.address || next.venueName || "");
      setLocationResults(geocodedResults.length > 1 ? geocodedResults : []);
      setLocationConfirmed(resolvedLocationConfirmed);
      setLocationError("");
      setStatus({
        tone: imported.warnings?.length ? "info" : "success",
        message: imported.warnings?.length
          ? `Event details fetched from the link. ${imported.warnings.join(" ")}`
          : isAdminVariant
            ? "Event details imported. Review and edit any fields before publishing."
            : "Event details imported. Please review everything before submitting.",
      });
    } catch (error) {
      const errorData = error instanceof ApiError ? error.data : undefined;
      const apiMessage =
        typeof errorData === "object" &&
        errorData !== null &&
        "error" in errorData &&
        typeof errorData.error === "string"
          ? errorData.error
          : error instanceof Error && error.message
            ? error.message
            : undefined;
      const message =
        apiMessage ??
        "We couldn't fetch details from that link. Check that it opens in your browser, or enter the event details manually.";
      setStatus({ tone: "error", message });
    } finally {
      setIsImporting(false);
    }
  };

  const addTag = () => {
    const nextTag = tagDraft.trim();
    if (!nextTag) {
      return;
    }
    dirtyFieldsRef.current.add("tags");
    setForm((current) => ({
      ...current,
      tags: current.tags.includes(nextTag)
        ? current.tags
        : [...current.tags, nextTag].slice(0, 15),
    }));
    setTagDraft("");
  };

  const searchLocations = async () => {
    const query = locationQuery.trim();
    if (query.length < 2) {
      setLocationError("Enter a city, venue, or address to search.");
      setLocationResults([]);
      return;
    }

    setLocationSearching(true);
    setLocationError("");
    setLocationResults([]);

    try {
      const results = await searchNominatimLocations(query);
      setLocationResults(results);
      if (!results.length) {
        setLocationError(
          "No matching places found. Try a nearby city or a more specific address.",
        );
      }
    } catch (error) {
      setLocationError(
        error instanceof Error
          ? error.message
          : "Unable to search for that location.",
      );
    } finally {
      setLocationSearching(false);
    }
  };

  const selectLocation = (result: LocationSearchResult) => {
    const latitude = Number(result.lat);
    const longitude = Number(result.lon);
    if (!isUsableEventLocation(latitude, longitude)) {
      setLocationError(
        "That result does not have valid map coordinates. Choose another place.",
      );
      return;
    }

    dirtyFieldsRef.current.add("address");
    dirtyFieldsRef.current.add("latitude");
    dirtyFieldsRef.current.add("longitude");

    setForm((current) => ({
      ...current,
      address: result.display_name,
      latitude,
      longitude,
      venueName: current.venueName || result.name || "",
    }));
    setLocationQuery(result.display_name);
    setLocationResults([]);
    setLocationError("");
    setLocationConfirmed(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isAdminVariant && user?.role !== "ADMIN") {
      setStatus({
        tone: "error",
        message: "Only administrators can publish official events.",
      });
      return;
    }

    if (!isAdminVariant && mode === "create" && questionnaireStage === "checking") {
      setStatus({
        tone: "info",
        message: "Checking your first-time recommendation questionnaire...",
      });
      return;
    }

    if (!isAdminVariant && mode === "create" && questionnaireStage === "error") {
      setStatus({
        tone: "error",
        message: "Resolve the questionnaire check before creating this event.",
      });
      return;
    }

    if (!form.title.trim()) {
      setStatus({ tone: "error", message: "Please enter an event title." });
      return;
    }

    if (!form.startTime) {
      setStatus({ tone: "error", message: "Please select a start date and time." });
      return;
    }

    if (
      !locationConfirmed ||
      !isUsableEventLocation(form.latitude, form.longitude)
    ) {
      setStatus({
        tone: "error",
        message: isAdminVariant
          ? "Search for and select the event city or venue on the map before publishing."
          : "Search for and select the event city or venue on the map before submitting.",
      });
      return;
    }

    setIsSubmitting(true);
    setStatus({
      tone: "info",
      message:
        mode === "edit"
          ? "Updating event..."
          : isAdminVariant
            ? "Publishing event..."
            : "Submitting event...",
    });

    try {
      const payload: EventRequestDTO = {
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
        venueName: form.venueName.trim(),
        address: form.address.trim(),
        organizerName:
          form.organizerName.trim() ||
          (isAdminVariant ? "My Amigo" : ""),
        officialUrl: form.officialUrl.trim(),
        ticketUrl: form.ticketUrl.trim(),
        posterUrl: form.posterUrl.trim(),
        supportingInformation: form.supportingInformation.trim(),
        startTime: normalizeDateTime(form.startTime),
        endTime: normalizeDateTime(form.endTime || form.startTime),
        ...(isAdminVariant && mode === "create"
          ? { sourceType: "ADMIN" as const, status: "APPROVED" as const }
          : {}),
      };

      if (mode === "edit" && eventId !== undefined) {
        await eventApi.updateEvent(eventId, payload);
        setStatus({
          tone: "success",
          message: isAdminVariant
            ? "Admin event updated successfully."
            : "Event updated successfully. Your changes are ready for review.",
        });
      } else {
        if (!isAdminVariant && firstTimeRequired && questionnaireStage !== "answering") {
          if (!firstTimeQuestions.length) {
            throw new Error(
              "The first-time questionnaire is not available. Please retry.",
            );
          }
          setQuestionnaireStage("answering");
          setStatus(null);
          return;
        }

        await eventApi.createEvent(payload);
        setStatus({
          tone: "success",
          message: isAdminVariant
            ? "Event published successfully."
            : "Event submitted successfully. Your event has been submitted for verification.",
        });
      }

      onSuccess?.();
      setTimeout(() => onClose(), 900);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "We couldn't submit this event.";
      setStatus({ tone: "error", message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentFirstTimeQuestion =
    firstTimeQuestions[firstTimeQuestionIndex];

  const chooseFirstTimeAnswer = (questionId: string, optionId: string) => {
    setFirstTimeAnswers((current) => ({ ...current, [questionId]: optionId }));
    setQuestionnaireError("");
  };

  const submitFirstTimeQuestionnaireStep = async () => {
    if (!currentFirstTimeQuestion) {
      return;
    }

    if (
      currentFirstTimeQuestion.required !== false &&
      !firstTimeAnswers[currentFirstTimeQuestion.id]
    ) {
      setQuestionnaireError("Please choose an answer before continuing.");
      return;
    }

    if (firstTimeQuestionIndex < firstTimeQuestions.length - 1) {
      setQuestionnaireError("");
      setFirstTimeQuestionIndex((index) => index + 1);
      return;
    }

    const unanswered = firstTimeQuestions.filter(
      (question) =>
        question.required !== false && !firstTimeAnswers[question.id],
    );
    if (unanswered.length) {
      setFirstTimeQuestionIndex(
        firstTimeQuestions.findIndex(
          (question) =>
            question.required !== false && !firstTimeAnswers[question.id],
        ),
      );
      setQuestionnaireError(
        "Please answer all required questions to continue.",
      );
      return;
    }

    setIsSubmitting(true);
    setQuestionnaireError("");
    try {
      await customFetch("/api/match/users/me/weights/first-time", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: firstTimeAnswers,
          custom_weights: null,
        }),
      });
      setFirstTimeRequired(false);
      setQuestionnaireStage("form");
      setStatus({
        tone: "success",
        message:
          "Recommendation questions saved. Continue to add your event details.",
      });
    } catch (error) {
      setQuestionnaireError(
        error instanceof Error
          ? error.message
          : "We couldn't save your answers or create the event. Please try again.",
      );
      setStatus({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "We couldn't save your answers or create the event. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const previewUrl = importUrl.trim();
  const previewHost = (() => {
    try {
      return previewUrl
        ? new URL(previewUrl).hostname.replace(/^www\./, "")
        : "website";
    } catch {
      return "website";
    }
  })();

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isAdminVariant ? "Publish event" : "Create event"}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-[980px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#ece6de] px-6 py-5">
          <div>
            <div className="eyebrow">
              {isAdminVariant ? "ADMINISTRATION · OFFICIAL EVENT" : "LIST AN EVENT"}
            </div>
            <h2
              style={{
                margin: "6px 0 0",
                fontSize: 28,
                letterSpacing: "-0.04em",
              }}
            >
              {mode === "edit"
                ? isAdminVariant
                  ? "Edit Admin Event"
                  : "Edit your event"
                : isAdminVariant
                  ? "Publish Event"
                  : "Create your event"}
            </h2>
          </div>
          <button
            type="button"
            className="button button-light"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        {!isAdminVariant && !user?.faceVerified && !verifiedNow ? (
          <div className="overflow-y-auto p-6">
            <FaceVerificationPanel onVerified={() => setVerifiedNow(true)} />
          </div>
        ) : (
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {status && (
              <div
                role={status.tone === "error" ? "alert" : "status"}
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  background:
                    status.tone === "success"
                      ? "#edfdf4"
                      : status.tone === "error"
                        ? "#fff1f0"
                        : "#f3f1ee",
                  color:
                    status.tone === "success"
                      ? "#166534"
                      : status.tone === "error"
                        ? "#9f1f1f"
                        : "#3c3b3a",
                  border: "1px solid rgba(0,0,0,0.06)",
                }}
              >
                {status.message}
              </div>
            )}

            {questionnaireStage === "checking" ? (
              <div
                role="status"
                style={{
                  display: "grid",
                  gap: 12,
                  justifyItems: "center",
                  padding: 32,
                }}
              >
                <LoadingRows count={1} />
                <p>Checking your first-time recommendation questionnaire...</p>
              </div>
            ) : questionnaireStage === "error" ? (
              <div role="alert" className="error-state">
                <strong>
                  We couldn&apos;t prepare your recommendation questionnaire.
                </strong>
                <span>{questionnaireError}</span>
                <button
                  type="button"
                  className="button button-light"
                  onClick={() =>
                    setQuestionnaireCheckAttempt((attempt) => attempt + 1)
                  }
                >
                  Try again
                </button>
              </div>
            ) : questionnaireStage === "answering" ? (
              <section style={{ display: "grid", gap: 16 }}>
                {currentFirstTimeQuestion ? (
                  <>
                    <div className="eyebrow">
                      FIRST-TIME RECOMMENDATION QUESTIONS
                    </div>
                    <div style={{ fontSize: 13, color: "#6b625d" }}>
                      Question {firstTimeQuestionIndex + 1} of{" "}
                      {firstTimeQuestions.length}
                    </div>
                    {currentFirstTimeQuestion.dimension && (
                      <div className="eyebrow">
                        {currentFirstTimeQuestion.dimension}
                      </div>
                    )}
                    <h3 style={{ margin: 0, fontSize: 22 }}>
                      {currentFirstTimeQuestion.question}
                    </h3>
                    <div style={{ display: "grid", gap: 10 }}>
                      {currentFirstTimeQuestion.options.map((option) => (
                        <button
                          type="button"
                          key={option.id}
                          aria-pressed={
                            firstTimeAnswers[currentFirstTimeQuestion.id] ===
                            option.id
                          }
                          onClick={() =>
                            chooseFirstTimeAnswer(
                              currentFirstTimeQuestion.id,
                              option.id,
                            )
                          }
                          style={{
                            width: "100%",
                            borderRadius: 16,
                            border:
                              firstTimeAnswers[currentFirstTimeQuestion.id] ===
                              option.id
                                ? "1px solid #1f1b1b"
                                : "1px solid #e7dfd6",
                            background:
                              firstTimeAnswers[currentFirstTimeQuestion.id] ===
                              option.id
                                ? "#f3efe7"
                                : "#fff",
                            padding: "16px 18px",
                            textAlign: "left",
                            fontSize: 15,
                            color: "#1f1b1b",
                            cursor: "pointer",
                          }}
                        >
                          {option.text}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p role="alert">
                    The first-time questions are unavailable. Close and reopen
                    event creation to retry.
                  </p>
                )}
                {questionnaireError && (
                  <p role="alert" style={{ color: "#9f1f1f", fontWeight: 600 }}>
                    {questionnaireError}
                  </p>
                )}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <button
                    type="button"
                    className="button button-light"
                    onClick={() => {
                      setQuestionnaireError("");
                      onClose();
                    }}
                    disabled={isSubmitting}
                  >
                    Close
                  </button>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      type="button"
                      className="button button-light"
                      onClick={() => {
                        setQuestionnaireError("");
                        setFirstTimeQuestionIndex((index) =>
                          Math.max(index - 1, 0),
                        );
                      }}
                      disabled={firstTimeQuestionIndex === 0 || isSubmitting}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="button button-dark"
                      onClick={() => void submitFirstTimeQuestionnaireStep()}
                      disabled={isSubmitting || !currentFirstTimeQuestion}
                    >
                      {isSubmitting
                        ? "Saving answers..."
                        : firstTimeQuestionIndex ===
                            firstTimeQuestions.length - 1
                          ? "Save answers and continue"
                          : "Next"}
                    </button>
                  </div>
                </div>
              </section>
            ) : (
              <>
                <section
                  style={{
                    display: "grid",
                    gap: 12,
                    padding: 16,
                    borderRadius: 18,
                    border: "1px solid #e9e3db",
                    background: "#fbfaf8",
                  }}
                >
                  <div className="eyebrow">IMPORT EVENT</div>
                  <div style={{ display: "grid", gap: 10 }}>
                    <label style={{ fontWeight: 600, fontSize: 13 }}>
                      Paste an event link
                    </label>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
                      <input
                        type="url"
                        value={importUrl}
                        onChange={(event) => setImportUrl(event.target.value)}
                        placeholder="Paste a public event page URL"
                        style={{
                          minHeight: 44,
                          border: "1px solid #ddd3c7",
                          borderRadius: 12,
                          padding: "0 14px",
                          fontSize: 14,
                          background: "#fff",
                        }}
                      />
                      <button
                        type="button"
                        className="button button-dark"
                        onClick={() => void handleImport()}
                        disabled={isImporting}
                      >
                        {isImporting ? "Fetching..." : "Fetch Event Details"}
                      </button>
                    </div>
                  </div>

                  {previewUrl && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        padding: 12,
                        borderRadius: 12,
                        background: "#f2efe9",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            letterSpacing: "0.12em",
                            textTransform: "uppercase",
                            color: "#807b74",
                          }}
                        >
                          Event website
                        </div>
                        <strong style={{ display: "block", marginTop: 4 }}>
                          {previewHost}
                        </strong>
                      </div>
                      <a
                        href={previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="button button-light"
                      >
                        Open Website ↗
                      </a>
                    </div>
                  )}
                </section>

                <div className="grid grid-cols-1 gap-[18px] md:grid-cols-2">
                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Title *
                    </span>
                    <input
                      value={form.title}
                      onChange={(event) =>
                        updateForm("title", event.target.value)
                      }
                      required
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    />
                  </label>

                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Category *
                    </span>
                    <select
                      value={form.category}
                      onChange={(event) =>
                        updateForm(
                          "category",
                          toInterestCategory(event.target.value),
                        )
                      }
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    >
                      {EVENT_CATEGORY_OPTIONS.map((category) => (
                        <option key={category.value} value={category.value}>
                          {category.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label style={{ display: "grid", gap: 8 }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>
                    Description
                  </span>
                  <textarea
                    value={form.description}
                    onChange={(event) =>
                      updateForm("description", event.target.value)
                    }
                    required={!isAdminVariant}
                    rows={4}
                    style={{
                      border: "1px solid #ddd3c7",
                      borderRadius: 12,
                      padding: 14,
                      resize: "vertical",
                    }}
                  />
                </label>

                <div className="event-tag-editor">
                  <label htmlFor="event-tag-input">Tags</label>
                  <div className="event-tag-input-row">
                    <input
                      id="event-tag-input"
                      value={tagDraft}
                      onChange={(event) => setTagDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          addTag();
                        }
                      }}
                      maxLength={40}
                      placeholder="Add a tag, e.g. live music"
                    />
                    <button
                      type="button"
                      className="button button-light"
                      onClick={addTag}
                      disabled={!tagDraft.trim() || form.tags.length >= 15}
                    >
                      Add tag
                    </button>
                  </div>
                  <div className="event-tag-list">
                    {form.tags.length ? (
                      form.tags.map((tag) => (
                        <span className="event-tag-chip" key={tag}>
                          {tag}
                          <button
                            type="button"
                            onClick={() => {
                              dirtyFieldsRef.current.add("tags");
                              setForm((current) => ({
                                ...current,
                                tags: current.tags.filter(
                                  (item) => item !== tag,
                                ),
                              }));
                            }}
                            aria-label={`Remove ${tag} tag`}
                          >
                            ×
                          </button>
                        </span>
                      ))
                    ) : (
                      <span className="event-tag-empty">
                        No tags added yet.
                      </span>
                    )}
                  </div>
                  <span className="event-form-hint">
                    Add up to 15 tags to help people find this event.
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-[18px] md:grid-cols-2">
                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Start time *
                    </span>
                    <input
                      type="datetime-local"
                      value={
                        form.startTime
                          ? toDatetimeLocalValue(form.startTime)
                          : ""
                      }
                      onChange={(event) =>
                        updateForm(
                          "startTime",
                          event.target.value ? `${event.target.value}:00` : "",
                        )
                      }
                      required={isAdminVariant}
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    />
                  </label>

                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      End time
                    </span>
                    <input
                      type="datetime-local"
                      value={
                        form.endTime ? toDatetimeLocalValue(form.endTime) : ""
                      }
                      onChange={(event) =>
                        updateForm(
                          "endTime",
                          event.target.value ? `${event.target.value}:00` : "",
                        )
                      }
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-[18px] md:grid-cols-2">
                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Venue name
                    </span>
                    <input
                      value={form.venueName}
                      onChange={(event) =>
                        updateForm("venueName", event.target.value)
                      }
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    />
                  </label>

                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Organizer
                    </span>
                    <input
                      value={form.organizerName}
                      onChange={(event) =>
                        updateForm("organizerName", event.target.value)
                      }
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    />
                  </label>
                </div>

                <section
                  className="event-location-picker"
                  aria-labelledby="event-location-label"
                >
                  <div className="event-location-heading">
                    <div>
                      <label
                        id="event-location-label"
                        htmlFor="event-location-search"
                      >
                        Event location
                      </label>
                      <p>
                        Search for a city, venue, or address, then choose the
                        matching map result.
                      </p>
                    </div>
                    {locationConfirmed && (
                      <span className="event-location-selected">
                        <Check size={14} /> Location selected
                      </span>
                    )}
                  </div>
                  <div className="event-location-search">
                    <MapPinned size={18} aria-hidden="true" />
                    <input
                      id="event-location-search"
                      value={locationQuery}
                      onChange={(event) => {
                        setLocationQuery(event.target.value);
                        setLocationError("");
                        setLocationConfirmed(false);
                        setLocationResults([]);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void searchLocations();
                        }
                      }}
                      placeholder="e.g. Una, Himachal Pradesh"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      className="button button-dark"
                      onClick={() => void searchLocations()}
                      disabled={locationSearching}
                    >
                      {locationSearching ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Search size={16} />
                      )}
                      {locationSearching ? "Searching" : "Find"}
                    </button>
                  </div>
                  {locationError && (
                    <p className="event-location-error" role="status">
                      {locationError}
                    </p>
                  )}
                  {locationResults.length > 0 && (
                    <div
                      className="event-location-results"
                      role="listbox"
                      aria-label="Map search results"
                    >
                      {locationResults.map((result) => (
                        <button
                          type="button"
                          role="option"
                          aria-selected="false"
                          key={result.place_id}
                          onClick={() => selectLocation(result)}
                        >
                          <MapPin size={16} />
                          <span>{result.display_name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {locationConfirmed && (
                    <div className="event-location-map">
                      <iframe
                        title={`Map showing ${form.address}`}
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${form.longitude - 0.008}%2C${form.latitude - 0.005}%2C${form.longitude + 0.008}%2C${form.latitude + 0.005}&layer=mapnik&marker=${form.latitude}%2C${form.longitude}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                      <div>
                        <strong>{form.address}</strong>
                        <span>
                          Map coordinates: {form.latitude.toFixed(5)},{" "}
                          {form.longitude.toFixed(5)}
                        </span>
                      </div>
                    </div>
                  )}
                  <input
                    type="hidden"
                    name="latitude"
                    value={form.latitude}
                  />
                  <input
                    type="hidden"
                    name="longitude"
                    value={form.longitude}
                  />
                </section>

                <label style={{ display: "grid", gap: 8 }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>Address</span>
                  <input
                    value={form.address}
                    onChange={(event) =>
                      updateForm("address", event.target.value)
                    }
                    placeholder="Choose a location from the map search above"
                    aria-label="Selected event address"
                    style={{
                      minHeight: 44,
                      border: "1px solid #ddd3c7",
                      borderRadius: 12,
                      padding: "0 14px",
                    }}
                  />
                </label>

                <div className="grid grid-cols-1 gap-[18px] md:grid-cols-2">
                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Official URL
                    </span>
                    <input
                      type="url"
                      value={form.officialUrl}
                      onChange={(event) =>
                        updateForm("officialUrl", event.target.value)
                      }
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    />
                  </label>

                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Ticket URL
                    </span>
                    <input
                      type="url"
                      value={form.ticketUrl}
                      onChange={(event) =>
                        updateForm("ticketUrl", event.target.value)
                      }
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-[18px] md:grid-cols-2">
                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Poster URL
                    </span>
                    <input
                      type="url"
                      value={form.posterUrl}
                      onChange={(event) =>
                        updateForm("posterUrl", event.target.value)
                      }
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    />
                  </label>

                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Budget
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={form.budget ?? ""}
                      onChange={(event) =>
                        updateForm(
                          "budget",
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                        )
                      }
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    />
                  </label>
                </div>

                {isAdminVariant ? (
                  <label style={{ display: "grid", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Capacity (optional)
                    </span>
                    <input
                      type="number"
                      min={1}
                      step="1"
                      value={form.capacity ?? ""}
                      onChange={(event) =>
                        updateForm(
                          "capacity",
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                        )
                      }
                      placeholder="Unlimited if blank"
                      style={{
                        minHeight: 44,
                        border: "1px solid #ddd3c7",
                        borderRadius: 12,
                        padding: "0 14px",
                      }}
                    />
                  </label>
                ) : (
                  <div style={{ display: "grid", gap: 10 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      Group Type &amp; Capacity *
                    </span>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className={
                          (form.capacity ?? 2) <= 2
                            ? "button button-dark"
                            : "button button-light"
                        }
                        onClick={() => updateForm("capacity", 2)}
                      >
                        Duo (1 additional person)
                      </button>
                      <button
                        type="button"
                        className={
                          (form.capacity ?? 2) > 2
                            ? "button button-dark"
                            : "button button-light"
                        }
                        onClick={() =>
                          updateForm(
                            "capacity",
                            form.capacity && form.capacity > 2
                              ? form.capacity
                              : 4,
                          )
                        }
                      >
                        Group (custom capacity)
                      </button>
                    </div>
                    {(form.capacity ?? 2) > 2 && (
                      <label style={{ display: "grid", gap: 6 }}>
                        <span style={{ fontSize: 12, color: "#6b655e" }}>
                          Total required capacity (including you, min 3)
                        </span>
                        <input
                          type="number"
                          min={3}
                          step="1"
                          required
                          value={form.capacity ?? 4}
                          onChange={(event) => {
                            const val = Number(event.target.value);
                            updateForm(
                              "capacity",
                              Number.isFinite(val) && val >= 3 ? val : 3,
                            );
                          }}
                          style={{
                            minHeight: 44,
                            border: "1px solid #ddd3c7",
                            borderRadius: 12,
                            padding: "0 14px",
                          }}
                        />
                      </label>
                    )}
                  </div>
                )}

                <label style={{ display: "grid", gap: 8 }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>
                    Supporting information
                  </span>
                  <textarea
                    value={form.supportingInformation}
                    onChange={(event) =>
                      updateForm("supportingInformation", event.target.value)
                    }
                    rows={3}
                    style={{
                      border: "1px solid #ddd3c7",
                      borderRadius: 12,
                      padding: 14,
                      resize: "vertical",
                    }}
                  />
                </label>
              </>
            )}
          </div>

          {questionnaireStage === "form" && (
            <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t border-[#ece6de] bg-white px-6 py-4">
              <button
                type="button"
                className="button button-light"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="button button-dark"
                disabled={isSubmitting}
              >
                {isSubmitting
                  ? mode === "edit"
                    ? "Updating event..."
                    : isAdminVariant
                      ? "Publishing event..."
                      : "Submitting event..."
                  : mode === "edit"
                    ? "Save changes"
                    : isAdminVariant
                      ? "Publish Event"
                      : firstTimeRequired
                        ? "Continue to recommendation questions"
                        : "Submit event"}
              </button>
            </div>
          )}
        </form>
        )}
      </div>
    </div>
  );
}
