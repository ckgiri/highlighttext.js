// Tests highlighting in Chromium, Firefox and WebKit, on a page with a strict Content Security Policy.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium, firefox, webkit } from 'playwright-core';

const PAGE = `<!doctype html><html lang="en"><title>Test</title><script type="module" src="/test.js"></script>
<link rel="stylesheet" href="/page.css"><main id="main"></main>`;
const CSS = `.flat { margin: 0 } body { margin: 0; font: 20px/30px monospace } .none { display: none } .hidden { visibility: hidden }
.box { height: 100px; overflow: auto } .far { height: 3000px } ::highlight(own) { background-color: rgb(0, 0, 255) }`;
const TEST = `import { highlightText } from './index.js'; window.highlightText = highlightText;`;

const server = createServer(async ({ url }, response) => {
  response.setHeader('Content-Security-Policy', "default-src 'self'; require-trusted-types-for 'script'");
  const send = (type, body) => response.setHeader('Content-Type', type).end(body);
  if (url === '/') send('text/html', PAGE);
  else if (url === '/page.css') send('text/css', CSS);
  else if (url === '/test.js') send('text/javascript', TEST);
  else if (/^\/(index|match)\.js$/.test(url))
    send('text/javascript', await readFile(new URL(`../dist${url}`, import.meta.url)));
  else send('text/plain', '');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${server.address().port}/`;

async function check(type) {
  const browser = await type.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 600, height: 400 } });
    const problems = [];
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
    page.on('pageerror', (error) => problems.push(String(error)));
    await page.goto(address);
    await page.waitForFunction(() => window.highlightText);

    /** Puts HTML into the page and returns what a search finds. */
    const find = (html, search, options) =>
      page.evaluate(
        ([source, value, rest]) => {
          window.last?.clear();
          const main = document.querySelector('#main');
          // The page forbids innerHTML with strings.
          main.replaceChildren(...new DOMParser().parseFromString(window.html(source), 'text/html').body.childNodes);
          const before = main.outerHTML;
          window.last = window.highlightText(main, rest);
          window.last.find(value);
          if (main.outerHTML !== before) throw new Error('the HTML has changed');
          return window.last.ranges.map(String);
        },
        [html, search, options],
      );
    await page.evaluate(() => {
      const policy = window.trustedTypes?.createPolicy('test', { createHTML: (source) => source });
      window.html = (source) => policy?.createHTML(source) ?? source;
    });

    // Which text belongs together.
    assert.deepEqual(await find('<p>A <b>wo</b>r<i>ld</i> of words</p>', 'world'), ['world']);
    assert.deepEqual(await find('<p>one</p><p>two</p>one<br>two <div>x</div>', 'onetwo'), []);
    assert.deepEqual(await find('<table><tr><td>a</td><td>b</td></tr></table>', 'ab'), []);
    assert.deepEqual(await find('<p>new\n   <a href="#">York</a></p>', 'new york'), ['new\n   York']);
    assert.deepEqual(await find('a<div>b</div>b', 'ab'), []);

    // What is not visible, or no text.
    const hidden = `<p class="none">word</p><p class="hidden">word</p><script type="x">word</script><textarea>word</textarea>
      <p hidden>word</p><div hidden="until-found">word</div><details><summary>word 1</summary>word</details>
      <details open><summary>word 2</summary>word 3</details><p class="skip">word</p><p>word 4</p>`;
    assert.deepEqual(await find(hidden, /word \d/, { ignore: '.skip' }), ['word 1', 'word 2', 'word 3', 'word 4']);
    assert.equal((await find(hidden, 'word', { ignore: '.skip' })).length, 4);

    // Painted, and the colors of the page win.
    const colors = async () => {
      const before = problems.length;
      const image = await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 30 } });
      // In WebKit, taking a screenshot adds a stylesheet that the policy refuses.
      problems.splice(before);
      return colorsOf(browser, image);
    };
    /** Browsers paint a moment later, so this looks several times. */
    const painted = async (name, yes, no = []) => {
      let found;
      for (let attempt = 0; attempt < 10; attempt++) {
        found = await colors();
        if (yes.every((color) => found.has(color)) && !no.some((color) => found.has(color))) return;
        await page.waitForTimeout(100);
      }
      assert.fail(`${name}: ${[...found].slice(0, 12).join(' | ')}`);
    };
    const [yellow, orange, blue] = ['253,224,71', '249,115,22', '0,0,255'];
    await painted('nothing', [], [yellow, orange]);
    await find('<p class="flat">word word</p>', 'word');
    await painted('yellow', [yellow], [orange]);
    await page.evaluate(() => window.last.next());
    await painted('orange', [yellow, orange]);
    await page.evaluate(() => window.last.clear());
    await painted('cleared', [], [yellow, orange]);
    await find('<p class="flat">word word</p>', 'word', { name: 'own' });
    await painted('own color', [blue], [yellow]);

    // Next and previous, with scrolling inside and outside.
    await find(
      '<p>word</p><div class="box"><p class="far">x</p><p>word</p></div><p class="far"></p><p>word</p>',
      'word',
    );
    const steps = await page.evaluate(() => {
      const { last } = window;
      const seen = [];
      for (const step of ['next', 'next', 'next', 'next', 'previous']) {
        last[step]();
        const { top, bottom } = last.ranges[last.current].getBoundingClientRect();
        const box = document.querySelector('.box').getBoundingClientRect();
        const inside = last.current !== 1 || (top >= box.top && bottom <= box.bottom);
        seen.push([last.current, inside && top >= 0 && bottom <= innerHeight]);
      }
      last.goTo(9);
      return [...seen, last.current];
    });
    assert.deepEqual(steps, [[0, true], [1, true], [2, true], [0, true], [2, true], 2]);

    // Follows changes, and keeps the current match.
    await find('<p id="a">word</p><p id="b">word</p>', 'word');
    const live = await page.evaluate(async () => {
      const main = document.querySelector('#main');
      const wait = () => new Promise((resolve) => setTimeout(resolve, 150));
      const changes = [];
      window.last.clear();
      const last = window.highlightText('#main', { onChange: (h) => changes.push([h.count, h.current]) });
      last.find('word');
      last.goTo(1);
      main.prepend('word ');
      await wait();
      const kept = last.ranges[last.current].startContainer.parentElement.id;
      document.querySelector('#b').remove();
      await wait();
      last.find('');
      main.append(' word');
      await wait();
      return { changes, kept, count: last.count };
    });
    assert.deepEqual(live, {
      changes: [
        [2, -1],
        [2, 1],
        [3, 2],
        [2, 1],
        [0, -1],
      ],
      kept: 'b',
      count: 0,
    });

    // Two highlighters, one of them in a shadow root.
    const two = await page.evaluate(() => {
      const main = document.querySelector('#main');
      main.replaceChildren('word');
      const host = document.createElement('div');
      main.append(host);
      const root = host.attachShadow({ mode: 'open' });
      const text = document.createElement('p');
      text.append('word word');
      root.append(text);
      const outer = window.highlightText(main);
      const inner = window.highlightText(text);
      const found = [outer.find('word'), inner.find('word'), CSS.highlights.get('highlighttext').size];
      inner.next();
      outer.clear();
      found.push(CSS.highlights.get('highlighttext').size, root.adoptedStyleSheets.length);
      inner.clear();
      return [...found, CSS.highlights.get('highlighttext').size];
    });
    assert.deepEqual(two, [1, 2, 3, 2, 1, 0]);

    // Clear messages.
    const errors = await page.evaluate(() =>
      [['#nothing'], ['#main', { name: 'a b' }]].map((values) => {
        try {
          window.highlightText(...values);
        } catch (error) {
          return error.message;
        }
      }),
    );
    assert.match(errors[0], /no element found for "#nothing"/);
    assert.match(errors[1], /"a b" is not a valid name/);

    // A long page.
    const time = await page.evaluate(() => {
      const main = document.querySelector('#main');
      main.replaceChildren(
        ...Array.from({ length: 5000 }, () => {
          const p = document.createElement('p');
          p.append('Some words and a café, then ', Object.assign(document.createElement('b'), { textContent: 'more' }));
          return p;
        }),
      );
      main.getBoundingClientRect();
      const start = performance.now();
      const count = window.highlightText(main).find('cafe');
      return [count, Math.round(performance.now() - start)];
    });
    assert.equal(time[0], 5000);
    assert.deepEqual(problems, []);
    console.log(`${type.name()} ${browser.version()}: ok, 5,000 matches in ${time[1]} ms`);
  } finally {
    await browser.close();
  }
}

/** All colors in a PNG file. */
async function colorsOf(browser, image) {
  const page = await browser.newPage();
  const colors = await page.evaluate(async (data) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${data}`;
    await picture.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: picture.width, height: picture.height });
    const context = canvas.getContext('2d');
    context.drawImage(picture, 0, 0);
    const pixels = context.getImageData(0, 0, picture.width, picture.height).data;
    const found = new Set();
    for (let i = 0; i < pixels.length; i += 4) found.add(pixels.slice(i, i + 3).join());
    return [...found];
  }, image.toString('base64'));
  await page.close();
  return new Set(colors);
}

const results = await Promise.allSettled([chromium, firefox, webkit].map(check));
server.close();
for (const { reason } of results) if (reason) console.error(String(reason.stack ?? reason).slice(0, 1500));
process.exitCode = results.some(({ status }) => status === 'rejected') ? 1 : 0;
