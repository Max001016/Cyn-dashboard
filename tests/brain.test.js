// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseMemoryCommand, bestMatches } = require('../js/brain.js');

const facts = ['my belt test is on June 5', 'my knee brace is in the blue bag', "my sister's birthday is March 3"]
  .map((text) => ({ text }));
const found = (q, min) => bestMatches(q, facts, min).map((f) => f.text);

test('understands memory commands', () => {
  const cases = [
    ['Remember that my belt test is June 5.', 'remember', 'my belt test is June 5'],
    ['hey cyn, remember my size is 42', 'remember', 'my size is 42'],
    ['remember to buy milk', 'task', 'buy milk'],
    ['Don\u2019t forget to stretch', 'task', 'stretch'],
    ['forget my belt test', 'forget', 'my belt test'],
    ['what do you know about my sister?', 'recall', 'my sister'],
    ['what do you remember?', 'list', undefined],
    ['what do you know about me?', 'list', undefined]
  ];
  for (const [input, type, text] of cases) {
    const got = parseMemoryCommand(input);
    assert.equal(got?.type, type, input);
    assert.equal(got.text, text, input);
  }
});

test('leaves ordinary messages alone', () => {
  for (const t of ['what time is it', 'add milk to my tasks', 'I forget things', '12 x 4']) {
    assert.equal(parseMemoryCommand(t), null, t);
  }
});

test('recalls the right fact', () => {
  assert.deepEqual(found('when is my belt test?'), [facts[0].text]);
  assert.deepEqual(found('where did I put my knee brace'), [facts[1].text]);
  assert.deepEqual(found("when's my sister's birthday"), [facts[2].text]);
});

test('admits it does not know', () => {
  assert.deepEqual(found('what is the capital of France'), []);
  assert.deepEqual(found('what is it'), []);
  assert.deepEqual(found('how do I wash a karate belt', 1), []);
});
