const MAX_TITLE_LENGTH = 70;
const SITE_NAME = 'AfriClay Market';
const escapedLength = (value: string): number => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character as '&' | '<' | '>' | '"' | "'"]).length;

export const formatSeoTitle = (title: string, isHome = false): string => {
  const cleanTitle = title.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const fullTitle = isHome ? `${SITE_NAME} | ${cleanTitle}` : `${cleanTitle} | ${SITE_NAME}`;
  if (escapedLength(fullTitle) <= MAX_TITLE_LENGTH) return fullTitle;

  for (let available = MAX_TITLE_LENGTH - SITE_NAME.length - ' | '.length - '...'.length; available > 0; available--) {
    const prefix = cleanTitle.slice(0, available);
    const lastSpace = prefix.lastIndexOf(' ');
    const shortTitle = (lastSpace > available / 2 ? prefix.slice(0, lastSpace) : prefix).trimEnd();
    const candidate = isHome ? `${SITE_NAME} | ${shortTitle}...` : `${shortTitle}... | ${SITE_NAME}`;
    if (escapedLength(candidate) <= MAX_TITLE_LENGTH) return candidate;
  }
  return SITE_NAME;
};
