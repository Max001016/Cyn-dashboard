/* Cyn's offline brain: remembers what you tell it and answers from it.
   No network, no API key. Pure functions, so it can be tested outside the browser. */
(function (root) {
  const STOPWORDS = new Set((
    'a an and any are at be been by can could cyn did do does for from had has have hey how i in is it ' +
    'its jarvis know me my of on or please remember should tell that the their them there these this to ' +
    'was we were what whats when where which who whose why will with would you your about s'
  ).split(' '));

  const PREFIX = '^(?:(?:please|can you|could you|hey|jarvis|cyn)[,\\s]+)*';
  const command = (pattern) => new RegExp(PREFIX + pattern, 'i');

  const tidy = (text) => (text || '').replace(/[\u2018\u2019]/g, "'").trim();
  const stem = (word) => (word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word);

  function keywords(text) {
    const words = tidy(text).toLowerCase().replace(/'s\b/g, '').replace(/'/g, '').match(/[\p{L}\p{N}]+/gu) || [];
    return [...new Set(words.filter((w) => !STOPWORDS.has(w)).map(stem))];
  }

  /* What is this message asking the memory to do? null means "not a memory command". */
  function parseMemoryCommand(rawText) {
    const text = tidy(rawText).replace(/[.!?]+$/, '');
    let m;
    if (command("(?:what do you (?:remember|know)|what have i told you|(?:show|list)(?: me)? (?:my |your )?memor(?:y|ies))(?: about me)?$").test(text)) {
      return { type: 'list' };
    }
    if ((m = text.match(command("(?:what do you (?:remember|know) about|do you remember)\\s+(.+)$")))) {
      return { type: 'recall', text: m[1] };
    }
    if ((m = text.match(command("(?:remember|don'?t forget)\\s+to\\s+(.+)$")))) {
      return { type: 'task', text: m[1] };
    }
    if ((m = text.match(command("(?:remember|don'?t forget)(?:\\s+that)?[:,]?\\s+(.+)$")))) {
      return { type: 'remember', text: m[1] };
    }
    if ((m = text.match(command("forget(?:\\s+(?:that|about))?\\s+(.+)$")))) {
      return { type: 'forget', text: m[1] };
    }
    return null;
  }

  /* Best matches first. minCoverage is the share of the question's keywords an entry must contain. */
  function search(question, entries, minCoverage = 0.5) {
    const wanted = keywords(question);
    if (!wanted.length) return [];
    return entries
      .map((entry) => {
        const have = new Set(keywords(entry.text));
        return { entry, score: wanted.filter((w) => have.has(w)).length / wanted.length };
      })
      .filter((hit) => hit.score > 0 && hit.score >= minCoverage)
      .sort((a, b) => b.score - a.score);
  }

  /* Only the entries tied for the best score, so weaker matches don't pad the answer. */
  function bestMatches(question, entries, minCoverage) {
    const hits = search(question, entries, minCoverage);
    return hits.filter((hit) => hit.score === hits[0].score).map((hit) => hit.entry);
  }

  const api = { keywords, parseMemoryCommand, bestMatches };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CynBrain = api;
})(typeof self !== 'undefined' ? self : this);
