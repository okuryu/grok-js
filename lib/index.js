const fs = require('fs');
const { readFile, readdir } = require('fs').promises;
const debug = require('debug')('grok-js');
const path = require('path');
const { toRegExp } = require('oniguruma-to-es');
const { fromPromise } = require('universalify');

const toRegExpOptions = { rules: { captureGroup: true } };

function GrokPattern (expression, id) {
  const t = this;

  t.id = id;
  t.expression = expression;
  t.fields = [null]; // add a dummy entry at the beginning to swallow the fully captured expression
  t.resolved = null;
  t.regex = null;

  const compile = () => {
    if (!t.regexp) {
      t.regexp = toRegExp(t.resolved, toRegExpOptions);
    }
    return t.regexp;
  };

  const toResult = match => {
    const r = {};

    match.forEach((item, index) => {
      const field = t.fields[index];

      if (field && item) {
        r[field] = item;
      }
    });

    return r;
  };

  t.parseSync = str => {
    const regexp = compile();

    // sticky regexes (e.g. from a leading \G) resume from lastIndex, so reset it for each independent input
    regexp.lastIndex = 0;

    const match = regexp.exec(str);

    return match ? toResult(match) : null;
  };
}

const subPatternsRegex = /%\{[A-Z0-9_]+(?::[A-Za-z0-9_]+)?(?::[A-Za-z]+)?\}/g; // %{subPattern} or %{subPattern:fieldName}
const nestedFieldNamesRegex = /(\(\?<([A-Za-z0-9_]+)>)|\(\?:|\(\?>|\(\?!|\(\?<!|\(|\\\(|\\\)|\)|\[|\\\[|\\\]|\]/g;

function GrokCollection () {
  const t = this;
  const patterns = new Map();
  const resolvePattern = pattern => {
    pattern = resolveSubPatterns(pattern);
    pattern = resolveFieldNames(pattern);

    return pattern;
  };

  // detect references to other patterns
  // TODO: support automatic type conversion (e.g., "%{NUMBER:duration:float}"; see: https://www.elastic.co/guide/en/logstash/current/plugins-filters-grok.html)
  const resolveSubPatterns = pattern => {
    if (!pattern) {
      return;
    }

    let expression = pattern.expression;
    const subPatterns = expression.match(subPatternsRegex) || [];

    subPatterns.forEach(matched => {
      // matched is: %{subPatternName} or %{subPatternName:fieldName}
      let subPatternName = matched.substr(2, matched.length - 3);
      const elements = subPatternName.split(':');

      subPatternName = elements[0];

      const fieldName = elements[1];
      const subPattern = patterns.get(subPatternName);

      if (!subPattern) {
        debug('Error: pattern "' + subPatternName + '" not found!');
        return;
      }

      if (!subPattern.resolved) {
        resolvePattern(subPattern);
      }

      if (fieldName) {
        expression = expression.replace(matched, '(?<' + fieldName + '>' + subPattern.resolved + ')');
      } else {
        expression = expression.replace(matched, subPattern.resolved);
      }
    });

    pattern.resolved = expression;
    return pattern;
  };

  // create mapping table for the fieldNames to capture
  const resolveFieldNames = pattern => {
    if (!pattern) {
      return;
    }

    let nestLevel = 0;
    let inRangeDef = 0;
    let matched;

    while ((matched = nestedFieldNamesRegex.exec(pattern.resolved)) !== null) {
      switch (matched[0]) {
        case '(': { if (!inRangeDef) { nestLevel = nestLevel + 1; pattern.fields.push(null); } break; }
        case '\\(': break; // can be ignored
        case '\\)': break; // can be ignored
        case ')': { if (!inRangeDef) { nestLevel = nestLevel - 1; } break; }
        case '[': { ++inRangeDef; break; }
        case '\\[': break; // can be ignored
        case '\\]': break; // can be ignored
        case ']': { --inRangeDef; break; }
        case '(?:': // fallthrough                // group not captured
        case '(?>': // fallthrough                // atomic group
        case '(?!': // fallthrough                // negative look-ahead
        case '(?<!': { if (!inRangeDef) { nestLevel = nestLevel + 1; } break; } // negative look-behind
        default: { nestLevel++; pattern.fields.push(matched[2]); break; }
      }
    }

    return pattern;
  };

  const patternLineRegex = /^([A-Z0-9_]+)\s+(.+)/;
  const splitLineRegex = /\r?\n/;

  const doLoad = file => {
    let i = 0;

    if (file) {
      const lines = file.toString().split(splitLineRegex);

      if (lines && lines.length) {
        lines.forEach(line => {
          const elements = patternLineRegex.exec(line);

          if (elements && elements.length > 2) {
            const pattern = new GrokPattern(elements[2], elements[1]);

            patterns.set(pattern.id, pattern);
            i++;
          }
        });
      }
    }

    return i;
  };

  t.createPattern = (expression, id) => {
    id = id || 'pattern-' + patterns.size;

    if (patterns.has(id)) {
      debug('Error: pattern with id %s already exists', id);
    } else {
      const pattern = new GrokPattern(expression, id);

      resolvePattern(pattern);
      patterns.set(id, pattern);

      return pattern;
    }
  };

  t.getPattern = id => {
    return resolvePattern(patterns.get(id));
  };

  t.load = fromPromise(async function load (filePath) {
    doLoad(await readFile(filePath));
  });

  t.loadSync = filePath => {
    return doLoad(fs.readFileSync(filePath));
  };

  t.count = () => {
    return patterns.size;
  };
}

const patternsDir = path.join(__dirname, 'patterns');

const doLoadDefaultSync = (loadModules) => {
  const result = new GrokCollection();
  const files = fs.readdirSync(patternsDir);

  if (files && files.length) {
    files.filter(file => {
      return !loadModules || !loadModules.length || loadModules.indexOf(file) !== -1;
    }).forEach(file => {
      result.loadSync(path.join(patternsDir, file));
    });
  }

  return result;
};

const doLoadDefault = async loadModules => {
  const files = await readdir(patternsDir);
  const result = new GrokCollection();

  await Promise.all(files.filter(file => {
    return !loadModules || !loadModules.length || loadModules.indexOf(file) !== -1;
  }).map(file => result.load(path.join(patternsDir, file))));

  return result;
};

module.exports = {
  loadDefault: fromPromise(doLoadDefault),
  loadDefaultSync: doLoadDefaultSync,
  GrokCollection: GrokCollection
};
