<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ckgiri/highlighttext.js/main/assets/logo-dark.svg">
  <img src="https://raw.githubusercontent.com/ckgiri/highlighttext.js/main/assets/logo.svg" alt="highlighttext.js logo" width="96" height="96">
</picture>

# highlighttext.js

### Highlight search words without changing the HTML

Next and previous match, like the browser's own search.<br>
Safe with React, Vue and editors. Zero dependencies, 3.9 kB.

[![npm version](https://img.shields.io/npm/v/highlighttext.js?color=cb3837&logo=npm)](https://www.npmjs.com/package/highlighttext.js)
[![CI](https://github.com/ckgiri/highlighttext.js/actions/workflows/ci.yml/badge.svg)](https://github.com/ckgiri/highlighttext.js/actions/workflows/ci.yml)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**[Try the demo](https://ckgiri.github.io/highlighttext.js/)** · [Quick start](#-quick-start) · [Search box](#-a-search-box) · [Colors](#-colors) · [Options](#-options) · [From mark.js](#-moving-from-markjs) · [FAQ](#-faq)

</div>

---

## 🚀 Quick start

```sh
npm install highlighttext.js
```

```js
import { highlightText } from 'highlighttext.js';

const highlighter = highlightText('#article');

highlighter.find('coffee'); // highlights all matches and returns their number
highlighter.next(); // goes to the first match and scrolls to it
highlighter.clear();
```

Without a bundler:

```html
<script type="module">
  import { highlightText } from 'https://cdn.jsdelivr.net/npm/highlighttext.js@1/dist/index.js';

  highlightText('#article').find('coffee');
</script>
```

## 🔍 A search box

```js
const highlighter = highlightText('#article', {
  onChange: ({ current, count }) => {
    status.textContent = count ? `${current + 1} of ${count}` : 'No matches';
  },
});

input.oninput = () => highlighter.find(input.value);
input.onkeydown = (event) => {
  if (event.key === 'Enter') event.shiftKey ? highlighter.previous() : highlighter.next();
};
```

Give the status element `role="status"`, so that screen readers read it out.

## 🔎 Details it takes care of

- **No changes to the HTML:** it uses the [CSS Custom Highlight API](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API) instead of `<mark>` elements. Frameworks and text editors do not notice it.
- **Words with formatting:** `world` is found in `wo<b>rld</b>`, but not across two paragraphs.
- **Accents:** `cafe` finds `café`, and the other way round.
- **White space:** `new york` is found when there is a line break in the HTML between the words.
- **Changing content:** new text is searched too, and the current match stays the current one.
- **Hidden text:** it is not counted, so `next()` never goes to something nobody can see.
- **Scrolling areas:** `next()` also scrolls inside boxes that have their own scroll bar.
- **Strict Content Security Policy:** no `unsafe-inline` and no nonce needed.

## 🎨 Colors

Matches are yellow and the current one is orange. Your own CSS wins:

```css
::highlight(highlighttext) {
  background-color: gold;
  color: black;
}
::highlight(highlighttext-current) {
  background-color: hotpink;
  color: black;
}
```

Browsers allow only colors, text decoration and text shadow here. For a second set of colors on the same page, use the option `name: 'errors'` and `::highlight(errors)`.

## ⚙️ Options

`highlightText(element, options)`, with an element or a CSS selector

| Option         | Default           | Meaning                                                                  |
| -------------- | ----------------- | ------------------------------------------------------------------------ |
| `matchCase`    | `false`           | `Art` does not find `art`                                                |
| `matchAccents` | `false`           | `cafe` does not find `café`                                              |
| `wholeWords`   | `false`           | `art` does not find `party`                                              |
| `ignore`       |                   | A CSS selector for parts that are not searched                           |
| `live`         | `true`            | Search again when the content changes                                    |
| `name`         | `'highlighttext'` | The name for `::highlight()` in the CSS                                  |
| `onChange`     |                   | Called with the highlighter when the number or the current match changes |

It returns:

| Name                   | Meaning                                                                       |
| ---------------------- | ----------------------------------------------------------------------------- |
| `find(search)`         | Highlights a word or phrase, a list of them, or a regular expression          |
| `next()`, `previous()` | Goes to another match and scrolls to it. After the last one comes the first   |
| `goTo(index)`          | Goes to the match with this number, from 0 on                                 |
| `refresh()`            | Searches again, for example after a CSS class has shown or hidden something   |
| `clear()`              | Removes the highlights and stops watching the content                         |
| `count`                | Number of matches                                                             |
| `current`              | Number of the current match, from 0 on, or -1                                 |
| `ranges`               | A [`Range`](https://developer.mozilla.org/en-US/docs/Web/API/Range) per match |

`find('two words')` looks for the phrase. For single words, use `find(value.split(/\s+/))`. The three `match` and `wholeWords` options do not apply to regular expressions.

## 🧩 Frameworks

### React

```jsx
useEffect(() => {
  const highlighter = highlightText(ref.current);
  highlighter.find(query);
  return () => highlighter.clear();
}, [query]);
```

### Vue

```js
watchEffect(
  (onCleanup) => {
    const highlighter = highlightText(article.value);
    highlighter.find(query.value);
    onCleanup(() => highlighter.clear());
  },
  { flush: 'post' },
);
```

## 🔁 Moving from mark.js

| mark.js                                     | highlighttext.js                                        |
| ------------------------------------------- | ------------------------------------------------------- |
| `new Mark('.article')`                      | `highlightText('.article')`, for one element            |
| `mark('two words')`                         | `find(['two', 'words'])`                                |
| `mark(text, { separateWordSearch: false })` | `find(text)`                                            |
| `markRegExp(/\d+/)`                         | `find(/\d+/)`                                           |
| `unmark()`                                  | `clear()`. `find` replaces the old highlights by itself |
| `diacritics: false`                         | `matchAccents: true`                                    |
| `accuracy: 'exactly'`                       | `wholeWords: true`                                      |
| `exclude: ['.ad']`                          | `ignore: '.ad'`                                         |
| `mark { … }` in the CSS                     | `::highlight(highlighttext) { … }`                      |

There are no `<mark>` elements, so padding, rounded corners and click handlers on matches are not possible. Stay with mark.js if you need them.

## ❓ FAQ

<details>
<summary><b>Which browsers does it support?</b></summary>

Chrome and Edge 105, Safari 17.2, Firefox 140 and newer. In older browsers nothing is highlighted, but `count`, `next()` and `previous()` work.

</details>

<details>
<summary><b>Do screen readers announce the highlights?</b></summary>

No. They are only visual. Show the number of matches in an element with `role="status"`, as in the search box above.

</details>

<details>
<summary><b>Can it search in text fields?</b></summary>

Not in `<input>` and `<textarea>`, because browsers do not let a page highlight there. Elements with `contenteditable` work, and the highlights never end up in the edited text.

</details>

<details>
<summary><b>What about web components and frames?</b></summary>

The content of a shadow root is not searched from outside. Pass an element inside it to `highlightText`. The same goes for a frame from your own site.

</details>

<details>
<summary><b>Is it fast enough for long pages?</b></summary>

A page with 5,000 paragraphs and 5,000 matches took 0.2 to 0.3 seconds in Chromium in our tests. Other browsers and slower devices can take longer. For such pages, wait until the user stops typing before you call `find`.

</details>

## 🤝 Contributing

Words that are not found, or found where they should not be, are the most useful reports. See [CONTRIBUTING.md](CONTRIBUTING.md).

## 💖 Sponsors

highlighttext.js is free and MIT-licensed. If it helps you, please consider [sponsoring](https://github.com/sponsors/ckgiri).

## 📄 License

[MIT](LICENSE)
