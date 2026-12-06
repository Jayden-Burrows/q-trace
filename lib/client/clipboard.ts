// Copies text to the clipboard. Resolves true on success, false if the Clipboard API is
// missing or refuses (for example on an insecure page).
export async function copyText(text: string): Promise<boolean> {
  if (!navigator.clipboard?.writeText) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
