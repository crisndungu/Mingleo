export function containsPhoneNumber(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;
  // Matches international phone numbers (+254..., +44...) or 9-15 digit phone sequences with optional spaces/dashes/dots/parens
  const phoneLike = /(?:\+?\d[\d\s().-]{7,18}\d)/g;
  const matches = normalized.match(phoneLike);
  if (!matches) return false;
  for (const match of matches) {
    const digitsOnly = match.replace(/\D/g, "");
    if (digitsOnly.length >= 9 && digitsOnly.length <= 15) {
      return true;
    }
  }
  return false;
}

export function detectImageExtension(type: string, bytes: Buffer): "jpg" | "png" | "webp" | null {
  if (type === "image/jpeg" && bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpg";
  }
  if (
    type === "image/png" &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "png";
  }
  if (
    type === "image/webp" &&
    bytes.length > 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}
