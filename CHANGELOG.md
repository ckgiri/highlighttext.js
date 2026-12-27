# Changelog

## 1.0.0 (2026-12-27)

First release.

- `highlightText(element).find(search)` highlights words, phrases, lists of words and regular expressions, without changing the HTML.
- `next()`, `previous()` and `goTo(index)` go to a match and scroll to it.
- Finds words across formatting, with or without accents, in any case, and as whole words if you like.
- Searches again when the content changes, and keeps the current match.
- Works with a strict Content Security Policy, in shadow roots and in several places at once.
