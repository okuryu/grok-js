# grok-js

> [!INFO]
> This is a fork of [`grok-js`](https://github.com/honzahommer/grok-js), which itself is a fork of [`node-grok`](https://github.com/Beh01der/node-grok). `grok-js` has the issue of having unnecessary dependencies, but since there are no signs that the proposed fixes will be incorporated ([honzahommer/grok-js#36](https://github.com/honzahommer/grok-js/pull/36)), I decided to fork `grok-js`. All three of these implementations are released under the ISC license.
>
> Functionally, it is no different from `grok-js`, but it uses [`oniguruma-to-es`](https://github.com/slevithan/oniguruma-to-es) as the regular expression engine instead of the [`oniguruma`](https://github.com/atom/node-oniguruma) add-on implementation. Please note that regular expression processing is not fully compatible with `oniguruma`.

This library is inspired by logstash grok filter but it's not a port of it.

This is a templating library that helps reuse existing regular expressions and construct new, more complex ones. The primary goal is to help parse and transform plain text logs into JSON objects (one line => one object) based on the provided template.

## Install

```bash
npm install @okuryu/grok-js
```

## Quick Start

```javascript
import grok from '@okuryu/grok-js';

const p = '%{IP:client} \\[%{TIMESTAMP_ISO8601:timestamp}\\] "%{WORD:method} %{URIHOST:site}%{URIPATHPARAM:url}" %{INT:code} %{INT:request} %{INT:response} - %{NUMBER:took} \\[%{DATA:cache}\\] "%{DATA:mtag}" "%{DATA:agent}"';
const str = '203.35.135.165 [2016-03-15T12:42:04+11:00] "GET memz.co/cloud/" 304 962 0 - 0.003 [MISS] "-" "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_10_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/48.0.2564.116 Safari/537.36"';

async function main() {
  try {
    const patterns = await grok.loadDefault();
    const pattern = patterns.createPattern(p);
    const obj = pattern.parseSync(str);
    console.log(obj);
  } catch (err) {
    console.error(err);
  }
}

main();
```

Results:

```json
{
  "client": "203.35.135.165",
  "timestamp": "2016-03-15T12:42:04+11:00",
  "method": "GET",
  "site": "memz.co",
  "url": "/cloud/",
  "code": "304",
  "request": "962",
  "response": "0",
  "took": "0.003",
  "cache": "MISS",
  "mtag": "-",
  "agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_10_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/48.0.2564.116 Safari/537.36"
}
```

Callback style:

```javascript
import grok from '@okuryu/grok-js';

const p = '%{IP:client} \\[%{TIMESTAMP_ISO8601:timestamp}\\] "%{WORD:method} %{URIHOST:site}%{URIPATHPARAM:url}" %{INT:code} %{INT:request} %{INT:response} - %{NUMBER:took} \\[%{DATA:cache}\\] "%{DATA:mtag}" "%{DATA:agent}"';
const str = '203.35.135.165 [2016-03-15T12:42:04+11:00] "GET memz.co/cloud/" 304 962 0 - 0.003 [MISS] "-" "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_10_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/48.0.2564.116 Safari/537.36"';

grok.loadDefault((err, patterns) => {
  if (err) {
    console.error(err);
    return;
  }
  const pattern = patterns.createPattern(p);
  const obj = pattern.parseSync(str);
  console.log(obj);
});
```

Synchronous style:

```javascript
import grok from '@okuryu/grok-js';

const p = '%{IP:client} \\[%{TIMESTAMP_ISO8601:timestamp}\\] "%{WORD:method} %{URIHOST:site}%{URIPATHPARAM:url}" %{INT:code} %{INT:request} %{INT:response} - %{NUMBER:took} \\[%{DATA:cache}\\] "%{DATA:mtag}" "%{DATA:agent}"';
const str = '203.35.135.165 [2016-03-15T12:42:04+11:00] "GET memz.co/cloud/" 304 962 0 - 0.003 [MISS] "-" "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_10_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/48.0.2564.116 Safari/537.36"';

try {
  const patterns = grok.loadDefaultSync();
  const pattern = patterns.createPattern(p);
  const obj = pattern.parseSync(str);
  console.log(obj);
} catch (err) {
  console.error(err);
}
```

## API

* **loadDefault([loadModules,] callback)** - creates new pattern collection including all built-in patterns from `./patterns` folder. By providing *loadModules* parameter you can limit number of loaded patterns: `loadDefault(['grok-patterns'] ,...);`. Callback receives *patterns* collection filled in with default templates: `function(err, patterns)`.

* **loadDefaultSync([loadModules])** - creates new default pattern collection and returns it `GrokCollection`.

* **new GrokCollection()** - creates a new empty pattern collection.

* **GrokCollection.createPattern(expression, [id])** - creates new pattern and adds it to the collection. Find out more about pattern syntax [here](http://logstash.net/docs/1.4.2/filters/grok) and about regular expression syntax [here](http://www.geocities.jp/kosako3/oniguruma/doc/RE.txt). Patterns are converted to native JavaScript `RegExp` by [oniguruma-to-es](https://github.com/slevithan/oniguruma-to-es), so only the Oniguruma syntax supported by it is available

* **GrokCollection.getPattern(id)** - returns existing pattern `GrokPattern`

* **GrokCollection.load(filePath, callback)** - asynchronously loads patterns from file. Callback is `function(err)`.

* **GrokCollection.loadSync(filePath)** - loads patterns from file and returns number of newly loaded patterns `number`

* **GrokPattern.parseSync(str)** - parses string using corresponding pattern and returns resulting object `object`, or `null` if the string does not match. Throws if the pattern is invalid
