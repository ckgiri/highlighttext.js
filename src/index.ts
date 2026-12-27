import { matcher, type MatchOptions, type Search } from './match.js';

export type { MatchOptions, Search };

export interface Options extends MatchOptions {
  /** A CSS selector for parts that are not searched. */
  ignore?: string;
  /** Search again when the content changes. Default: true. */
  live?: boolean;
  /** Name for `::highlight(name)` in the CSS. Default: "highlighttext". */
  name?: string;
  /** Called when the number of matches or the current match has changed. */
  onChange?: (highlighter: Highlighter) => void;
}

export interface Highlighter {
  /** Highlights all matches, instead of those of the last search, and returns their number. */
  find(search: Search): number;
  /** Goes to the next match and scrolls to it. After the last one comes the first. */
  next(): void;
  /** Goes to the previous match and scrolls to it. */
  previous(): void;
  /** Goes to the match with this number, from 0 on. */
  goTo(index: number): void;
  /** Searches again, for example after CSS has shown or hidden something. */
  refresh(): void;
  /** Removes the highlights and stops watching the content. */
  clear(): void;
  /** Number of matches. */
  readonly count: number;
  /** Number of the current match, from 0 on, or -1. */
  readonly current: number;
  /** Where the matches are. */
  readonly ranges: readonly Range[];
}

/** Text that belongs together, such as a paragraph with bold words and links in it. */
interface Block {
  text: string;
  nodes: Text[];
  /** Where each node starts in the text. */
  starts: number[];
}

type View = Window & typeof globalThis;

const SKIP = 'script, style, noscript, template, textarea, select, iframe, object, video, audio, canvas';
const styled = new WeakMap<Node, Set<string>>();

/** Highlights text in an element without changing its HTML. */
export function highlightText(target: Element | string, options: Options = {}): Highlighter {
  const { ignore, live = true, name = 'highlighttext', onChange } = options;
  if (!/^[a-z_][\w-]*$/i.test(name)) throw new TypeError(`highlighttext.js: "${name}" is not a valid name`);
  const element = typeof target === 'string' ? document.querySelector(target)! : target;
  if (!element) throw new Error(`highlighttext.js: no element found for "${String(target)}"`);
  const skip = ignore ? `${SKIP}, ${ignore}` : SKIP;

  let matches: ReturnType<typeof matcher>;
  let ranges: Range[] = [];
  let current = -1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let observer: MutationObserver | undefined;

  function view(): View {
    return element.ownerDocument.defaultView ?? window;
  }

  function search(): Range[] {
    if (!matches) return [];
    const found: Range[] = [];
    for (const { text, nodes, starts } of blocks(element, skip, view())) {
      let node = 0;
      for (const [start, end] of matches(text)) {
        const range = element.ownerDocument.createRange();
        while (starts[node + 1]! <= start) node++;
        range.setStart(nodes[node]!, start - starts[node]!);
        // The end belongs to the node of the last letter.
        while (starts[node + 1]! < end) node++;
        range.setEnd(nodes[node]!, end - starts[node]!);
        found.push(range);
      }
    }
    return found;
  }

  function show(next: Range[], index: number): void {
    const all = highlight(view(), name, 0);
    const one = highlight(view(), `${name}-current`, 1);
    if (next !== ranges) {
      for (const range of ranges) all?.delete(range);
      for (const range of next) all?.add(range);
    }
    const old = ranges[current];
    if (old) one?.delete(old);
    const match = next[index];
    if (match) one?.add(match);
    const changed = next.length !== ranges.length || index !== current;
    ranges = next;
    current = index;
    if (changed) onChange?.(highlighter);
  }

  function refresh(): void {
    clearTimeout(timer);
    timer = undefined;
    const old = ranges[current];
    const next = search();
    if (next.length) addStyles(element, name, view());
    // Stay at the same match if it is still there, and otherwise at the same number.
    const same = old
      ? next.findIndex((range) => range.startContainer === old.startContainer && range.startOffset === old.startOffset)
      : -1;
    show(next, same >= 0 ? same : Math.min(current, next.length - 1));
  }

  function watch(): void {
    if (!live || observer) return;
    observer = new (view().MutationObserver)(() => {
      timer ??= setTimeout(refresh, 50);
    });
    observer.observe(element, {
      subtree: true,
      childList: true,
      characterData: true,
      attributeFilter: ['hidden', 'open'],
    });
  }

  function clear(): void {
    clearTimeout(timer);
    timer = undefined;
    observer?.disconnect();
    observer = undefined;
    matches = undefined;
    show([], -1);
  }

  function goTo(index: number): void {
    // The content may have changed a moment ago.
    if (timer !== undefined) refresh();
    if (!ranges[index]) return;
    show(ranges, index);
    scrollTo(ranges[index], view());
  }

  const highlighter: Highlighter = {
    find(value) {
      matches = matcher(value, options);
      if (!matches) {
        clear();
        return 0;
      }
      clearTimeout(timer);
      timer = undefined;
      watch();
      const next = search();
      if (next.length) addStyles(element, name, view());
      show(next, -1);
      return ranges.length;
    },
    next: () => goTo(current + 1 < ranges.length ? current + 1 : 0),
    previous: () => goTo(current > 0 ? current - 1 : ranges.length - 1),
    goTo,
    refresh,
    clear,
    get count() {
      return ranges.length;
    },
    get current() {
      return current;
    },
    get ranges() {
      return ranges;
    },
  };
  return highlighter;
}

/** Collects the visible text. */
function blocks(element: Element, skip: string, view: View): Block[] {
  const all: Block[] = [];
  let block: Block | undefined;

  function visit(parent: Element): void {
    if (parent.matches(skip)) {
      block = undefined;
      return;
    }
    const style = view.getComputedStyle(parent);
    if (style.display === 'none') return;
    const inline = /^(?:inline|contents|ruby.*)$/.test(style.display);
    if (!inline) block = undefined;
    // Content that is skipped by the browser, such as hidden="until-found".
    if (style.contentVisibility !== 'hidden') {
      const visible = style.visibility === 'visible';
      const closed = parent.localName === 'details' && !parent.hasAttribute('open');
      const summary = closed && parent.querySelector(':scope > summary');
      for (const node of parent.childNodes) {
        if (closed && node !== summary) continue;
        if (node.nodeType === 3) {
          if (!visible) continue;
          if (!block) all.push((block = { text: '', nodes: [], starts: [] }));
          block.nodes.push(node as Text);
          block.starts.push(block.text.length);
          block.text += (node as Text).data;
        } else if (node.nodeType === 1) {
          if ((node as Element).localName === 'br') block = undefined;
          else visit(node as Element);
        }
      }
    }
    if (!inline) block = undefined;
  }

  visit(element);
  return all;
}

/** The highlight with this name, which all highlighters on the page share. Undefined in old browsers. */
function highlight(view: View, name: string, priority: number): Highlight | undefined {
  const registry = view.CSS?.highlights;
  if (!registry) return undefined;
  let entry = registry.get(name);
  if (!entry) {
    entry = new view.Highlight();
    entry.priority = priority;
    registry.set(name, entry);
  }
  return entry;
}

/** Adds the default colors. They are in a layer, so that every rule of the page wins over them. */
function addStyles(element: Element, name: string, view: View): void {
  const top = element.getRootNode();
  const root = ('adoptedStyleSheets' in top ? top : element.ownerDocument) as Document | ShadowRoot;
  const names = styled.get(root) ?? new Set();
  if (names.has(name) || !root.adoptedStyleSheets) return;
  styled.set(root, names.add(name));
  // A strict Content Security Policy refuses <style> elements, and allows this.
  const sheet = new view.CSSStyleSheet();
  sheet.replaceSync(`@layer highlighttext {
    ::highlight(${name}) { background-color: #fde047; color: #000 }
    ::highlight(${name}-current) { background-color: #f97316; color: #000 }
  }`);
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}

/** Scrolls every scrolling area around the match, and then the page, unless the match is visible already. */
function scrollTo(range: Range, view: View): void {
  const behavior = 'instant';
  const start = range.startContainer.parentElement;
  const page = view.document.scrollingElement;
  for (let area: Element | null = start; area && area !== page; area = parentOf(area)) {
    if (area === view.document.body) continue;
    const { overflowX, overflowY } = view.getComputedStyle(area);
    const text = range.getBoundingClientRect();
    const box = area.getBoundingClientRect();
    area.scrollBy({
      top: /auto|scroll/.test(overflowY) ? distance(text.top, text.bottom, box.top, box.bottom, 0) : 0,
      left: /auto|scroll/.test(overflowX) ? distance(text.left, text.right, box.left, box.right, 0) : 0,
      behavior,
    });
  }
  const text = range.getBoundingClientRect();
  view.scrollBy({
    // The upper and lower part of the window may be covered by a fixed header or footer.
    top: distance(text.top, text.bottom, 0, view.innerHeight, view.innerHeight * 0.15),
    left: distance(text.left, text.right, 0, view.innerWidth, 0),
    behavior,
  });
}

function parentOf(element: Element): Element | null {
  return element.parentElement ?? (element.getRootNode() as Partial<ShadowRoot>).host ?? null;
}

/** How far to scroll so that the text is in the middle. 0 if it is inside already. */
function distance(start: number, end: number, from: number, to: number, margin: number): number {
  return start >= from + margin && end <= to - margin ? 0 : (start + end - from - to) / 2;
}
