/**
 * Lightweight HTML sanitizer for rich text footer content (bold, italic, underline, lists, color).
 * Strips scripts, event handlers, and unsafe tags/attributes.
 */
export function sanitizeRichHtml(input: string): string {
  if (!input) return "";

  // If plain text without HTML tags, convert newlines to <br>
  if (!/<[a-z][\s\S]*>/i.test(input)) {
    return input
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\r?\n/g, "<br>");
  }

  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, "")
    .replace(/javascript:/gi, "");
}
