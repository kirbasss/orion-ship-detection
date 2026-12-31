// ZIP entries stay in memory until their individual presigned upload.
const MB = 1024 * 1024;
const LIMIT = 10 * MB;
const BATCH_LIMIT = 100 * MB;
const MAX_IMAGES = 100;
const api = import.meta.env.VITE_API_BASE_URL ?? "";
const formats = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

function extension(name) {
  return name.split(".").pop().toLowerCase();
}

function validateSize(bytes) {
  if (bytes > LIMIT) throw new Error("Larger than 10 MB");
  if (bytes < 1024) throw new Error("Smaller than 1 KB");
}

async function readEntry(entry, mime) {
  if (entry.encrypted) throw new Error("Password-protected entry");
  const chunks = [];
  let bytes = 0;
  const output = new WritableStream({
    write(chunk) {
      bytes += chunk.byteLength;
      if (bytes > entry.uncompressedSize || bytes > LIMIT) throw new Error("Invalid ZIP entry size");
      chunks.push(chunk);
    },
  });
  await entry.getData(output, { checkSignature: true, useWebWorkers: false });
  return new File(chunks, entry.filename.split(/[\\/]/).pop(), { type: mime });
}

export async function prepareBatch(files) {
  const items = [];
  let size = 0;
  const add = (name, length, read) => {
    if (items.length >= MAX_IMAGES) throw new Error("Choose up to 100 files per batch.");
    const mime = formats[extension(name)];
    let error;
    try {
      if (!mime) throw new Error("Unsupported format");
      validateSize(length);
      size += length;
    } catch (err) {
      error = err.message;
    }
    if (size > BATCH_LIMIT) throw new Error("Unpacked images exceed 100 MB.");
    items.push({ name, read: () => read(mime), error });
  };
  if (files.reduce((n, file) => n + file.size, 0) > BATCH_LIMIT) {
    throw new Error("Select up to 100 MB at once.");
  }
  for (const file of files) {
    if (extension(file.name) !== "zip") {
      add(file.name, file.size, type => new File([file], file.name, { type }));
      continue;
    }
    const { BlobReader, ZipReader } = await import("@zip.js/zip.js");
    const reader = new ZipReader(new BlobReader(file));
    try {
      for await (const entry of reader.getEntriesGenerator()) {
        if (entry.directory || /(^|[\\/])(__MACOSX|[.])/.test(entry.filename)) continue;
        add(entry.filename, entry.uncompressedSize, type => readEntry(entry, type));
      }
    } catch (err) {
      if (items.length >= MAX_IMAGES || size > BATCH_LIMIT) throw err;
      throw new Error("Could not read " + file.name + ". Choose a valid ZIP.");
    } finally {
      await reader.close();
    }
  }
  if (!items.length) throw new Error("No images found in this selection.");
  return items;
}

export async function uploadImage(file) {
  validateSize(file.size);
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("Unreadable image");
  const { width, height } = bitmap;
  bitmap.close();
  if (Math.max(width, height) > 5 * Math.min(width, height)) {
    throw new Error("Aspect ratio exceeds 5:1");
  }

  const signed = await fetch(api + "/core/prompt/s3/presigned-post", {
    method: "POST", credentials: "include",
  });
  if (!signed.ok) throw new Error("Could not start upload");
  const { fields, url } = await signed.json();
  const data = new FormData();
  fields["Content-Type"] = file.type;
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  data.append("file", file);
  const upload = await fetch(api + "/s3" + new URL(url).pathname, { method: "POST", body: data });
  if (!upload.ok) throw new Error("Storage rejected the upload");
  const response = await fetch(api + "/core/prompt", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key_path: fields.key, source_name: file.name.slice(0, 255) }),
  });
  if (!response.ok) throw new Error("Could not submit for detection");
  return response.json();
}
