"use client";
import { createClient } from "@/lib/supabase/browser";
import { prepareQuoteUpload } from "@/lib/actions/leads";

/** Reduce fotos grandes del móvil (máx. 2000 px, JPEG 80 %) antes de subirlas. */
async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/heic" || file.type === "image/heif") return file;
  if (file.size < 1.5 * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export interface UploadedFile {
  path: string;
  name: string;
  mime: string;
  size: number;
}

/** Sube el archivo de un presupuesto a Storage privado con una URL firmada. */
export async function uploadQuoteFile(quoteId: string, original: File): Promise<UploadedFile> {
  const file = await compressImage(original);
  const mime = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream");
  const prepared = await prepareQuoteUpload({ quoteId, fileName: file.name, mime, size: file.size });
  if (!prepared.ok) throw new Error(prepared.message);
  const supabase = createClient();
  const { error } = await supabase.storage
    .from("presupuestos")
    .uploadToSignedUrl(prepared.path, prepared.token, file, { contentType: mime });
  if (error) throw new Error("No se ha podido subir el archivo. Revisa la conexión e inténtalo de nuevo.");
  return { path: prepared.path, name: file.name, mime, size: file.size };
}
