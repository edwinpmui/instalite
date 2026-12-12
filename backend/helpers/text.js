/**
 * Extract hashtags from text, lowercased and without the leading '#'.
 */
export function extractHashtags(text) {
  const matches = text?.match(/#\w+/g);
  if (!matches) return [];
  return matches.map(tag => tag.slice(1).toLowerCase()); // remove '#' and lowercase
}

/**
 * Format a Date as a MySQL DATETIME string in local time.
 */
export function formatDateToDateTime(dateObj) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  const hours = String(dateObj.getHours()).padStart(2, "0");
  const minutes = String(dateObj.getMinutes()).padStart(2, "0");
  const seconds = String(dateObj.getSeconds()).padStart(2, "0");

  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}
