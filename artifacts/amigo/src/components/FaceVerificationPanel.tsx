import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock3,
  Eye,
  Hand,
  MoveHorizontal,
  RefreshCw,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import {
  verificationApi,
  type VerificationChallengeResponse,
  type VerificationStatusResponse,
} from "../api/verificationApi";

interface FaceVerificationPanelProps {
  onVerified?: () => void;
}

function pickSupportedVideoMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp8",
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "video/webm";
}

export function FaceVerificationPanel({ onVerified }: FaceVerificationPanelProps) {
  const [statusData, setStatusData] = useState<VerificationStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [step, setStep] = useState<1 | 2>(1);

  // Camera
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  // Step 1: Selfie + 1-5 profilePhotos
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState<string | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [submittingStep1, setSubmittingStep1] = useState(false);
  const [step1Error, setStep1Error] = useState<string | null>(null);

  // Step 2: Challenge + Live Video
  const [challenge, setChallenge] = useState<VerificationChallengeResponse | null>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string | null>(null);
  const [consentDuplicateCheck, setConsentDuplicateCheck] = useState(false);

  const [submittingStep2, setSubmittingStep2] = useState(false);
  const [step2Error, setStep2Error] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  const loadStatus = async () => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const res = await verificationApi.getStatus();
      setStatusData(res);
      if (
        res?.status === "VERIFIED" ||
        res?.verificationStatus === "VERIFIED" ||
        res?.photoMatchStatus === "VERIFIED" ||
        res?.status === "PHOTO_MATCHED" ||
        res?.faceVerified
      ) {
        onVerified?.();
      }
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : "Could not load verification status.");
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    void loadStatus();
    return () => stopCamera();
  }, []);

  // Challenge expiry countdown
  useEffect(() => {
    if (!challenge || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [challenge, secondsLeft]);

  // Max 20s recording timer
  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => {
        if (prev + 1 >= 20) {
          if (recorderRef.current && recorderRef.current.state === "recording") {
            recorderRef.current.stop();
          }
          return 20;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl);
    };
  }, [selfiePreviewUrl]);

  useEffect(() => {
    return () => {
      if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
    };
  }, [recordedPreviewUrl]);

  useEffect(() => {
    return () => {
      photoPreviews.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [photoPreviews]);

  const handleStartCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraReady(true);
    } catch {
      setCameraError(
        "Camera permission was denied or no camera was found. Please allow camera access.",
      );
    }
  };

  const handleCaptureSelfie = () => {
    const video = videoRef.current;
    if (!video || !cameraReady) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], "selfie.jpg", { type: "image/jpeg" });
        setSelfieFile(file);
        if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl);
        setSelfiePreviewUrl(URL.createObjectURL(blob));
      },
      "image/jpeg",
      0.92,
    );
  };

  const handleAddPhotos = (files: FileList | null) => {
    if (!files) return;
    const next = [...photos];
    const nextUrls = [...photoPreviews];
    for (const f of Array.from(files)) {
      if (next.length >= 5) break;
      if (!f.type.startsWith("image/")) continue;
      next.push(f);
      nextUrls.push(URL.createObjectURL(f));
    }
    setPhotos(next);
    setPhotoPreviews(nextUrls);
  };

  const handleRemovePhoto = (index: number) => {
    URL.revokeObjectURL(photoPreviews[index]);
    setPhotos((prev) => prev.filter((_, i) => i !== index));
    setPhotoPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitStep1 = async () => {
    if (submittingStep1) return;
    if (!selfieFile) {
      setStep1Error("Please capture a live selfie.");
      return;
    }
    if (photos.length < 1 || photos.length > 5) {
      setStep1Error("Please select 1 to 5 profile photos.");
      return;
    }

    setSubmittingStep1(true);
    setStep1Error(null);
    try {
      const fd = new FormData();
      fd.append("selfie", selfieFile);
      photos.forEach((p) => fd.append("profilePhotos", p));
      const res = await verificationApi.submitPhotoMatch(fd);
      const nextStatus = res.status ?? "";
      const decision = (res.decision ?? "").toLowerCase();
      setStatusData({
        status: nextStatus,
        faceVerified: res.faceVerified,
        livenessVerified: res.livenessVerified,
        message: res.message,
        reason: res.reason,
        remainingAttempts: res.remainingAttempts,
        canRetry: res.canRetry,
      });

      if (
        nextStatus === "VERIFIED" ||
        res.faceVerified ||
        decision === "pass" ||
        nextStatus === "PHOTO_MATCHED"
      ) {
        stopCamera();
        setStatusData({
          status: "VERIFIED",
          verificationStatus: "VERIFIED",
          faceVerified: true,
          message: res.message,
        });
        toast.success("Identity verified!");
        window.setTimeout(() => {
          onVerified?.();
        }, 1200);
      } else if (nextStatus === "UNDER_REVIEW" || decision === "review") {
        stopCamera();
        toast.info("Photo verification is under review.");
      } else {
        setStep1Error(res.reason || res.message || "Photo match failed. Please try again.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Photo verification failed.";
      setStep1Error(msg);
      toast.error(msg);
    } finally {
      setSubmittingStep1(false);
    }
  };

  const handleGenerateChallenge = async () => {
    setLoadingChallenge(true);
    setStep2Error(null);
    try {
      const res = await verificationApi.createChallenge();
      setChallenge(res);
      const ttl = res.expiresInSeconds ?? res.durationSeconds ?? 120;
      setSecondsLeft(ttl);
      setRecordedBlob(null);
      if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
      setRecordedPreviewUrl(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not generate challenge.");
    } finally {
      setLoadingChallenge(false);
    }
  };

  const handleStartRecording = () => {
    if (!streamRef.current || isRecording) return;
    chunksRef.current = [];
    setRecordingSeconds(0);
    const mimeType = pickSupportedVideoMimeType();
    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const rawMime = recorder.mimeType || mimeType;
      const cleanMime = rawMime.includes("mp4") ? "video/mp4" : "video/webm";
      const blob = new Blob(chunksRef.current, { type: cleanMime });
      setRecordedBlob(blob);
      if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
      setRecordedPreviewUrl(URL.createObjectURL(blob));
      setIsRecording(false);
    };
    recorderRef.current = recorder;
    recorder.start();
    setIsRecording(true);
  };

  const handleStopRecording = () => {
    if (recorderRef.current && isRecording) {
      recorderRef.current.stop();
    }
  };

  const handleSubmitStep2 = async () => {
    if (submittingStep2) return;
    if (!challenge?.challengeId) {
      setStep2Error("Please generate a liveness challenge first.");
      return;
    }
    if (secondsLeft <= 0) {
      setStep2Error("Challenge expired. Please generate a fresh challenge.");
      return;
    }
    if (!recordedBlob) {
      setStep2Error("Please record a live liveness video.");
      return;
    }
    if (photos.length < 1 || photos.length > 5) {
      setStep2Error("Please ensure 1–5 profile photos are selected.");
      return;
    }

    setSubmittingStep2(true);
    setStep2Error(null);
    try {
      const fd = new FormData();
      fd.append("challengeId", challenge.challengeId);
      const ext = recordedBlob.type.includes("mp4") ? "mp4" : "webm";
      fd.append("video", recordedBlob, `liveness.${ext}`);
      photos.forEach((p) => fd.append("profilePhotos", p));
      if (consentDuplicateCheck) {
        fd.append("consentDuplicateCheck", "true");
      }

      const res = await verificationApi.submitLiveness(fd);
      const resolvedStatus = res.verificationStatus ?? res.status;
      const resolvedRetry = res.retryAllowed ?? res.canRetry;
      setStatusData({
        status: resolvedStatus,
        verificationStatus: resolvedStatus,
        faceVerified: res.faceVerified,
        livenessVerified: res.livenessVerified,
        message: res.message,
        reason: res.reason,
        remainingAttempts: res.remainingAttempts,
        canRetry: resolvedRetry,
        retryAllowed: resolvedRetry,
      });

      const decision = (res.decision ?? "").toLowerCase();
      if (decision === "pass" || resolvedStatus === "VERIFIED" || res.faceVerified) {
        stopCamera();
        toast.success("Identity verified!");
        onVerified?.();
      } else if (resolvedStatus === "UNDER_REVIEW" || decision === "review") {
        stopCamera();
        toast.info("Verification submitted and is under review.");
      } else {
        setChallenge(null);
        const reasonText = (res.reason || res.message || "Liveness check failed.")
          .replace(/_/g, " ");
        setStep2Error(
          resolvedRetry === false || res.remainingAttempts === 0
            ? `Verification failed (${reasonText}). Maximum attempts reached.`
            : `Verification failed (${reasonText}). ${typeof res.remainingAttempts === "number" ? `${res.remainingAttempts} attempt(s) remaining.` : "Please try again."}`,
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error during liveness verification.";
      setStep2Error(msg);
      toast.error(msg);
    } finally {
      setSubmittingStep2(false);
    }
  };

  if (loadingStatus) {
    return (
      <div style={{ padding: 24, textAlign: "center" }}>
        <p className="subtle">Checking verification status...</p>
      </div>
    );
  }

  if (statusError) {
    return (
      <div style={{ padding: 24, textAlign: "center" }}>
        <AlertCircle size={28} style={{ color: "#c0392b", marginBottom: 8 }} />
        <p style={{ margin: "0 0 12px", color: "#c0392b" }}>{statusError}</p>
        <button type="button" className="button button-dark" onClick={() => void loadStatus()}>
          Retry
        </button>
      </div>
    );
  }

  const currentStatus =
    statusData?.verificationStatus ??
    statusData?.status ??
    (statusData?.faceVerified ? "VERIFIED" : "UNVERIFIED");
  const attemptsExhausted =
    statusData?.remainingAttempts === 0 ||
    statusData?.retryAllowed === false ||
    statusData?.canRetry === false;

  if (currentStatus === "VERIFIED" || statusData?.faceVerified) {
    return (
      <div
        style={{
          padding: 28,
          borderRadius: 16,
          background: "#f2fbf5",
          border: "1px solid #ccebd6",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          gap: 12,
          animation: "fadeInScale 0.35s ease-out",
        }}
      >
        <style>{`@keyframes fadeInScale { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }`}</style>
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: "50%",
            background: "#dcfce7",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <CheckCircle2 size={28} style={{ color: "#1f7a3f" }} />
        </div>
        <div>
          <strong style={{ display: "block", fontSize: 16, color: "#14532d", marginBottom: 4 }}>
            Identity Verified
          </strong>
          <span style={{ fontSize: 13, color: "#1f7a3f" }}>
            Your face photo verification is complete. Moving to the next step...
          </span>
        </div>
      </div>
    );
  }

  if (currentStatus === "UNDER_REVIEW") {
    return (
      <div
        style={{
          padding: 24,
          borderRadius: 16,
          background: "#fff8eb",
          border: "1px solid #f6dfb3",
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <Clock3 size={24} style={{ color: "#b45309", flexShrink: 0 }} />
        <div>
          <strong style={{ display: "block", color: "#78350f" }}>Verification Under Review</strong>
          <span style={{ fontSize: 13, color: "#92400e" }}>
            {statusData?.message || "Your submission is being reviewed. Please check back shortly."}
          </span>
        </div>
      </div>
    );
  }

  const actionsList: string[] = Array.isArray(challenge?.instructions)
    ? (challenge.instructions as unknown as string[])
    : Array.isArray(challenge?.actions)
      ? challenge.actions
      : typeof challenge?.instructions === "string" && challenge.instructions.trim()
        ? [challenge.instructions]
        : [];

  const getInstructionIcon = (text: string) => {
    const lower = text.toLowerCase();
    if (lower.includes("blink") || lower.includes("eye")) return <Eye size={15} style={{ color: "#ff6545" }} />;
    if (lower.includes("smile") || lower.includes("mouth")) return <Smile size={15} style={{ color: "#ff6545" }} />;
    if (lower.includes("turn") || lower.includes("tilt") || lower.includes("head")) return <MoveHorizontal size={15} style={{ color: "#ff6545" }} />;
    if (lower.includes("finger") || lower.includes("hand")) return <Hand size={15} style={{ color: "#ff6545" }} />;
    return <Sparkles size={15} style={{ color: "#ff6545" }} />;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Progress Header */}
      <div
        style={{
          padding: 16,
          borderRadius: 16,
          background: "#fbfaf8",
          border: "1px solid #ece6de",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={18} style={{ color: "#ff6545" }} />
            <strong style={{ fontSize: 15 }}>Photo Verification</strong>
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#ff6545" }}>
            {step === 1 ? "50%" : "100%"}
          </span>
        </div>
        <div style={{ width: "100%", height: 6, background: "#ece6de", borderRadius: 999, overflow: "hidden" }}>
          <div
            style={{
              width: step === 1 ? "50%" : "100%",
              height: "100%",
              background: "#ff6545",
              transition: "width 0.25s ease",
            }}
          />
        </div>
      </div>

      {cameraError && (
        <p style={{ margin: 0, fontSize: 13, color: "#c0392b" }}>{cameraError}</p>
      )}

      {/* ── STEP 1: PHOTO VERIFICATION ── */}
      {step === 1 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              position: "relative",
              borderRadius: 16,
              overflow: "hidden",
              background: "#111",
              aspectRatio: "1 / 1",
              width: "100%",
              maxWidth: 320,
              margin: "0 auto",
            }}
          >
            {selfiePreviewUrl ? (
              <img
                src={selfiePreviewUrl}
                alt="Captured selfie"
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }}
              />
            )}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {!cameraReady && !selfiePreviewUrl && (
              <button type="button" className="button button-dark" onClick={() => void handleStartCamera()}>
                <Camera size={15} /> Enable Camera
              </button>
            )}
            {cameraReady && !selfiePreviewUrl && (
              <button type="button" className="button button-dark" onClick={handleCaptureSelfie}>
                <Camera size={15} /> Capture Selfie
              </button>
            )}
            {selfiePreviewUrl && (
              <button
                type="button"
                className="button button-light"
                onClick={() => {
                  setSelfieFile(null);
                  setSelfiePreviewUrl(null);
                  void handleStartCamera();
                }}
              >
                Retake Selfie
              </button>
            )}
          </div>

          {/* 1-5 Profile Photos */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <strong style={{ fontSize: 14 }}>Profile Photos ({photos.length}/5)</strong>
            <label
              className="button button-light"
              style={{ width: "fit-content", cursor: photos.length >= 5 ? "not-allowed" : "pointer" }}
            >
              <Upload size={14} /> Select 1–5 Photos
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={photos.length >= 5}
                style={{ display: "none" }}
                onChange={(e) => handleAddPhotos(e.target.files)}
              />
            </label>
            {photoPreviews.length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {photoPreviews.map((url, idx) => (
                  <div key={url} style={{ position: "relative", width: 68, height: 68 }}>
                    <img
                      src={url}
                      alt={`Profile ${idx + 1}`}
                      style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 10 }}
                    />
                    <button
                      type="button"
                      aria-label="Remove photo"
                      onClick={() => handleRemovePhoto(idx)}
                      style={{
                        position: "absolute",
                        top: -6,
                        right: -6,
                        width: 22,
                        height: 22,
                        borderRadius: "50%",
                        border: "none",
                        background: "#111",
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {step1Error && (
            <p style={{ margin: 0, fontSize: 13, color: "#c0392b" }}>{step1Error}</p>
          )}

          <button
            type="button"
            className="button button-dark"
            disabled={submittingStep1 || attemptsExhausted || !selfieFile || photos.length < 1}
            onClick={() => void handleSubmitStep1()}
          >
            {submittingStep1 ? "Checking Photo Match..." : "Verify Photo"}
          </button>
        </div>
      )}

      {/* ── STEP 2: LIVENESS VERIFICATION ── */}
      {step === 2 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              padding: 14,
              borderRadius: 14,
              background: "#fbfaf8",
              border: "1px solid #ece6de",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 14 }}>Liveness Challenge</strong>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {challenge && (
                  <span style={{ fontSize: 12, fontWeight: 700, color: secondsLeft > 0 ? "#ff6545" : "#c0392b" }}>
                    {secondsLeft > 0 ? `Expires in ${secondsLeft}s` : "Challenge expired"}
                  </span>
                )}
                <button
                  type="button"
                  className={`button ${challenge ? "button-light" : "button-dark"}`}
                  style={{ padding: "6px 12px", fontSize: 13 }}
                  disabled={loadingChallenge || attemptsExhausted}
                  onClick={() => void handleGenerateChallenge()}
                >
                  <RefreshCw size={14} />
                  {loadingChallenge ? "Generating..." : challenge ? "New Challenge" : "Start Challenge"}
                </button>
              </div>
            </div>

            {challenge && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                {actionsList.length > 0 ? (
                  actionsList.map((act, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: 12,
                        background: "#fff",
                        border: "1px solid #ece6de",
                      }}
                    >
                      <span
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: "50%",
                          background: "#1a1816",
                          color: "#fff",
                          fontSize: 11,
                          fontWeight: 700,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          marginTop: 1,
                        }}
                      >
                        {i + 1}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 2 }}>
                          {getInstructionIcon(act)}
                          <span style={{ fontSize: 11, fontWeight: 700, color: "#8b7f75", textTransform: "uppercase" }}>
                            Step {i + 1}
                          </span>
                        </div>
                        <p style={{ margin: 0, fontSize: 13, color: "#1a1816", lineHeight: 1.35 }}>
                          {act}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p style={{ margin: 0, fontSize: 13, color: "#36332e", lineHeight: 1.5 }}>
                    {challenge.instruction || "Follow the on-screen liveness prompts."}
                  </p>
                )}
              </div>
            )}
          </div>

          <div
            style={{
              position: "relative",
              borderRadius: 16,
              overflow: "hidden",
              background: "#111",
              aspectRatio: "1 / 1",
              width: "100%",
              maxWidth: 320,
              margin: "0 auto",
            }}
          >
            {recordedPreviewUrl ? (
              <video
                src={recordedPreviewUrl}
                controls
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }}
              />
            )}
            {isRecording && (
              <span
                style={{
                  position: "absolute",
                  top: 12,
                  left: 12,
                  background: "#dc2626",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "4px 10px",
                  borderRadius: 999,
                }}
              >
                ● Recording ({recordingSeconds}s / 20s)
              </span>
            )}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {!cameraReady && !recordedPreviewUrl && (
              <button type="button" className="button button-dark" onClick={() => void handleStartCamera()}>
                <Camera size={15} /> Enable Camera
              </button>
            )}
            {cameraReady && !isRecording && !recordedPreviewUrl && (
              <button
                type="button"
                className="button button-dark"
                disabled={!challenge || secondsLeft <= 0}
                onClick={handleStartRecording}
              >
                <Video size={15} /> Record Live Video (Max 20s)
              </button>
            )}
            {isRecording && (
              <button type="button" className="button button-dark" onClick={handleStopRecording}>
                Stop Recording
              </button>
            )}
            {recordedPreviewUrl && (
              <button
                type="button"
                className="button button-light"
                onClick={() => {
                  setRecordedBlob(null);
                  setRecordedPreviewUrl(null);
                  void handleStartCamera();
                }}
              >
                Retake Video
              </button>
            )}
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={consentDuplicateCheck}
              onChange={(e) => setConsentDuplicateCheck(e.target.checked)}
            />
            I consent to duplicate-account face check for community safety (optional).
          </label>

          {step2Error && (
            <p style={{ margin: 0, fontSize: 13, color: "#c0392b" }}>{step2Error}</p>
          )}

          <button
            type="button"
            className="button button-dark"
            disabled={
              submittingStep2 ||
              attemptsExhausted ||
              !challenge ||
              secondsLeft <= 0 ||
              !recordedBlob ||
              photos.length < 1
            }
            onClick={() => void handleSubmitStep2()}
          >
            {submittingStep2 ? "Processing Liveness..." : "Submit Verification"}
          </button>
        </div>
      )}
    </div>
  );
}
