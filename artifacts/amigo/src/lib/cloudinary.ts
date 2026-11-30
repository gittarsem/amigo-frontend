const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export type CloudinaryUploadResult = {
  secureUrl: string;
  publicId: string;
};

export function isCloudinaryConfigured(): boolean {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim();
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET?.trim();
  return Boolean(cloudName && uploadPreset);
}

export async function uploadImageToCloudinary(
  file: File,
): Promise<CloudinaryUploadResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file (PNG, JPG, or WebP).");
  }

  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Image is too large. Please choose a photo under 5 MB.");
  }

  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim();
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET?.trim();

  if (!cloudName || !uploadPreset) {
    throw new Error(
      "Photo uploads are temporarily unavailable. Please try again later.",
    );
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", uploadPreset);
  formData.append("folder", "amigo/profiles");

  let response: Response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      {
        method: "POST",
        body: formData,
      },
    );
  } catch {
    throw new Error(
      "Network error while uploading your photo. Please check your connection and try again.",
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const rawMessage =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof (payload as { error?: { message?: unknown } }).error?.message ===
        "string"
        ? (payload as { error: { message: string } }).error.message
        : "";

    if (rawMessage.toLowerCase().includes("file size too large")) {
      throw new Error("Photo is too large. Please choose an image under 5 MB.");
    }
    if (
      rawMessage.toLowerCase().includes("invalid image") ||
      rawMessage.toLowerCase().includes("unsupported")
    ) {
      throw new Error("Please select a valid PNG, JPG, or WebP image.");
    }

    throw new Error(
      "We couldn't upload your photo right now. Please try again.",
    );
  }

  if (
    typeof payload !== "object" ||
    payload === null ||
    typeof (payload as { secure_url?: unknown }).secure_url !== "string"
  ) {
    throw new Error("We couldn't process your uploaded photo. Please try again.");
  }

  const data = payload as { secure_url: string; public_id?: string };
  return {
    secureUrl: data.secure_url,
    publicId: data.public_id ?? "",
  };
}
