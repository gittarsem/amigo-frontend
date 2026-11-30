export const APPROVED_EMAIL_DOMAINS = ["amigo.com", "iiitu.ac.in"] as const;

const LOCAL_PROFILE_IMAGE_PREFIX = "amigo:profile-image";
const MAX_RAW_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_AVATAR_DIMENSION = 400;

function getImageStorageKey(userId?: number | string | null): string {
  return userId !== undefined && userId !== null && String(userId).trim() !== ""
    ? `${LOCAL_PROFILE_IMAGE_PREFIX}:${userId}`
    : `${LOCAL_PROFILE_IMAGE_PREFIX}:local`;
}

export function getLocalProfileImage(userId?: number | string | null): string | null {
  try {
    return (
      window.localStorage.getItem(getImageStorageKey(userId)) ??
      window.localStorage.getItem(`${LOCAL_PROFILE_IMAGE_PREFIX}:local`)
    );
  } catch {
    return null;
  }
}

export function saveLocalProfileImage(
  dataUrl: string,
  userId?: number | string | null,
): void {
  try {
    window.localStorage.setItem(getImageStorageKey(userId), dataUrl);
    window.localStorage.setItem(`${LOCAL_PROFILE_IMAGE_PREFIX}:local`, dataUrl);
  } catch {
    throw new Error("Could not save the profile picture locally. Storage may be full.");
  }
}

export function clearLocalProfileImage(userId?: number | string | null): void {
  try {
    window.localStorage.removeItem(getImageStorageKey(userId));
    window.localStorage.removeItem(`${LOCAL_PROFILE_IMAGE_PREFIX}:local`);
  } catch {
    // Ignore storage errors when clearing
  }
}

export function processProfileImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Please select a valid image file (PNG, JPG, or WebP)."));
      return;
    }

    if (file.size > MAX_RAW_IMAGE_BYTES) {
      reject(new Error("Image is too large. Please choose a photo under 5 MB."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error("Could not read the selected image file."));
    };

    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        reject(new Error("Could not load the selected image."));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        reject(new Error("The selected file is not a valid image."));
      };

      img.onload = () => {
        const scale = Math.min(
          1,
          MAX_AVATAR_DIMENSION / Math.max(img.width, img.height),
        );
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(result);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        } catch {
          resolve(result);
        }
      };

      img.src = result;
    };

    reader.readAsDataURL(file);
  });
}

const PLACEHOLDER_LOCAL_PARTS = new Set([
  "test",
  "testing",
  "fake",
  "asdf",
  "qwerty",
  "example",
  "null",
  "undefined",
  "none",
  "noreply",
  "no-reply",
]);

export type EmailValidationResult = {
  valid: boolean;
  normalized: string;
  domain?: string;
  error?: string;
};

export function validateApprovedEmailFormat(rawEmail: string): EmailValidationResult {
  const normalized = rawEmail.trim().toLowerCase();

  if (!normalized) {
    return {
      valid: false,
      normalized,
      error: "Enter your email address.",
    };
  }

  if (/\s/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Email address cannot contain spaces.",
    };
  }

  const parts = normalized.split("@");
  if (parts.length !== 2) {
    return {
      valid: false,
      normalized,
      error: "Enter a valid email address (e.g. name@amigo.com or name@iiitu.ac.in).",
    };
  }

  const [localPart, domain] = parts;

  if (
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..") ||
    !/^[a-z0-9._+-]+$/.test(localPart)
  ) {
    return {
      valid: false,
      normalized,
      error: "Enter a valid email username before the @ symbol.",
    };
  }

  if (PLACEHOLDER_LOCAL_PARTS.has(localPart)) {
    return {
      valid: false,
      normalized,
      error: "Please enter your actual email address.",
    };
  }

  const isApproved = APPROVED_EMAIL_DOMAINS.some(
    (approved) => domain === approved,
  );
  if (!isApproved) {
    return {
      valid: false,
      normalized,
      domain,
      error: "Only @amigo.com and @iiitu.ac.in email addresses are approved.",
    };
  }

  return {
    valid: true,
    normalized,
    domain,
  };
}

export async function verifyEmailDomainExists(
  domain: string,
): Promise<{ exists: boolean; error?: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);

  try {
    const response = await fetch(
      `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=MX`,
      {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      return { exists: true };
    }

    const data = (await response.json()) as {
      Status?: number;
      Answer?: Array<{ type?: number; data?: string }>;
    };

    if (typeof data.Status === "number" && data.Status !== 0) {
      return {
        exists: false,
        error: `The domain @${domain} could not be verified as an active domain.`,
      };
    }

    if (Array.isArray(data.Answer) && data.Answer.length > 0) {
      return { exists: true };
    }

    // Domain resolves in DNS (Status === 0) even if MX is not explicitly listed
    return { exists: true };
  } catch {
    // Graceful fallback when offline or DNS-over-HTTPS is blocked
    return { exists: true };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function validateApprovedEmail(
  rawEmail: string,
): Promise<EmailValidationResult> {
  const formatResult = validateApprovedEmailFormat(rawEmail);
  if (!formatResult.valid || !formatResult.domain) {
    return formatResult;
  }

  const mxCheck = await verifyEmailDomainExists(formatResult.domain);
  if (!mxCheck.exists) {
    return {
      valid: false,
      normalized: formatResult.normalized,
      domain: formatResult.domain,
      error: mxCheck.error,
    };
  }

  return formatResult;
}
