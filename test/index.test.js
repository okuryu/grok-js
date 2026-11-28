const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const path = require('node:path');
const grok = require('../lib');

const testParse = (p, str, expected) => {
  const patterns = grok.loadDefaultSync();

  assert.deepEqual(patterns.createPattern(p).parseSync(str), expected);
};

describe('grok', () => {
  describe('loadDefault', () => {
    it('is asynchronous', () => {
      let isDone = false;

      grok.loadDefault(() => {
        isDone = true;
      });

      assert.equal(isDone, false, 'was done immediately after return');
    });

    it('resolves with a collection of all default patterns', async () => {
      const patterns = await grok.loadDefault();

      assert.ok(patterns instanceof grok.GrokCollection);
      assert.equal(patterns.count(), grok.loadDefaultSync().count());
    });

    it('calls back with a collection of all default patterns', (t, done) => {
      grok.loadDefault((err, patterns) => {
        assert.equal(err, null);
        assert.equal(patterns.count(), grok.loadDefaultSync().count());
        done();
      });
    });

    it('loads only the given modules', async () => {
      const expected = grok.loadDefaultSync(['grok-patterns']).count();
      const patterns = await grok.loadDefault(['grok-patterns']);

      assert.ok(expected > 0);
      assert.ok(expected < grok.loadDefaultSync().count());
      assert.equal(patterns.count(), expected);
    });

    it('calls back with only the given modules', (t, done) => {
      grok.loadDefault(['grok-patterns'], (err, patterns) => {
        assert.equal(err, null);
        assert.equal(patterns.count(), grok.loadDefaultSync(['grok-patterns']).count());
        done();
      });
    });
  });

  describe('#parseSync()', () => {
    it('returns null when a parse fails', () => {
      const patterns = grok.loadDefaultSync();
      const pattern = patterns.createPattern('%{WORD:verb} %{WORD:adjective}');

      assert.equal(pattern.parseSync('test'), null);
    });

    it('parses to attributes with uppercase in their names', () => {
      const patterns = grok.loadDefaultSync();
      const pattern = patterns.createPattern('%{WORD:verb} %{WORD:testVariable}');

      assert.deepEqual(pattern.parseSync('test worp'), { verb: 'test', testVariable: 'worp' });
    });

    it('returns the same result when a pattern is reused, even with \\G', () => {
      const patterns = grok.loadDefaultSync();
      const pattern = patterns.createPattern('\\G(?<word>[a-z]+)');

      assert.deepEqual(pattern.parseSync('test'), { word: 'test' });
      assert.deepEqual(pattern.parseSync('test'), { word: 'test' });
    });

    it('throws when the pattern is invalid', () => {
      const patterns = grok.loadDefaultSync();
      const pattern = patterns.createPattern('(unclosed');

      assert.throws(() => pattern.parseSync('test'));
    });

    it('should parse a simple custom pattern', () => {
      const p = '(?<verb>\\w+)\\s+(?<url>/\\w+)';
      const str = 'DELETE /ping HTTP/1.1';
      const expected = {
        verb: 'DELETE',
        url: '/ping'
      };

      testParse(p, str, expected);
    });

    it('should parse a pattern with some default patterns', () => {
      const p = '%{WORD:verb} %{URIPATH:url}';
      const str = 'DELETE /ping HTTP/1.1';
      const expected = {
        verb: 'DELETE',
        url: '/ping'
      };

      testParse(p, str, expected);
    });

    it('should parse a pattern with optional parts correctly #1', () => {
      const p = '(?<all>(%{WORD:verb} %{URIPATH:url}|(?<alternative>\\(ALTERNATIVE\\))))';
      const str = 'DELETE /ping HTTP/1.1';
      const expected = {
        all: 'DELETE /ping',
        verb: 'DELETE',
        url: '/ping'
      };

      testParse(p, str, expected);
    });

    it('should parse a pattern with optional parts correctly #2', () => {
      const p = '(?<all>(%{WORD:verb} %{URIPATH:url}|(?<alternative>\\(ALTERNATIVE\\))))';
      const str = '(ALTERNATIVE)';
      const expected = {
        all: '(ALTERNATIVE)',
        alternative: '(ALTERNATIVE)'
      };

      testParse(p, str, expected);
    });

    it('should parse parts of the default HAPROXYHTTP pattern', () => {
      const p = '(<BADREQ>|(%{WORD:http_verb} (%{URIPROTO:http_proto}://)?(?:%{USER:http_user}(?::[^@]*)?@)?(?:%{URIHOST:http_host})?(?:%{URIPATHPARAM:http_request})?( HTTP/%{NUMBER:http_version})?))';
      const str = 'GET /ping HTTP/1.1';
      const expected = {
        http_verb: 'GET',
        http_request: '/ping',
        http_version: '1.1'
      };

      testParse(p, str, expected);
    });

    it('should parse the full default HAPROXYHTTP pattern', () => {
      const p = '%{HAPROXYHTTP:haproxy}';
      const str = 'Aug 17 12:06:27 minion haproxy[3274]: 1.2.3.4:50901 [17/Aug/2015:12:06:27.379] http-in backend_gru/minion_8080 1/0/0/142/265 200 259 - - ---- 0/0/0/0/0 0/0 "GET /ping HTTP/1.1"';
      const expected = {
        haproxy: str,
        syslog_timestamp: 'Aug 17 12:06:27',
        syslog_server: 'minion',
        pid: '3274',
        program: 'haproxy',
        client_ip: '1.2.3.4',
        client_port: '50901',
        accept_date: '17/Aug/2015:12:06:27.379',
        haproxy_hour: '12',
        haproxy_milliseconds: '379',
        haproxy_minute: '06',
        haproxy_month: 'Aug',
        haproxy_monthday: '17',
        haproxy_second: '27',
        haproxy_time: '12:06:27',
        haproxy_year: '2015',
        frontend_name: 'http-in',
        backend_name: 'backend_gru',
        server_name: 'minion_8080',
        time_request: '1',
        time_queue: '0',
        time_backend_connect: '0',
        time_backend_response: '142',
        time_duration: '265',
        http_status_code: '200',
        bytes_read: '259',
        captured_request_cookie: '-',
        captured_response_cookie: '-',
        termination_state: '----',
        actconn: '0',
        feconn: '0',
        beconn: '0',
        srvconn: '0',
        retries: '0',
        srv_queue: '0',
        backend_queue: '0',
        http_verb: 'GET',
        http_request: '/ping',
        http_version: '1.1'
      };

      testParse(p, str, expected);
    });

    it('should parse the sample pattern of the README.md', () => {
      const p = '%{IP:client} \\[%{TIMESTAMP_ISO8601:timestamp}\\] "%{WORD:method} %{URIHOST:site}%{URIPATHPARAM:url}" %{INT:code} %{INT:request} %{INT:response} - %{NUMBER:took} \\[%{DATA:cache}\\] "%{DATA:mtag}" "%{DATA:agent}"';
      const str = '65.19.138.33 [2015-05-13T08:04:43+10:00] "GET datasymphony.com.au/ru/feed/" 304 385 0 - 0.140 [HIT] "-" "Feedly/1.0 (+http://www.feedly.com/fetcher.html; like FeedFetcher-Google)"';
      const expected = {
        client: '65.19.138.33',
        timestamp: '2015-05-13T08:04:43+10:00',
        method: 'GET',
        site: 'datasymphony.com.au',
        url: '/ru/feed/',
        code: '304',
        request: '385',
        response: '0',
        took: '0.140',
        cache: 'HIT',
        mtag: '-',
        agent: 'Feedly/1.0 (+http://www.feedly.com/fetcher.html; like FeedFetcher-Google)'
      };

      testParse(p, str, expected);
    });
  });
});

describe('GrokCollection', () => {
  const grokPatternsFile = path.resolve(__dirname, '../lib/patterns/grok-patterns');

  describe('load', () => {
    it('is asynchronous', () => {
      const coll = new grok.GrokCollection();
      let isDone = false;

      coll.load(require.resolve(path.join(__dirname, '../lib/patterns/grok-patterns')), () => {
        isDone = true;
      });

      assert.equal(isDone, false, 'was done immediately after return');
    });

    it('resolves after loading the patterns', async () => {
      const coll = new grok.GrokCollection();

      await coll.load(grokPatternsFile);

      assert.equal(coll.count(), new grok.GrokCollection().loadSync(grokPatternsFile));
    });

    it('calls back after loading the patterns', (t, done) => {
      const coll = new grok.GrokCollection();

      coll.load(grokPatternsFile, err => {
        assert.ok(err == null);
        assert.ok(coll.count() > 0);
        done();
      });
    });

    it('rejects when the file cannot be read', async () => {
      const coll = new grok.GrokCollection();
      let error;

      try {
        await coll.load(path.join(__dirname, 'does-not-exist'));
      } catch (err) {
        error = err;
      }

      assert.equal(error.code, 'ENOENT');
    });

    it('passes the error to the callback when the file cannot be read', (t, done) => {
      new grok.GrokCollection().load(path.join(__dirname, 'does-not-exist'), err => {
        assert.equal(err.code, 'ENOENT');
        done();
      });
    });
  });

  describe('loadSync', () => {
    it('returns number of patterns', () => {
      const coll = new grok.GrokCollection();
      const result = coll.loadSync(require.resolve(path.resolve(__dirname, '../lib/patterns/grok-patterns')));

      assert.equal(result, coll.count(), 'should match number of loaded patterns');
    });
  });
});
