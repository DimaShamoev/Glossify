// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { isIgnored } from '../../src/lib/hover/detector';
import { wordsAtOffset } from '../../src/lib/hover/words';

const english = new Intl.Segmenter('en', { granularity: 'word' });
const words = (text: string, offset: number): string[] =>
  wordsAtOffset(text, offset, english).map((span) => span.word);

describe('wordsAtOffset', () => {
  const text = "The quick fox isn't here, 42 times.";

  it('finds the word under the caret with its position', () => {
    expect(wordsAtOffset(text, 6, english)).toEqual([{ word: 'quick', start: 4, end: 9 }]);
  });

  it('also considers the word just before the caret', () => {
    expect(words(text, 9)).toEqual(['quick']);
  });

  it('keeps contractions together and drops punctuation and numbers', () => {
    expect(words(text, 16)).toEqual(["isn't"]);
    expect(words(text, 27)).toEqual([]);
    expect(words('a , b', 2)).toEqual([]);
  });

  it('segments languages without spaces', () => {
    const japanese = new Intl.Segmenter('ja', { granularity: 'word' });
    expect(wordsAtOffset('私は学生です', 2, japanese)[0]?.word).toBe('学生');
  });

  it('reports offsets in the full text of a long node', () => {
    const long = `${'word '.repeat(200)}target ${'word '.repeat(200)}`;
    expect(wordsAtOffset(long, 1002, english)[0]).toEqual({
      word: 'target',
      start: 1000,
      end: 1006,
    });
  });

  it('copes with out-of-range offsets and overlong runs', () => {
    expect(words('', 0)).toEqual([]);
    expect(words('a'.repeat(100), 10)).toEqual([]);
  });
});

describe('isIgnored', () => {
  it.each([
    '<textarea>text</textarea>',
    '<pre><span>text</span></pre>',
    '<code>text</code>',
    '<div contenteditable>text</div>',
    '<div contenteditable="true"><b>text</b></div>',
    '<div role="textbox">text</div>',
  ])('ignores %s', (html) => {
    document.body.innerHTML = html;
    let node: Node = document.body;
    while (node.firstChild) node = node.firstChild;
    expect(isIgnored(node)).toBe(true);
  });

  it('accepts ordinary text', () => {
    document.body.innerHTML = '<p contenteditable="false">text</p>';
    expect(isIgnored(document.querySelector('p')?.firstChild ?? document.body)).toBe(false);
  });
});
