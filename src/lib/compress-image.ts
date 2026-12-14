/**
 * Shrinks a phone photo in the browser before upload so it is quick to send on
 * store Wi-Fi and cheap to store. Returns a JPEG no larger than `maxSize` px.
 */
export async function compressImage(file: File, maxSize = 1200, quality = 0.82): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not read that photo.");
  // JPEG has no transparency; avoid black backgrounds on PNG cutouts.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("Could not read that photo.");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}
