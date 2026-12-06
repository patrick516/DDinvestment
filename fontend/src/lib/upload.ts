import { api } from "@/lib/api";
import { shrinkImage } from "@/lib/image";

// What our backend sends: the one-time permit for an upload
type Permit = {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
};

// Shrinks a photo, uploads it straight to Cloudinary, and returns its web address
export async function uploadImage(file: File): Promise<string> {
  // A smaller photo uploads faster on weak mobile data
  const small = await shrinkImage(file);
  // Ask our backend for a permit
  const permit = await api<Permit>("/uploads/signature");
  // Send the photo together with the permit to Cloudinary
  const body = new FormData();
  body.append("file", small);
  body.append("api_key", permit.apiKey);
  body.append("timestamp", String(permit.timestamp));
  body.append("folder", permit.folder);
  body.append("signature", permit.signature);
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${permit.cloudName}/image/upload`,
    { method: "POST", body },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(data.error?.message || "The photo could not be uploaded");
  // The secure web address of the photo, which we save on the item
  return data.secure_url as string;
}
