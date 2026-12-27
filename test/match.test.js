import assert from 'node:assert/strict';
import { test } from 'node:test';
import { highlightText } from '../dist/index.js';
import { matcher } from '../dist/match.js';

/** The matched parts of the text. */
const find = (search, text, options) => matcher(search, options)(text).map(([start, end]) => text.slice(start, end));

test('finds words in any case', () => {
  assert.deepEqual(find('Art', 'art, ART and party'), ['art', 'ART', 'art']);
  assert.deepEqual(find('Art', 'art, ART and Art', { matchCase: true }), ['Art']);
  assert.deepEqual(matcher('b')('abcb'), [
    [1, 2],
    [3, 4],
  ]);
});

test('finds words with and without accents', () => {
  assert.deepEqual(find('cafe', 'Café, CAFÉ, cafe, Cafe\u0301!'), ['Café', 'CAFÉ', 'cafe', 'Cafe\u0301']);
  assert.deepEqual(find('café', 'Café cafe cafe\u0301', { matchAccents: true }), ['Café', 'cafe\u0301']);
  assert.deepEqual(find('istanbul', 'İstanbul'), ['İstanbul']);
  assert.deepEqual(find('елка', 'Ёлка'), ['Ёлка']);
});

test('keeps letters of other scripts apart', () => {
  assert.deepEqual(find('か', 'がか'), ['か']);
  assert.deepEqual(find('が', 'か\u3099'), ['か\u3099']);
  assert.deepEqual(find('하', '한하'), ['하']);
  assert.deepEqual(find('की', 'का की'), ['की']);
});

test('positions stay right after letters that change their length', () => {
  assert.deepEqual(find('x', 'İİ é e\u0301 😀 x'), ['x']);
  assert.deepEqual(find('😀', 'é 😀!'), ['😀']);
});

test('ignores soft hyphens and differences in white space', () => {
  assert.deepEqual(find('highlight', 'high\u00adlight'), ['high\u00adlight']);
  assert.deepEqual(find(' new  york ', 'New\n    York, new\u00a0york'), ['New\n    York', 'new\u00a0york']);
});

test('finds whole words', () => {
  assert.deepEqual(find('art', 'art party art_1 "art" éart', { wholeWords: true }), ['art', 'art']);
  assert.deepEqual(find('c++', 'c++ and c+++', { wholeWords: true }), ['c++', 'c++']);
});

test('finds several words, the longest first', () => {
  assert.deepEqual(find(['car', 'cart', ''], 'cart car'), ['cart', 'car']);
});

test('treats special characters as text', () => {
  const special = 'a\\b^c$d.e*f+g?h(i)j[k]l{m}n|o/p-q&r#s';
  assert.deepEqual(find(special, `x${special}x`), [special]);
  assert.deepEqual(find('a.c', 'abc'), []);
});

test('takes regular expressions as they are', () => {
  assert.deepEqual(find(/\d+/, 'a 12 b 345'), ['12', '345']);
  assert.deepEqual(find(/A/y, 'bAA'), ['A', 'A']);
  assert.deepEqual(find(/x*/, 'axx'), ['xx']);
});

test('has nothing to search for', () => {
  for (const search of ['', '  ', '\u00ad', [], ['', ' ']]) assert.equal(matcher(search), undefined);
});

test('can be imported without a page', () => {
  assert.equal(typeof highlightText, 'function');
});
