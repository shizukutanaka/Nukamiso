'use strict';
/* Nukamiso core tests (Phase F / G-2). Zero-dependency: plain Node.
   Extracts the NK CORE section from nukamiso.html and exercises it.
   Run: node tests/run-tests.js */
const fs = require('fs');
const path = require('path');
const childProcess = require('child_process');

const html = fs.readFileSync(path.join(__dirname, '..', 'nukamiso.html'), 'utf8');
const m = html.match(/\/\* ==== NK CORE BEGIN ==== \*\/([\s\S]*?)\/\* ==== NK CORE END ==== \*\//);
if (!m) { console.error('FAIL: NK CORE section not found in nukamiso.html'); process.exit(1); }
global.window = {};
eval(m[1]);
const NK = global.window.NK;
if (!NK) { console.error('FAIL: NK not defined by core section'); process.exit(1); }

let passed = 0, failed = 0;
function ok(cond, name) {
  if (cond) { passed++; }
  else { failed++; console.error('FAIL: ' + name); }
}
function eq(a, b, name) { ok(JSON.stringify(a) === JSON.stringify(b), name + ' (got ' + JSON.stringify(a) + ')'); }
function cueEq(a, b) {
  return a.length === b.length && a.every((c, i) => c.start === b[i].start && c.end === b[i].end && c.text === b[i].text);
}

/* ---- namespace / philosophy flags ---- */
eq(NK.version, '2.3.0', 'NK.version');
ok(NK.config.zeroDep && NK.config.singleFile && NK.config.localFirst && NK.config.zeroTelemetry, 'NK.config flags');
ok(NK.features.phaseA && NK.features.phaseB && NK.features.phaseC && NK.features.phaseD && NK.features.phaseE && NK.features.phaseH && NK.features.phaseI, 'NK.features phases');

/* ---- time ---- */
eq(NK.time.parse('00:00:01,000'), 1000, 'parse srt time');
eq(NK.time.parse('01:02:03.500'), 3723500, 'parse vtt time');
eq(NK.time.parse('02:03.25'), 123250, 'parse MM:SS.mmm');
eq(NK.time.formatSRT(3723500), '01:02:03,500', 'formatSRT');
eq(NK.time.formatVTT(3723500), '01:02:03.500', 'formatVTT');
eq(NK.time.formatCueInput(3723500), '01:02:03,500', 'formatCueInput valid time');
eq(NK.time.formatCueInput(0), '00:00:00,000', 'formatCueInput zero');
eq(NK.time.formatCueInput(Number.MAX_SAFE_INTEGER), '2501999792:59:00,991', 'formatCueInput keeps exact upper bound');
for (const badInputTime of [-1, NaN, Infinity, -Infinity, 0.5, Number.MAX_SAFE_INTEGER + 2000, 1e300, '1000', null, undefined, {}]) {
  eq(NK.time.formatCueInput(badInputTime), '', 'formatCueInput blanks unsafe time ' + String(badInputTime));
}
eq(NK.time.formatASS(3723500), '1:02:03.50', 'formatASS');
eq(NK.time.parseASS('1:02:03.50'), 3723500, 'parseASS round trip');
ok(isNaN(NK.time.parse('garbage')), 'parse garbage is NaN');
const hugeHour = '9'.repeat(400);
ok(isNaN(NK.time.parse(hugeHour + ':00:00,000')), 'parse overflowing hour is NaN');
ok(isNaN(NK.time.parseASS(hugeHour + ':00:00.00')), 'parseASS overflowing hour is NaN');
eq(NK.parse.srt('1\n' + hugeHour + ':00:00,000 --> 00:00:01,000\nOverflow\n'), [], 'SRT parser skips overflowing time cue');
eq(NK.time.parse('100:00:00,000'), 360000000, 'parse large finite hour unchanged');
eq(NK.time.parse('00:00:59,999'), 59999, 'parse accepts seconds boundary 59');
ok(isNaN(NK.time.parse('00:00:60,000')), 'parse rejects seconds 60 in HH:MM:SS');
ok(isNaN(NK.time.parse('00:00:99,000')), 'parse rejects seconds 99 in HH:MM:SS');
eq(NK.time.parse('00:59:59,999'), 3599999, 'parse accepts minutes boundary 59');
ok(isNaN(NK.time.parse('00:60:00,000')), 'parse rejects minutes 60 in HH:MM:SS');
eq(NK.time.parse('99:00:00,000'), 356400000, 'parse keeps large hour with zeroed minute and second fields');
eq(NK.time.parse('59:59.999'), 3599999, 'parse accepts MM:SS boundary 59:59');
ok(isNaN(NK.time.parse('60:00.000')), 'parse rejects minutes 60 in MM:SS');
ok(isNaN(NK.time.parse('00:60.000')), 'parse rejects seconds 60 in MM:SS');
eq(NK.time.parseASS('0:00:59.99'), 59990, 'parseASS accepts seconds boundary 59');
ok(isNaN(NK.time.parseASS('0:00:60.00')), 'parseASS rejects seconds 60');
eq(NK.time.parseASS('0:59:59.99'), 3599990, 'parseASS accepts minutes boundary 59');
ok(isNaN(NK.time.parseASS('0:60:00.00')), 'parseASS rejects minutes 60');
eq(NK.time.parseASS('999:00:00.00'), 3596400000, 'parseASS keeps large hour with zeroed minute and second fields');
const rangedBadSrt = '1\n00:00:00,000 --> 00:00:01,000\nbefore\n\n2\n00:00:99,000 --> 00:02:00,000\nbroken seconds\n\n3\n00:02:10,000 --> 00:02:20,000\nafter\n';
eq(NK.parse.srt(rangedBadSrt), [
  { start: 0, end: 1000, text: 'before' },
  { start: 130000, end: 140000, text: 'after' }
], 'SRT parser skips out-of-range middle cue and keeps valid siblings');
const rangedBadVtt = 'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nbefore\n\n00:60:00.000 --> 01:00:00.000\nbroken minutes\n\n01:00:10.000 --> 01:00:20.000\nafter\n';
eq(NK.parse.vtt(rangedBadVtt), [
  { start: 0, end: 1000, text: 'before' },
  { start: 3610000, end: 3620000, text: 'after' }
], 'VTT parser skips out-of-range middle cue and keeps valid siblings');
const rangedBadAss = '[Events]\nFormat: Layer, Start, End, Text\nDialogue: 0,0:00:00.00,0:00:01.00,before\nDialogue: 0,0:00:99.00,0:02:00.00,broken seconds\nDialogue: 0,0:02:10.00,0:02:20.00,after\n';
eq(NK.parse.ass(rangedBadAss), [
  { start: 0, end: 1000, text: 'before' },
  { start: 130000, end: 140000, text: 'after' }
], 'ASS parser skips out-of-range middle cue and keeps valid siblings');
const impreciseHour = '9'.repeat(12);
ok(isNaN(NK.time.parse(impreciseHour + ':00:00,000')), 'parse hour beyond exact millisecond range is NaN');
ok(isNaN(NK.time.parseASS(impreciseHour + ':00:00.00')), 'parseASS hour beyond exact millisecond range is NaN');
eq(NK.parse.srt('1\n' + impreciseHour + ':00:00,000 --> 00:00:01,000\nImprecise\n'), [], 'SRT parser skips imprecise time cue');
eq(NK.parse.vtt('WEBVTT\n\n' + impreciseHour + ':00:00.000 --> 00:00:01.000\nImprecise\n'), [], 'VTT parser skips imprecise time cue');
eq(NK.parse.ass('[Events]\nFormat: Layer, Start, End, Text\nDialogue: 0,' + impreciseHour + ':00:00.00,0:00:01.00,Imprecise\n'), [], 'ASS parser skips imprecise time cue');
const exactLargeMs = 3599999996400000;
eq(NK.time.parse('999999999:00:00,000'), exactLargeMs, 'parse safe nine-digit hour unchanged');
eq(NK.time.parse(NK.time.formatSRT(exactLargeMs)), exactLargeMs, 'large exact SRT time round trip');
eq(NK.time.parseASS(NK.time.formatASS(exactLargeMs)), exactLargeMs, 'large exact ASS time round trip');
for (const ms of [0, 1, 999, 1000, 61001, 3599999, 3600000, 86399999]) {
  eq(NK.time.parse(NK.time.formatSRT(ms)), ms, 'srt time round trip ' + ms);
  eq(NK.time.parseASS(NK.time.formatASS(ms)), Math.round(ms / 10) * 10, 'ass time round trip ' + ms);
}

/* ---- SRT round trip ---- */
const sample = [
  { start: 1000, end: 2500, text: 'Hello world' },
  { start: 3000, end: 4750, text: 'Line one\nLine two' },
  { start: 60000, end: 62500, text: '一分です' }
];
ok(cueEq(NK.parse.srt(NK.serialize.srt(sample)), sample), 'SRT round trip');
ok(cueEq(NK.parse.vtt(NK.serialize.vtt(sample)), sample), 'VTT round trip');
ok(cueEq(NK.parse.ass(NK.serialize.ass(sample)), sample), 'ASS round trip');
const assLiteralControls = [
  { start: 1000, end: 2500, text: 'literal \\N and \\h and \\n\nactual newline' }
];
ok(cueEq(NK.parse.ass(NK.serialize.ass(assLiteralControls)), assLiteralControls), 'ASS round trip preserves literal control sequences');
const assControlOut = NK.serialize.ass([{ start: 1000, end: 2500, text: 'x \\N\ny \\h z \\n' }]);
const wj = '\u2060';
ok(assControlOut.indexOf('x \\' + wj + 'N\\Ny \\' + wj + 'h z \\' + wj + 'n') >= 0, 'ASS serializer escapes literal control sequences separately from real newlines');
const assControlDoc = '[Script Info]\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,A \\' + wj + 'N B\\' + wj + 'h C\\ND\\hE\n';
eq(NK.parse.ass(assControlDoc), [{ start: 1000, end: 2500, text: 'A \\N B\\h C\nD E' }], 'parse ASS keeps escaped literal controls and decodes real controls');
const assLegacyControlDoc = '[Script Info]\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,A \\{}N B\\{}h\n';
eq(NK.parse.ass(assLegacyControlDoc), [{ start: 1000, end: 2500, text: 'A \\N B\\h' }], 'parse ASS keeps legacy empty-block escaped literal controls');
const assExistingWordJoiner = [
  { start: 1000, end: 2500, text: 'literal \\' + wj + 'N already' }
];
ok(cueEq(NK.parse.ass(NK.serialize.ass(assExistingWordJoiner)), assExistingWordJoiner), 'ASS round trip preserves a pre-existing word joiner in literal controls');
const assOverrideDoc = '[Script Info]\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,{\\pos(1,2)}Hello{\\i0} world\n';
eq(NK.parse.ass(assOverrideDoc), [{ start: 1000, end: 2500, text: 'Hello world' }], 'parse ASS still strips override blocks');
const assBraceTexts = [
  'see {note} here',
  '{',
  '}',
  '{}',
  '\\{',
  '\\}',
  '{\\}',
  '\\{}N',
  'x' + wj + '{y}' + wj + 'z',
  '\\' + wj + '{',
  '{note}\\Ntail',
  '\\{{}'
];
for (const braceText of assBraceTexts) {
  const braceCue = [{ start: 1000, end: 2500, text: braceText }];
  ok(cueEq(NK.parse.ass(NK.serialize.ass(braceCue)), braceCue), 'ASS round trip preserves literal braces ' + JSON.stringify(braceText));
}
const assBraceOut = NK.serialize.ass([{ start: 1000, end: 2500, text: 'see {note} here' }]);
ok(assBraceOut.indexOf('see \\' + '{{}note} here') >= 0, 'ASS serializer escapes an opening brace with an empty override block');
const assBraceAndOverrideDoc = '[Script Info]\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,{\\pos(1,2)}before \\{{}note}{\\i0} after\n';
eq(NK.parse.ass(assBraceAndOverrideDoc), [{ start: 1000, end: 2500, text: 'before {note} after' }], 'parse ASS strips override blocks while keeping escaped literal braces');
const vttSpecials = [
  { start: 1000, end: 2500, text: '1 < 2 > 1 & fish &lt;3\nliteral <b> tag' }
];
ok(cueEq(NK.parse.vtt(NK.serialize.vtt(vttSpecials)), vttSpecials), 'VTT round trip preserves literal angle brackets and ampersands');
/* A blank line inside cue text is the SRT/VTT block separator: exporting it
   verbatim orphans the text after it (dropped on re-import). Serializers
   collapse blank lines to line breaks so no text is silently lost. */
const blankLineCues = [
  { start: 1000, end: 2500, text: 'first paragraph\n\nsecond paragraph' },
  { start: 3000, end: 4750, text: 'crlf\r\n\r\nbreak' },
  { start: 6000, end: 7500, text: 'spaces\n  \nonly line' }
];
const blankLineExpected = [
  { start: 1000, end: 2500, text: 'first paragraph\nsecond paragraph' },
  { start: 3000, end: 4750, text: 'crlf\nbreak' },
  { start: 6000, end: 7500, text: 'spaces\nonly line' }
];
ok(cueEq(NK.parse.srt(NK.serialize.srt(blankLineCues)), blankLineExpected), 'SRT round trip keeps text after a blank line in a cue');
ok(cueEq(NK.parse.vtt(NK.serialize.vtt(blankLineCues)), blankLineExpected), 'VTT round trip keeps text after a blank line in a cue');
ok(NK.serialize.srt(blankLineCues).indexOf('first paragraph\n\nsecond') < 0, 'SRT serializer emits no blank line inside a cue block');
eq(NK.parse.vtt('WEBVTT\n\n00:01.000 --> 00:02.500\nfish &amp; chips &lt;3\n'),
   [{ start: 1000, end: 2500, text: 'fish & chips <3' }], 'parse VTT decodes escaped entities');
const vttEntityCue = function (text) { return 'WEBVTT\n\n00:01.000 --> 00:02.500\n' + text + '\n'; };
for (const surrogateEntity of ['&#xD800;', '&#xDFFF;', '&#55296;', '&#57343;']) {
  eq(NK.parse.vtt(vttEntityCue('before ' + surrogateEntity + ' after')),
     [{ start: 1000, end: 2500, text: 'before \uFFFD after' }],
     'parse VTT replaces lone surrogate numeric entity ' + surrogateEntity + ' with U+FFFD');
}
eq(NK.parse.vtt(vttEntityCue('astral &#x1F600; stays')),
   [{ start: 1000, end: 2500, text: 'astral \u{1F600} stays' }],
   'parse VTT keeps a valid astral numeric entity');
eq(NK.parse.vtt(vttEntityCue('named &amp; &lt; &gt; &quot; &apos; &nbsp; stay')),
   [{ start: 1000, end: 2500, text: 'named & < > \" \' \u00a0 stay' }],
   'parse VTT keeps named entity decoding');
eq(NK.parse.vtt(vttEntityCue('out &#x110000; and &#1114112; stay')),
   [{ start: 1000, end: 2500, text: 'out &#x110000; and &#1114112; stay' }],
   'parse VTT keeps out-of-range numeric entities unchanged');
for (const zeroEntity of ['&#0;', '&#x0;', '&#00;', '&#x00;']) {
  eq(NK.parse.vtt(vttEntityCue('before ' + zeroEntity + ' after')),
     [{ start: 1000, end: 2500, text: 'before \uFFFD after' }],
     'parse VTT replaces zero numeric entity ' + zeroEntity + ' with U+FFFD');
}
eq(NK.parse.vtt(vttEntityCue('tab &#9; stays')),
   [{ start: 1000, end: 2500, text: 'tab \t stays' }],
   'parse VTT keeps a tab numeric entity unchanged');
const zeroEntityCues = NK.parse.vtt(vttEntityCue('zero &#0; becomes replacement'));
eq(zeroEntityCues, [{ start: 1000, end: 2500, text: 'zero \uFFFD becomes replacement' }], 'parse VTT decodes zero numeric entity to U+FFFD');
const zeroEntitySerialized = NK.serialize.vtt(zeroEntityCues);
ok(zeroEntitySerialized.indexOf('\u0000') < 0, 'VTT serialize after zero numeric entity parse emits no U+0000');
ok(zeroEntitySerialized.indexOf('\uFFFD') >= 0, 'VTT serialize after zero numeric entity parse keeps U+FFFD');
/* TXT is a plain line format: a multi-line cue occupies multiple lines,
   so the round trip preserves the sequence of text lines. */
eq(NK.parse.txt(NK.serialize.txt(sample)).map(c => c.text),
   sample.reduce((acc, c) => acc.concat(c.text.split('\n')), []),
   'TXT round trip preserves text lines');

/* serializers drop cues whose in-memory times cannot be represented exactly,
   rather than formatting them into corrupt output. MAX_SAFE_INTEGER itself is
   exact and must remain printable. */
const serializeGuardGood = { start: 1000, end: 2000, text: 'serialize guard good' };
const serializeGuardMax = { start: Number.MAX_SAFE_INTEGER, end: Number.MAX_SAFE_INTEGER, text: 'serialize guard max' };
const serializeGuardInput = [
  serializeGuardMax,
  { start: Infinity, end: 2000, text: 'broken infinity start' },
  { start: 1000, end: Infinity, text: 'broken infinity end' },
  { start: NaN, end: 2000, text: 'broken nan start' },
  { start: 1000, end: NaN, text: 'broken nan end' },
  { start: Number.MAX_SAFE_INTEGER + 1, end: Number.MAX_SAFE_INTEGER + 2, text: 'broken over start' },
  { start: 1000, end: Number.MAX_SAFE_INTEGER + 1, text: 'broken over end' },
  { start: 1000.4, end: 2000.6, text: 'broken fractional times' },
  serializeGuardGood
];
const serializeGuardOutputs = {};
for (const format of ['srt', 'vtt', 'ass', 'txt']) {
  const out = NK.serialize[format](serializeGuardInput);
  serializeGuardOutputs[format] = out;
  ok(out.indexOf('serialize guard good') >= 0, format + ' serializer keeps a normal cue');
  ok(out.indexOf('serialize guard max') >= 0, format + ' serializer keeps a MAX_SAFE_INTEGER cue');
  ok(out.indexOf('broken ') < 0, format + ' serializer drops cues with non-finite, over-max, or fractional times');
  ok(out.indexOf('Infinity') < 0 && out.indexOf('NaN') < 0, format + ' serializer emits no Infinity or NaN time');
}
ok(serializeGuardOutputs.srt.indexOf('00:00:01,000 --> 00:00:02,000') >= 0, 'srt serializer keeps normal cue timing');
ok(serializeGuardOutputs.vtt.indexOf('00:00:01.000 --> 00:00:02.000') >= 0, 'vtt serializer keeps normal cue timing');
ok(serializeGuardOutputs.ass.indexOf('0:00:01.00,0:00:02.00') >= 0, 'ass serializer keeps normal cue timing');
const maxSrt = NK.time.formatSRT(Number.MAX_SAFE_INTEGER);
const maxVtt = NK.time.formatVTT(Number.MAX_SAFE_INTEGER);
const maxAss = NK.time.formatASS(Number.MAX_SAFE_INTEGER);
ok(serializeGuardOutputs.srt.indexOf(maxSrt + ' --> ' + maxSrt) >= 0, 'srt serializer keeps MAX_SAFE_INTEGER timing');
ok(serializeGuardOutputs.vtt.indexOf(maxVtt + ' --> ' + maxVtt) >= 0, 'vtt serializer keeps MAX_SAFE_INTEGER timing');
ok(serializeGuardOutputs.ass.indexOf(maxAss + ',' + maxAss) >= 0, 'ass serializer keeps MAX_SAFE_INTEGER timing');
eq(serializeGuardOutputs.txt, 'serialize guard good\nserialize guard max\n', 'txt serializer drops the same broken cues and keeps sorted finite cues');

/* serializers drop cues whose range cannot exist on the timeline: negative
   starts, or an end before its start. This is the same rule NK.sanitizeState
   applies to saved state — the sink must not re-emit cues the restore guard
   would have dropped — because _fmt silently prints negatives as zero and a
   reversed range would be a corrupt interval. Zero-length cues (end ===
   start) are kept, matching sanitizeState. */
const rangeGuardInput = [
  { start: -5000, end: -1000, text: 'range broken negative' },
  { start: 5000, end: 1000, text: 'range broken reversed' },
  { start: 0, end: 0, text: 'range zero length' },
  { start: 1000, end: 2000, text: 'range normal good' }
];
const rangeGuardOutputs = {};
for (const format of ['srt', 'vtt', 'ass', 'txt']) {
  const out = NK.serialize[format](rangeGuardInput);
  rangeGuardOutputs[format] = out;
  ok(out.indexOf('range broken negative') < 0, format + ' serializer drops negative-time cues');
  ok(out.indexOf('range broken reversed') < 0, format + ' serializer drops reversed-range cues');
  ok(out.indexOf('range zero length') >= 0, format + ' serializer keeps zero-length cue');
  ok(out.indexOf('range normal good') >= 0, format + ' serializer keeps normal-range cue');
}
ok(rangeGuardOutputs.srt.indexOf('00:00:00,000 --> 00:00:00,000') >= 0, 'srt serializer keeps zero-length cue timing');
ok(rangeGuardOutputs.srt.indexOf('00:00:05,000 --> 00:00:01,000') < 0, 'srt serializer emits no reversed interval');
ok(rangeGuardOutputs.ass.indexOf('0:00:05.00,0:00:01.00') < 0, 'ass serializer emits no reversed interval');

/* parse known documents */
const srtDoc = '1\n00:00:01,000 --> 00:00:02,500\nHello\n\n2\n00:00:03,000 --> 00:00:04,000\nWorld\n';
eq(NK.parse.srt(srtDoc), [{ start: 1000, end: 2500, text: 'Hello' }, { start: 3000, end: 4000, text: 'World' }], 'parse SRT doc');
const vttDoc = 'WEBVTT\n\n00:01.000 --> 00:02.500\nHello\n';
eq(NK.parse.vtt(vttDoc), [{ start: 1000, end: 2500, text: 'Hello' }], 'parse VTT doc (MM:SS)');
const assDoc = '[Script Info]\nTitle: x\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,Hello, world\\Nsecond line\n';
eq(NK.parse.ass(assDoc), [{ start: 1000, end: 2500, text: 'Hello, world\nsecond line' }], 'parse ASS doc (commas in text, \\N)');

const srtNoBlankDoc = '1\n00:00:01,000 --> 00:00:02,000\nfirst\n2\n00:00:03,000 --> 00:00:04,000\nsecond\n';
eq(NK.parse.srt(srtNoBlankDoc), [{ start: 1000, end: 2000, text: 'first' }, { start: 3000, end: 4000, text: 'second' }], 'parse SRT recovers missing blank cue separators');
const srtBrokenNoBlankDoc = '1\n00:00:01,000 -->\nbroken\n2\n00:00:03,000 --> 00:00:04,000\nkept\n';
eq(NK.parse.srt(srtBrokenNoBlankDoc), [{ start: 3000, end: 4000, text: 'kept' }], 'parse SRT keeps valid cue after malformed timing without blank separator');
const vttNoBlankDoc = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nfirst\n00:00:03.000 --> 00:00:04.000\nsecond\n';
eq(NK.parse.vtt(vttNoBlankDoc), [{ start: 1000, end: 2000, text: 'first' }, { start: 3000, end: 4000, text: 'second' }], 'parse VTT recovers missing blank cue separators');
const vttHeaderNoBlankDoc = 'WEBVTT\n00:00:01.000 --> 00:00:02.000\nfirst\n\n00:00:03.000 --> 00:00:04.000\nsecond\n';
eq(NK.parse.vtt(vttHeaderNoBlankDoc), [{ start: 1000, end: 2000, text: 'first' }, { start: 3000, end: 4000, text: 'second' }], 'parse VTT recovers cue after header missing blank line');
const srtTimingShapedTextDoc = '1\n00:00:01,000 --> 00:00:04,000\nbefore\n00:00:02,000 --> 00:00:03,000\nafter\n';
eq(NK.parse.srt(srtTimingShapedTextDoc), [{ start: 1000, end: 4000, text: 'before\n00:00:02,000 --> 00:00:03,000\nafter' }], 'parse SRT keeps unnumbered timing-shaped text lines');

/* detection */
eq(NK.detectFormat(srtDoc), 'srt', 'detect srt');
eq(NK.detectFormat(vttDoc), 'vtt', 'detect vtt');
eq(NK.detectFormat(assDoc), 'ass', 'detect ass');
eq(NK.detectFormat('just some words'), 'unknown', 'detect unknown');

/* ---- nkValidate ---- */
const vOk = NK.nkValidate(srtDoc);
eq(vOk.format, 'srt', 'nkValidate format srt');
eq(vOk.issues, [], 'nkValidate clean doc has no issues');
const vUnknown = NK.nkValidate('just some words\nno timestamps here');
eq(vUnknown.format, 'unknown', 'nkValidate unknown format');
ok(Array.isArray(vUnknown.issues) && vUnknown.issues.length >= 1, 'nkValidate unknown STILL returns issues (Phase E regression)');
const vEmpty = NK.nkValidate('');
ok(Array.isArray(vEmpty.issues) && vEmpty.issues.length >= 1, 'nkValidate empty returns issues');
const vNull = NK.nkValidate(null);
ok(Array.isArray(vNull.issues), 'nkValidate null returns issues');
/* Broken-import fixture. This used to be generated by round-tripping invalid
   cues through NK.serialize.srt, but the serialize sink now drops reversed
   ranges instead of printing them, so the corrupt document is pinned
   literally — it is byte-identical to what the pre-guard serializer emitted
   for [{start:5000,end:4000,text:''},{start:4500,end:9000,text:'x'*50}]. */
const badCues = '1\n00:00:04,500 --> 00:00:09,000\n' + 'x'.repeat(50) + '\n\n2\n00:00:05,000 --> 00:00:04,000\n\n';
const vBad = NK.nkValidate(badCues);
ok(vBad.issues.some(i => i.level === 'error'), 'nkValidate flags end<=start as error');
ok(vBad.issues.some(i => /overlap/.test(i.message)), 'nkValidate flags overlap');
ok(vBad.issues.some(i => /empty/.test(i.message)), 'nkValidate flags empty text');
ok(vBad.issues.some(i => /long/.test(i.message)), 'nkValidate flags long line');
eq(vOk.cues.length, 2, 'nkValidate normal-size import cue count unchanged');
ok(!vOk.issues.some(i => i.code === 'issueCuesTruncated'), 'normal-size import has no truncation warning');

/* subtitle readability checks: short duration and CPS (reading speed).
   Boundaries are pinned: exactly 1000ms / exactly 20 CPS stay clean,
   just past the line fires an advisory 'info' issue, and a cue whose
   end <= start never gains either quality issue on top of its error. */
const qcShort = NK.validateCues([{ start: 0, end: 999, text: 'ab' }]);
eq(qcShort.map(i => i.code), ['issueShortDuration'], 'duration 999ms flags issueShortDuration only');
eq(qcShort[0].level, 'info', 'short duration issue is advisory info');
eq(qcShort[0].params, { cue: 1, seconds: '1.0' }, 'short duration params carry cue and seconds');
eq(NK.validateCues([{ start: 0, end: 1000, text: 'ab' }]), [], 'duration exactly 1000ms is clean');
const qcCps = NK.validateCues([{ start: 0, end: 1000, text: 'x'.repeat(21) }]);
eq(qcCps.map(i => i.code), ['issueHighCps'], '21 chars in 1s flags issueHighCps only');
eq(qcCps[0].params, { cue: 1, cps: '21.0' }, 'high CPS params carry cue and cps');
eq(NK.validateCues([{ start: 0, end: 1000, text: 'x'.repeat(20) }]), [], 'exactly 20 CPS is clean');
eq(NK.validateCues([{ start: 0, end: 2000, text: 'x'.repeat(20) + '\n' + 'y'.repeat(20) }]), [],
   'CPS counts line breaks as free (40 visible chars over 2s = 20 CPS)');
ok(!NK.validateCues([{ start: 5000, end: 4000, text: 'x'.repeat(50) }])
     .some(i => i.code === 'issueShortDuration' || i.code === 'issueHighCps'),
   'end<=start cue gets no short-duration or CPS issue');
eq(NK.validateCues([{ start: 0, end: 1500, text: 'short but readable' }]), [],
   'ordinary cue stays clean under the readability checks');

/* import count cap: exactly 10000 cues are accepted; beyond that, keep the first 10000 and warn */
function makeImportSrt(n) {
  const cues = [];
  for (let i = 0; i < n; i++) cues.push({ start: i * 2000, end: i * 2000 + 1000, text: 'import ' + i });
  return NK.serialize.srt(cues);
}
function makeImportTxt(n) {
  const lines = [];
  for (let i = 0; i < n; i++) lines.push('plain ' + i);
  return lines.join('\n');
}
const exactCapImport = NK.nkValidate(makeImportSrt(10000));
eq(exactCapImport.cues.length, 10000, 'exactly 10000 imported cues all kept');
eq(exactCapImport.issues, [], 'exactly 10000 imported cues produce no truncation warning');
const overCapImport = NK.nkValidate(makeImportSrt(10001));
eq(overCapImport.cues.length, 10000, 'imported cues capped at 10000');
eq(overCapImport.cues[0].text, 'import 0', 'import cap keeps first cue');
eq(overCapImport.cues[9999].text, 'import 9999', 'import cap keeps cue 10000');
ok(!overCapImport.cues.some(c => c.text === 'import 10000'), 'imported cue beyond cap dropped');
eq(overCapImport.issues.length, 1, 'capped import adds exactly one issue for valid input');
eq(overCapImport.issues[0].level, 'warning', 'capped import issue is a warning');
eq(overCapImport.issues[0].code, 'issueCuesTruncated', 'capped import warning code');
eq(overCapImport.issues[0].params, { limit: 10000, total: 10001 }, 'capped import warning params');
eq(overCapImport.issues[0].message, 'Imported cues were truncated to the first 10000 of 10001 cues.', 'capped import warning keeps English message');
const exactTxtCues = NK.parse.txt(makeImportTxt(10000));
eq(exactTxtCues.length, 10000, 'exactly 10000 plain-text fallback cues all kept');
const overTxtCues = NK.parse.txt(makeImportTxt(10001));
eq(overTxtCues.length, 10000, 'plain-text fallback cues capped at 10000');
eq(overTxtCues[0].text, 'plain 0', 'plain-text fallback cap keeps first line');
eq(overTxtCues[9999].text, 'plain 9999', 'plain-text fallback cap keeps line 10000');
const overTxtValidation = NK.nkValidate(makeImportTxt(10001));
eq(overTxtValidation.format, 'unknown', 'plain-text fallback input remains unknown format');
eq(overTxtValidation.issues.filter(i => i.code === 'issueCuesTruncated').length, 1, 'plain-text fallback truncation surfaces one warning');
eq(overTxtValidation.issues.filter(i => i.code === 'issueCuesTruncated')[0].params, { limit: 10000, total: 10001 }, 'plain-text fallback truncation warning params');

/* import character cap: inputs over 10,000,000 chars are rejected before parsing;
   exactly 10,000,000 chars retain the existing behavior */
const IMPORT_INPUT_CAP = 10000000;
const exactCapInputPrefix = '1\n00:00:01,000 --> 00:00:02,000\n';
const exactCapInputBodyLength = IMPORT_INPUT_CAP - exactCapInputPrefix.length - 1;
const exactCapSizedInput = exactCapInputPrefix + 'x'.repeat(exactCapInputBodyLength) + '\n';
eq(exactCapSizedInput.length, IMPORT_INPUT_CAP, 'exact input-cap fixture has exactly 10000000 chars');
const exactCapSizedValidation = NK.nkValidate(exactCapSizedInput);
eq(exactCapSizedValidation.format, 'srt', 'input exactly at character cap is still detected as SRT');
eq(exactCapSizedValidation.cues.length, 1, 'input exactly at character cap is still parsed');
eq(exactCapSizedValidation.cues[0].text.length, exactCapInputBodyLength, 'input exactly at character cap keeps the full cue text');
ok(!exactCapSizedValidation.issues.some(i => i.code === 'issueInputTooLarge'), 'input exactly at character cap has no size error');

const overCapSizedInput = exactCapSizedInput + 'x';
eq(overCapSizedInput.length, IMPORT_INPUT_CAP + 1, 'over-cap fixture is one char over the input cap');
const originalParseSrtForInputCap = NK.parse.srt;
let inputCapParseCalls = 0;
NK.parse.srt = function () {
  inputCapParseCalls++;
  return originalParseSrtForInputCap.apply(this, arguments);
};
const overCapSizedValidation = NK.nkValidate(overCapSizedInput);
NK.parse.srt = originalParseSrtForInputCap;
eq(inputCapParseCalls, 0, 'over-cap SRT input is rejected before the SRT parser runs');
eq(overCapSizedValidation.format, 'unknown', 'over-cap SRT input is reported as unknown without format detection');
eq(overCapSizedValidation.cues.length, 0, 'over-cap SRT input returns no cues');
eq(overCapSizedValidation.issues.length, 1, 'over-cap SRT input returns exactly one issue');
eq(overCapSizedValidation.issues[0].level, 'error', 'over-cap input issue is an error');
eq(overCapSizedValidation.issues[0].code, 'issueInputTooLarge', 'over-cap input issue code');
eq(overCapSizedValidation.issues[0].params, { limit: IMPORT_INPUT_CAP, total: IMPORT_INPUT_CAP + 1 }, 'over-cap input issue params');
eq(overCapSizedValidation.issues[0].message, 'Input is too large (10000001 chars > 10000000 chars).', 'over-cap input keeps English message');

const overCapPlainValidation = NK.nkValidate('x'.repeat(IMPORT_INPUT_CAP + 1));
eq(overCapPlainValidation.cues.length, 0, 'over-cap plain text input returns no cues');
eq(overCapPlainValidation.issues.map(i => i.code), ['issueInputTooLarge'], 'over-cap plain text input is rejected with only the size error');
const smallInputIssueCodes = ['issueUnknownFormat', 'issueEmptyInput'];
eq(NK.nkValidate('').issues.map(i => i.code), smallInputIssueCodes, 'empty input keeps its existing issue sequence');
eq(NK.nkValidate(null).issues.map(i => i.code), smallInputIssueCodes, 'null input keeps its existing issue sequence');
eq(NK.nkValidate({}).issues.map(i => i.code), smallInputIssueCodes, 'object input keeps its existing issue sequence');

/* ---- dictionary ---- */
const dict = [{ from: 'ぬかみそ', to: '糠味噌' }, { from: '糠', to: 'ぬか' }];
eq(NK.dict.apply('ぬかみそと糠', dict), '糠味噌とぬか', 'dict apply longest-first');
eq(NK.dict.applyToCues([{ start: 0, end: 1, text: 'ぬかみそ' }], dict)[0].text, '糠味噌', 'dict applyToCues');
eq(NK.dict.apply('unchanged', []), 'unchanged', 'dict empty entries');

/* ---- cue ops ---- */
eq(NK.cues.shift([{ start: 1000, end: 2000, text: 'a' }], -1500), [{ start: 0, end: 500, text: 'a' }], 'shift clamps at 0');
const shiftEdgeCue = [{ start: 1000, end: 2000, text: 'a' }];
eq(NK.cues.shift(shiftEdgeCue, Infinity), shiftEdgeCue, 'shift +Infinity is a no-op');
eq(NK.cues.shift(shiftEdgeCue, -Infinity), shiftEdgeCue, 'shift -Infinity is a no-op');
eq(NK.cues.shift(shiftEdgeCue, NaN), shiftEdgeCue, 'shift NaN is a no-op');
eq(NK.cues.shift([{ start: Number.MAX_SAFE_INTEGER - 100, end: Number.MAX_SAFE_INTEGER - 50, text: 'edge' }], 1000),
   [{ start: Number.MAX_SAFE_INTEGER, end: Number.MAX_SAFE_INTEGER, text: 'edge' }],
   'shift clamps at exact millisecond upper bound');
const hugePositiveShift = NK.cues.shift(shiftEdgeCue, 1e308);
eq(NK.sanitizeState(JSON.parse(JSON.stringify({ cues: hugePositiveShift }))).cues, hugePositiveShift,
   'huge positive shift survives persistence sanitizing instead of silently dropping cues');
function shiftSeconds(value) {
  return NK.time.parseShiftSeconds ? NK.time.parseShiftSeconds(value) : 'missing parseShiftSeconds';
}
eq(shiftSeconds('+0.5s'), 0.5, 'shift parser accepts the placeholder-signed seconds form');
eq(shiftSeconds(' 1.25 '), 1.25, 'shift parser accepts surrounding whitespace');
eq(shiftSeconds('-2s'), -2, 'shift parser accepts a negative seconds suffix form');
eq(shiftSeconds('1e2'), 100, 'shift parser accepts exponent notation as a number');
for (const badShift of ['', 's', '1junk', '1,5', '0x10', 'Infinity', 'NaN', '+']) {
  ok(isNaN(shiftSeconds(badShift)), 'shift parser rejects non-plain seconds input ' + JSON.stringify(badShift));
}
function speechRange(endMs, lastFinalEndMs, text) {
  return NK.cues.speechRange ? NK.cues.speechRange(endMs, lastFinalEndMs, text) : 'missing speechRange';
}
eq(speechRange(10000, 9000, 'x'), { start: 9200, end: 10000 }, 'speech range keeps ordinary monotonic timing');
eq(speechRange(50000, 100000, 'x'), { start: 49200, end: 50000 }, 'speech range after a backward seek does not invert');
eq(speechRange(10000, 10000, 'x'), { start: 10000, end: 10001 }, 'speech range never rounds to a zero-length cue');
eq(speechRange(NaN, 0, 'x'), null, 'speech range rejects non-finite end time');
const sp = NK.cues.split([{ start: 0, end: 4000, text: 'a\nb' }], 0);
eq(sp, [{ start: 0, end: 2000, text: 'a' }, { start: 2000, end: 4000, text: 'b' }], 'split at newline');
const mg = NK.cues.merge(sp, 0);
eq(mg, [{ start: 0, end: 4000, text: 'a\nb' }], 'merge rejoins');
const reverseMerged = NK.cues.merge([
  { start: 3000, end: 4000, text: 'later' },
  { start: 1000, end: 2000, text: 'earlier' }
], 0);
eq(reverseMerged, [{ start: 1000, end: 4000, text: 'earlier\nlater' }], 'merge orders text chronologically when rows are out of order');
const reverseResplit = NK.cues.split(reverseMerged, 0);
eq(reverseResplit, [
  { start: 1000, end: 2500, text: 'earlier' },
  { start: 2500, end: 4000, text: 'later' }
], 'split after out-of-order merge keeps text in chronological time order');

/* ---- fuzz: parsers never throw, round trips hold (seeded, deterministic) ---- */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261115);
const words = ['hello', 'world', '糠味噌', 'subtitle', 'テスト', 'a,b', 'x --> y', '{\\pos(1,2)}tag', '\\N', '\\h', '\\' + wj + 'N', 'line', '🎙', ''];
function randText() {
  /* Real cue text never contains blank lines (SRT/VTT cannot represent them),
     so generate 1-2 non-empty lines. */
  if (rand() < 0.05) return '';
  const lines = [];
  const nLines = 1 + Math.floor(rand() * 2);
  for (let li = 0; li < nLines; li++) {
    const n = 1 + Math.floor(rand() * 3);
    const parts = [];
    for (let i = 0; i < n; i++) {
      const w = words[Math.floor(rand() * words.length)];
      if (w) parts.push(w);
    }
    lines.push(parts.join(' ') || 'x');
  }
  return lines.join('\n');
}
let fuzzFail = 0;
for (let iter = 0; iter < 3000; iter++) {
  const n = Math.floor(rand() * 6);
  const cues = [];
  let t0 = Math.floor(rand() * 10000);
  for (let i = 0; i < n; i++) {
    const dur = 100 + Math.floor(rand() * 5000);
    cues.push({ start: t0, end: t0 + dur, text: randText() });
    t0 += dur + Math.floor(rand() * 2000);
  }
  for (const fmt of ['srt', 'vtt', 'ass']) {
    try {
      /* ASS timestamps have centisecond precision by specification:
         expected times are rounded to 10ms for that format. */
      const expect = fmt === 'ass'
        ? cues.map(c => ({ start: Math.round(c.start / 10) * 10, end: Math.round(c.end / 10) * 10, text: c.text }))
        : cues;
      const back = NK.parse[fmt](NK.serialize[fmt](cues));
      // ASS strips override tags on parse; strict text compare only for tag-free texts
      const tagFree = cues.every(c => !/[{}]/.test(c.text));
      if (back.length !== expect.length) { fuzzFail++; if (fuzzFail < 5) console.error('FUZZ count mismatch', fmt, iter); }
      else if (tagFree && !cueEq(back, expect)) { fuzzFail++; if (fuzzFail < 5) console.error('FUZZ round trip mismatch', fmt, iter, JSON.stringify(expect), JSON.stringify(back)); }
      else if (!back.every((c, i) => c.start === expect[i].start && c.end === expect[i].end)) { fuzzFail++; if (fuzzFail < 5) console.error('FUZZ time mismatch', fmt, iter); }
    } catch (e) { fuzzFail++; if (fuzzFail < 5) console.error('FUZZ threw', fmt, iter, e.message); }
  }
}
ok(fuzzFail === 0, 'fuzz round trips (3000 iters x 3 formats)');

/* garbage input must never throw and nkValidate must always return issues */
const garbagePieces = ['-->', '00:00', '\n\n\n', 'WEBVTT', 'Dialogue:', '{', '}', '🎙'.repeat(50), '0:0:0.0', ',,,', 'Format:', '[Events]', 'null', ' '];
let garbageFail = 0;
for (let iter = 0; iter < 2000; iter++) {
  let s = '';
  const n = Math.floor(rand() * 8);
  for (let i = 0; i < n; i++) s += garbagePieces[Math.floor(rand() * garbagePieces.length)] + (rand() < 0.5 ? '\n' : ' ');
  try {
    NK.parse.srt(s); NK.parse.vtt(s); NK.parse.ass(s); NK.parse.txt(s);
    const v = NK.nkValidate(s);
    if (!Array.isArray(v.issues)) { garbageFail++; console.error('FUZZ validate missing issues', iter); }
  } catch (e) { garbageFail++; console.error('FUZZ garbage threw', iter, e.message); }
}
ok(garbageFail === 0, 'fuzz garbage inputs (2000 iters) never throw');

/* ---- file transcription planning/conversion (Phase H) ---- */
const TX = NK.transcribe;
ok(!!TX, 'NK.transcribe exists');
ok(/^https:\/\/cdn\.jsdelivr\.net\//.test(TX.ENGINE_URL) && TX.ENGINE_URL.includes('@3.7.2'), 'engine URL is pinned (Transformers.js 3.7.2 on jsDelivr)');
eq(TX.MODELS.length, 5, 'five models offered');
ok(TX.MODELS.every(m => /^(Xenova|onnx-community)\/whisper-/.test(m.id) && m.sizeMB > 0 && m.labelKey), 'model metadata complete');
ok(new Set(TX.MODELS.map(m => m.id)).size === TX.MODELS.length, 'model ids unique');
ok(TX.MODELS.every((m, i) => i === 0 || m.sizeMB > TX.MODELS[i - 1].sizeMB), 'model sizes ascend with capability');
eq(TX.MODELS[0].id, 'Xenova/whisper-tiny', 'smallest model stays the default (first entry)');
eq(TX.MODELS[TX.MODELS.length - 1].id, 'onnx-community/whisper-large-v3-turbo', 'largest model is large-v3-turbo');

/* inference backend choice: WebGPU when offered, WASM otherwise */
eq(TX.pickDevice(true), 'webgpu', 'pickDevice uses WebGPU when offered');
eq(TX.pickDevice(false), 'wasm', 'pickDevice falls back to WASM');
eq(TX.pickDevice(undefined), 'wasm', 'pickDevice unknown capability -> WASM');
eq(TX.pickDevice(null), 'wasm', 'pickDevice null capability -> WASM');
ok(TX.ENGINE_SIZE_MB > 0 && TX.SAMPLE_RATE === 16000 && TX.CHUNK_MS === 30000, 'transcribe constants');

/* chunk planning */
eq(TX.planChunks(0), [], 'planChunks zero duration');
eq(TX.planChunks(-5000), [], 'planChunks negative duration');
eq(TX.planChunks(NaN), [], 'planChunks NaN duration');
eq(TX.planChunks(Infinity), [], 'planChunks infinite duration is invalid instead of hanging');
eq(TX.planChunks(-Infinity), [], 'planChunks negative-infinite duration');
eq(TX.planChunks(11000), [{ startMs: 0, endMs: 11000 }], 'planChunks short file = one chunk');
eq(TX.planChunks(61000), [
  { startMs: 0, endMs: 30000 }, { startMs: 30000, endMs: 60000 }, { startMs: 60000, endMs: 61000 }
], 'planChunks 61s = 30+30+1');
eq(TX.planChunks(60000), [
  { startMs: 0, endMs: 30000 }, { startMs: 30000, endMs: 60000 }
], 'planChunks exact multiple has no empty tail');
eq(TX.planChunks(25000, 10000), [
  { startMs: 0, endMs: 10000 }, { startMs: 10000, endMs: 20000 }, { startMs: 20000, endMs: 25000 }
], 'planChunks custom chunk size');

/* whisper chunks -> cues */
eq(TX.chunksToCues([{ timestamp: [0, 2.5], text: ' Hello ' }, { timestamp: [2.5, 4], text: 'world' }], 0, 30000),
   [{ start: 0, end: 2500, text: 'Hello' }, { start: 2500, end: 4000, text: 'world' }],
   'chunksToCues basic conversion + trim');
eq(TX.chunksToCues([{ timestamp: [1, 2], text: 'x' }], 30000, 60000),
   [{ start: 31000, end: 32000, text: 'x' }], 'chunksToCues applies window offset');
eq(TX.chunksToCues([{ timestamp: [28, null], text: 'tail' }], 0, 30000),
   [{ start: 28000, end: 30000, text: 'tail' }], 'chunksToCues null end uses window end');
eq(TX.chunksToCues([{ timestamp: [28, null], text: 'tail' }], 0),
   [{ start: 28000, end: 30000, text: 'tail' }], 'chunksToCues null end without window defaults to +2s');
eq(TX.chunksToCues([{ timestamp: [0, 1], text: '   ' }, { timestamp: [1, 2], text: '' }], 0, 30000),
   [], 'chunksToCues drops empty segments');
eq(TX.chunksToCues([{ timestamp: [5, 5], text: 'zero' }], 0, 30000),
   [{ start: 5000, end: 5500, text: 'zero' }], 'chunksToCues enforces minimum cue length');
eq(TX.chunksToCues([{ timestamp: [29, 45], text: 'over' }], 0, 30000),
   [{ start: 29000, end: 30000, text: 'over' }], 'chunksToCues clamps end to window');
eq(TX.chunksToCues([{ timestamp: [-1, 2], text: 'overlap' }], 0, 30000),
   [{ start: 0, end: 2000, text: 'overlap' }], 'chunksToCues clamps start to window');
eq(TX.chunksToCues([{ timestamp: [35, 36], text: 'after' }], 0, 30000),
   [], 'chunksToCues drops segment starting after the window');
eq(TX.chunksToCues([{ timestamp: [30, 31], text: 'edge-after' }], 0, 30000),
   [], 'chunksToCues drops segment starting at the window end');
eq(TX.chunksToCues([{ timestamp: [-2, -1], text: 'before' }], 0, 30000),
   [], 'chunksToCues drops segment ending before the window');
eq(TX.chunksToCues([{ timestamp: [-1, 0], text: 'edge-before' }], 0, 30000),
   [], 'chunksToCues drops segment ending at the window start');
eq(TX.chunksToCues([{ timestamp: [3, 4], text: 'b' }, { timestamp: [1, 2], text: 'a' }], 0, 30000).map(c => c.text),
   ['a', 'b'], 'chunksToCues sorts by start');
eq(TX.chunksToCues(null, 0, 30000), [], 'chunksToCues null input');
eq(TX.chunksToCues(undefined), [], 'chunksToCues undefined input');
eq(TX.chunksToCues([{ text: 'no ts' }, { timestamp: ['x', 'y'], text: 'bad' }, null, 42], 0, 30000),
   [], 'chunksToCues skips malformed segments without throwing');
eq(TX.chunksToCues([{ timestamp: [0, 1], text: 'a' }, { timestamp: [0.5, 1.5], text: 'b' }], 0, 30000),
   [{ start: 0, end: 1000, text: 'a' }, { start: 1000, end: 1500, text: 'b' }],
   'chunksToCues resolves overlap using first cue precedence');
eq(TX.chunksToCues([{ timestamp: [0, 2], text: 'a' }, { timestamp: [0.5, 1], text: 'nested' }, { timestamp: [1.5, 2.5], text: 'tail' }], 0, 30000),
   [{ start: 0, end: 2000, text: 'a' }, { start: 2000, end: 2500, text: 'tail' }],
   'chunksToCues drops fully hidden nested cue and keeps visible tail');
eq(TX.chunksToCues([{ timestamp: [0, 1], text: 'a' }, { timestamp: [0, 1], text: 'duplicate' }], 0, 30000),
   [{ start: 0, end: 1000, text: 'a' }], 'chunksToCues drops fully hidden duplicate cue');
eq(TX.chunksToCues([{ timestamp: [0.1, 0.1], text: 'noise' }, { timestamp: [0.25, 1], text: 'speech' }], 0, 30000),
   [{ start: 100, end: 600, text: 'noise' }, { start: 600, end: 1000, text: 'speech' }],
   'chunksToCues zero-length extension cannot hide following cue');
eq(TX.chunksToCues([{ timestamp: [1e308, 1e308], text: 'x' }], 0),
   [], 'chunksToCues drops segment overflowing to Infinity');
eq(TX.chunksToCues([{ timestamp: [1e15, 1e15 + 10], text: 'x' }], 0),
   [], 'chunksToCues drops segment beyond MAX_SAFE_INTEGER ms');
eq(TX.chunksToCues([{ timestamp: [0, 1e308], text: 'x' }], 0),
   [], 'chunksToCues drops segment with non-finite converted end');
eq(TX.chunksToCues([{ timestamp: [1e308, 1e308], text: 'x' }, { timestamp: [0, 1], text: 'ok' }], 0),
   [{ start: 0, end: 1000, text: 'ok' }], 'chunksToCues keeps valid siblings when dropping overflow segment');
const overlapFreeCues = TX.chunksToCues([{ timestamp: [0, 1], text: 'a' }, { timestamp: [0.5, 1.5], text: 'b' }], 0, 30000);
eq(NK.validateCues(overlapFreeCues).map(i => i.code), ['issueShortDuration'],
   'chunksToCues overlap-normalized output has no issues beyond the short-cue advisory (second cue is 500ms)');

/* language mapping */
eq(TX.languageName('ja-JP'), 'japanese', 'languageName ja');
eq(TX.languageName('en-US'), 'english', 'languageName en');
eq(TX.languageName('fr-FR'), undefined, 'languageName unknown -> auto-detect');

/* ---- burned-in subtitle export planning (Phase I) ---- */
const BN = NK.burn;
ok(!!BN, 'NK.burn exists');
/* style mirrors the ASS export Default style: white text, black outline */
eq(BN.STYLE.color, '#ffffff', 'burn style text colour matches ASS primary');
eq(BN.STYLE.outlineColor, '#000000', 'burn style outline colour matches ASS outline');

/* cue lookup: same rule as the editor highlight (start <= t < end) */
const burnCues = [
  { start: 1000, end: 2500, text: 'a' },
  { start: 3000, end: 4500, text: 'b' }
];
eq(BN.cueAt(burnCues, 999), null, 'cueAt before first cue');
eq(BN.cueAt(burnCues, 1000).text, 'a', 'cueAt start is inclusive');
eq(BN.cueAt(burnCues, 2499).text, 'a', 'cueAt inside cue');
eq(BN.cueAt(burnCues, 2500), null, 'cueAt end is exclusive');
eq(BN.cueAt(burnCues, 3000).text, 'b', 'cueAt second cue');
eq(BN.cueAt([], 1000), null, 'cueAt empty list');
eq(BN.cueAt(null, 1000), null, 'cueAt null list');

/* mime selection via injected predicate */
eq(BN.pickMimeType(() => true), 'video/mp4', 'pickMimeType prefers mp4');
eq(BN.pickMimeType(m => m === 'video/webm'), 'video/webm', 'pickMimeType falls back to plain webm');
eq(BN.pickMimeType(m => m.indexOf('vp8') >= 0), 'video/webm;codecs=vp8,opus', 'pickMimeType vp8 before plain webm');
eq(BN.pickMimeType(() => false), null, 'pickMimeType none supported');
eq(BN.pickMimeType(null), null, 'pickMimeType missing predicate');
eq(BN.pickMimeType(() => { throw new Error('x'); }), null, 'pickMimeType throwing predicate');

/* output naming */
eq(BN.outputName('video/mp4'), 'subtitled.mp4', 'outputName mp4');
eq(BN.outputName('video/webm;codecs=vp9,opus'), 'subtitled.webm', 'outputName webm');
eq(BN.outputName(null), 'subtitled.webm', 'outputName default');

/* bitrate scales with pixels and is clamped */
eq(BN.videoBitrate(320, 180), 2500000, 'videoBitrate floor');
eq(BN.videoBitrate(1920, 1080), 10368000, 'videoBitrate 1080p');
eq(BN.videoBitrate(7680, 4320), 16000000, 'videoBitrate ceiling');
eq(BN.videoBitrate(0, 0), 2500000, 'videoBitrate zero size');

/* wrapping with a fake monospace measurer: char width = fontPx / 2 */
const fakeMeasure = (s, fontPx) => s.length * fontPx * 0.5;
eq(BN.wrapLines('abcdefghijklmnopqrstu', 100, 20, fakeMeasure),
   ['abcdefghij', 'klmnopqrst', 'u'], 'wrapLines wraps at measured width');
eq(BN.wrapLines('abcdefghij', 100, 20, fakeMeasure), ['abcdefghij'], 'wrapLines exact fit not wrapped');
eq(BN.wrapLines('ab\ncd', 100, 20, fakeMeasure), ['ab', 'cd'], 'wrapLines keeps explicit newlines');
eq(BN.wrapLines('', 100, 20, fakeMeasure), [''], 'wrapLines empty text');
eq(BN.wrapLines('short', 0, 20, fakeMeasure), ['short'], 'wrapLines no width limit');
eq(BN.wrapLines('short', 100, 20, null), ['short'], 'wrapLines no measurer');

/* layout at the ASS reference frame (384x288) must reproduce the ASS
   Default style numbers exactly: font 48, MarginV 10, outline 2. */
const layRef = BN.layout('テスト', 384, 288, fakeMeasure);
eq(layRef.fontPx, 48, 'layout fontPx at reference height = ASS Fontsize 48');
eq(layRef.marginV, 10, 'layout marginV at reference height = ASS MarginV 10');
eq(layRef.outlinePx, 2, 'layout outlinePx at reference size = ASS Outline 2');
eq(layRef.lines.length, 1, 'layout single line');
eq(layRef.lines[0].x, 192, 'layout centred horizontally');
eq(layRef.lines[0].y, 288 - 10 - Math.round(48 * 0.22), 'layout baseline above bottom margin');
const layTwo = BN.layout('one\ntwo', 384, 288, fakeMeasure);
eq(layTwo.lines.length, 2, 'layout two lines');
eq(layTwo.lines[1].y - layTwo.lines[0].y, layTwo.lineHeightPx, 'layout lines stack by lineHeight');
ok(layTwo.lines.every(l => l.y > 0 && l.y <= 288), 'layout baselines inside frame');
const lay720 = BN.layout('x', 1280, 720, fakeMeasure);
eq(lay720.fontPx, 120, 'layout fontPx scales with height (720 * 48/288)');
const layWrap = BN.layout('abcdefghijklmnopqrstu', 200, 288, fakeMeasure);
ok(layWrap.lines.length >= 2, 'layout wraps long text to frame width');

/* ---- NK.sanitizeState (restore entry guard) ---- */
ok(typeof NK.sanitizeState === 'function', 'NK.sanitizeState exists');
const emptyResult = { cues: [], cues2: [], dict: [], lang: null, format: null };
/* non-object inputs: empty result, never throws */
for (const nonObj of [null, undefined, 42, 'str', true, NaN, [], [1, 2]]) {
  let threw = false, r = null;
  try { r = NK.sanitizeState(nonObj); } catch (e) { threw = true; }
  ok(!threw, 'sanitizeState never throws for ' + JSON.stringify(nonObj));
  eq(r, emptyResult, 'sanitizeState non-object input -> empty result (' + JSON.stringify(nonObj) + ')');
}
eq(NK.sanitizeState({}), emptyResult, 'sanitizeState empty object -> empty result');
/* null-element cue dropped, valid cue kept */
const mixedCues = NK.sanitizeState({
  cues: [null, { start: 1000, end: 2000, text: 'ok' }]
});
eq(mixedCues.cues, [{ start: 1000, end: 2000, text: 'ok' }], 'null cue element dropped, valid cue kept');
/* string / number cue elements dropped */
eq(NK.sanitizeState({ cues: ['str', 42, true] }).cues, [], 'string/number/bool cue elements dropped');
/* non-finite or non-numeric start dropped */
eq(NK.sanitizeState({ cues: [{ start: Infinity, end: 1, text: 'x' }] }).cues, [], 'cue with start Infinity dropped');
eq(NK.sanitizeState({ cues: [{ start: NaN, end: 1, text: 'x' }] }).cues, [], 'cue with start NaN dropped');
eq(NK.sanitizeState({ cues: [{ start: '1000', end: 1, text: 'x' }] }).cues, [], 'cue with string start dropped');
eq(NK.sanitizeState({ cues: [{ start: true, end: 1, text: 'x' }] }).cues, [], 'cue with boolean start dropped');
eq(NK.sanitizeState({ cues: [{ start: 0, end: Infinity, text: 'x' }] }).cues, [], 'cue with end Infinity dropped');
eq(NK.sanitizeState({ cues: [{ start: 0, end: NaN, text: 'x' }] }).cues, [], 'cue with end NaN dropped');
eq(NK.sanitizeState({ cues: [{ start: 0, end: '2' }] }).cues, [], 'cue with string end dropped');
eq(NK.sanitizeState({ cues: [{ start: 1000.4, end: 2000.6, text: 'fraction' }] }).cues, [], 'cue with fractional millisecond times dropped');
eq(NK.sanitizeState({ cues: [{ start: 1000, end: 2000.5, text: 'fraction end' }] }).cues, [], 'cue with fractional millisecond end dropped');
/* out-of-range cue times dropped, zero-length and normal cues kept */
eq(NK.sanitizeState({ cues: [{ start: -5000, end: 1000, text: 'neg' }] }).cues, [], 'cue with negative start dropped');
eq(NK.sanitizeState({ cues: [{ start: 5000, end: 1000, text: 'rev' }] }).cues, [], 'cue with end before start dropped');
eq(NK.sanitizeState({ cues: [{ start: Number.MAX_SAFE_INTEGER + 1, end: Number.MAX_SAFE_INTEGER + 10, text: 'unsafe' }] }).cues, [], 'cue beyond exact millisecond range dropped');
eq(NK.sanitizeState({ cues: [{ start: Number.MAX_SAFE_INTEGER - 1, end: Number.MAX_SAFE_INTEGER, text: 'safe' }] }).cues,
   [{ start: Number.MAX_SAFE_INTEGER - 1, end: Number.MAX_SAFE_INTEGER, text: 'safe' }],
   'cue at exact millisecond range boundary kept');
eq(NK.sanitizeState({ cues: [{ start: 1000, end: 1000, text: 'zero' }, { start: 1000, end: 2000, text: 'ok' }] }).cues,
   [{ start: 1000, end: 1000, text: 'zero' }, { start: 1000, end: 2000, text: 'ok' }],
   'zero-length and normal cues kept');
/* dict: null elements and non-string from dropped */
eq(NK.sanitizeState({
  dict: [null, { from: 1, to: 'x' }, { from: 'a' }, { from: 'a', to: 5 }, { from: 'a', to: 'b' }]
}).dict, [{ from: 'a', to: 'b' }], 'dict null/non-string entries dropped, valid entry kept');
/* stage-1 UI languages are kept; unsupported languages are dropped */
eq(NK.sanitizeState({ lang: 'fr' }).lang, 'fr', "lang 'fr' kept");
eq(NK.sanitizeState({ lang: 'en' }).lang, 'en', "lang 'en' kept");
eq(NK.sanitizeState({ lang: 'ja' }).lang, 'ja', "lang 'ja' kept");
eq(NK.sanitizeState({ lang: '' }).lang, null, 'lang empty string -> null');
for (const uiLang of ['es', 'de', 'pt', 'ko', 'zh-Hans', 'zh-Hant', 'it', 'ru', 'uk', 'pl', 'nl', 'hi', 'id', 'th', 'vi', 'ar', 'tr']) {
  eq(NK.sanitizeState({ lang: uiLang }).lang, uiLang, 'lang ' + uiLang + ' kept');
}
eq(NK.sanitizeState({ lang: 'xx' }).lang, null, "lang 'xx' -> null");
for (const saveFormat of ['srt', 'vtt', 'ass', 'txt']) {
  eq(NK.sanitizeState({ format: saveFormat }).format, saveFormat, 'format ' + saveFormat + ' kept');
}
for (const badFormat of ['', 'xml', 42, null, true]) {
  eq(NK.sanitizeState({ format: badFormat }).format, null, 'format ' + JSON.stringify(badFormat) + ' -> null');
}
/* per-string text caps: exactly 1000 chars is kept; one char over makes the
   containing element invalid, so the whole cue or dictionary entry is dropped
   rather than truncating user text into a different meaning. */
const textCapAt = 'x'.repeat(1000);
const textCapOver = 'x'.repeat(1001);
eq(NK.sanitizeState({ cues: [{ start: 0, end: 1, text: textCapAt }] }).cues,
   [{ start: 0, end: 1, text: textCapAt }], 'cue text exactly 1000 chars kept');
eq(NK.sanitizeState({ cues2: [{ start: 0, end: 1, text: textCapAt }] }).cues2,
   [{ start: 0, end: 1, text: textCapAt }], 'cues2 text exactly 1000 chars kept');
eq(NK.sanitizeState({ cues: [{ start: 0, end: 1, text: textCapOver }] }).cues,
   [], 'cue text over 1000 chars drops the cue');
eq(NK.sanitizeState({ cues2: [{ start: 0, end: 1, text: textCapOver }] }).cues2,
   [], 'cues2 text over 1000 chars drops the cue');
const capTextSibling = NK.sanitizeState({ cues: [
  { start: 0, end: 1, text: textCapOver },
  { start: 2, end: 3, text: 'valid after overlong' }
] }).cues;
eq(capTextSibling, [{ start: 2, end: 3, text: 'valid after overlong' }], 'valid cue after overlong cue text kept');
eq(NK.sanitizeState({ dict: [{ from: textCapAt, to: textCapAt }] }).dict,
   [{ from: textCapAt, to: textCapAt }], 'dict strings exactly 1000 chars kept');
eq(NK.sanitizeState({ dict: [{ from: textCapOver, to: 'ok' }] }).dict,
   [], 'dict entry with from over 1000 chars dropped');
eq(NK.sanitizeState({ dict: [{ from: 'ok', to: textCapOver }] }).dict,
   [], 'dict entry with to over 1000 chars dropped');
const capDictSibling = NK.sanitizeState({ dict: [
  { from: 'ok', to: textCapOver },
  { from: 'valid', to: 'after overlong' }
] }).dict;
eq(capDictSibling, [{ from: 'valid', to: 'after overlong' }], 'valid dict entry after overlong string kept');

/* missing text -> '' */
eq(NK.sanitizeState({ cues: [{ start: 0, end: 1 }] }).cues, [{ start: 0, end: 1, text: '' }], 'cue without text gets empty string');
eq(NK.sanitizeState({ cues: [{ start: 0, end: 1, text: null }] }).cues, [{ start: 0, end: 1, text: '' }], 'cue with null text gets empty string');
eq(NK.sanitizeState({ cues: [{ start: 0, end: 1, text: 7 }] }).cues, [{ start: 0, end: 1, text: '7' }], 'cue with numeric text is String()-coerced');
/* fresh copies: originals not returned */
const origCue = { start: 0, end: 1, text: 'x' };
const origEntry = { from: 'a', to: 'b' };
const san = NK.sanitizeState({ cues: [origCue], cues2: [origCue], dict: [origEntry] });
ok(san.cues[0] !== origCue, 'sanitized cue is a fresh object');
ok(san.dict[0] !== origEntry, 'sanitized dict entry is a fresh object');
/* non-array cues/cues2/dict -> empty arrays */
eq(NK.sanitizeState({ cues: 'nope', cues2: 42, dict: {} }), emptyResult, 'non-array fields fall back to empty');
/* count caps: keep the first valid entries, never let invalid entries consume the cap */
function makeValidCues(n, prefix) {
  const arr = [];
  for (let i = 0; i < n; i++) arr.push({ start: i * 1000, end: i * 1000 + 500, text: prefix + i });
  return arr;
}
function makeValidDict(n) {
  const arr = [];
  for (let i = 0; i < n; i++) arr.push({ from: 'from' + i, to: 'to' + i });
  return arr;
}
const capCuesInput = makeValidCues(10001, 'c');
const capCues = NK.sanitizeState({ cues: capCuesInput }).cues;
eq(capCues.length, 10000, 'cues capped at 10000 entries');
eq(capCues[0], { start: 0, end: 500, text: 'c0' }, 'cues cap keeps first entry');
eq(capCues[9999], { start: 9999000, end: 9999500, text: 'c9999' }, 'cues cap keeps entry 10000');
ok(!capCues.some(c => c.text === 'c10000'), 'cues beyond cap dropped');
const capCues2Input = makeValidCues(10001, 'c2-');
const capCues2 = NK.sanitizeState({ cues2: capCues2Input }).cues2;
eq(capCues2.length, 10000, 'cues2 capped at 10000 entries');
eq(capCues2[0], { start: 0, end: 500, text: 'c2-0' }, 'cues2 cap keeps first entry');
eq(capCues2[9999], { start: 9999000, end: 9999500, text: 'c2-9999' }, 'cues2 cap keeps entry 10000');
ok(!capCues2.some(c => c.text === 'c2-10000'), 'cues2 beyond cap dropped');
const capDictInput = makeValidDict(1001);
const capDict = NK.sanitizeState({ dict: capDictInput }).dict;
eq(capDict.length, 1000, 'dict capped at 1000 entries');
eq(capDict[0], { from: 'from0', to: 'to0' }, 'dict cap keeps first entry');
eq(capDict[999], { from: 'from999', to: 'to999' }, 'dict cap keeps entry 1000');
ok(!capDict.some(d => d.from === 'from1000'), 'dict beyond cap dropped');
const invalidThenValidDict = [null, { from: 1, to: 'bad' }, { from: 'bad', to: textCapOver }]
  .concat(makeValidDict(1001));
const capMixedDict = NK.sanitizeState({ dict: invalidThenValidDict }).dict;
eq(capMixedDict.length, 1000, 'invalid dict elements do not consume the cap');
eq(capMixedDict[0], { from: 'from0', to: 'to0' }, 'first valid dict entry kept after invalid elements');
eq(capMixedDict[999], { from: 'from999', to: 'to999' }, 'valid dict entry 1000 kept after invalid elements');
ok(!capMixedDict.some(d => d.from === 'from1000'), 'valid dict entry beyond cap dropped after invalid elements');
const invalidThenValidCues = [null, { start: 'bad', end: 1, text: 'bad' }, { start: -1, end: 1, text: 'bad' },
  { start: 0, end: 1, text: textCapOver }]
  .concat(makeValidCues(10001, 'v'));
const capMixedCues = NK.sanitizeState({ cues: invalidThenValidCues }).cues;
eq(capMixedCues.length, 10000, 'invalid cue elements do not consume the cap');
eq(capMixedCues[0], { start: 0, end: 500, text: 'v0' }, 'first valid cue kept after invalid elements');
eq(capMixedCues[9999], { start: 9999000, end: 9999500, text: 'v9999' }, 'valid cue 10000 kept after invalid elements');
ok(!capMixedCues.some(c => c.text === 'v10000'), 'valid cue beyond cap dropped after invalid elements');
const exactCuesInput = makeValidCues(10000, 'exact-c');
const exactCues2Input = makeValidCues(10000, 'exact-c2-');
const exactDictInput = makeValidDict(1000);
const exactCapped = NK.sanitizeState({ cues: exactCuesInput, cues2: exactCues2Input, dict: exactDictInput });
ok(cueEq(exactCapped.cues, exactCuesInput), 'exactly 10000 cues all kept');
ok(cueEq(exactCapped.cues2, exactCues2Input), 'exactly 10000 cues2 entries all kept');
eq(exactCapped.dict, exactDictInput, 'exactly 1000 dict entries all kept');

const persistenceSection = html.match(/\/\* ---------- persistence \(localStorage only; nothing leaves the device\) ---------- \*\/[\s\S]*?\/\* ---------- cue tables ---------- \*\//);
ok(!!persistenceSection, 'persistence section found in UI script');
ok(html.indexOf("$('selFormat').addEventListener('change', persistSoon);") >= 0, 'save format selector changes are persisted');
function makePersistenceHarness(saved, selectedFormat) {
  const data = {};
  if (saved !== null && saved !== undefined) data['nukamiso.state.v1'] = saved;
  const body = `
    var lang = 'ja';
    var state = { cues: [], cues2: [], current: -1, mediaURL: null, mediaFile: null };
    var elements = { selFormat: { value: selectedFormat }, asrStatus: { textContent: '' } };
    var $ = function (id) { return elements[id]; };
    var localStorage = {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); }
    };
    function flash() {}
    function t(k) { return k; }
  ` + (persistenceSection ? persistenceSection[0] : '') + `
    ;return { state: state, elements: elements, data: data, persist: persist, restore: restore, getLang: function () { return lang; } };
  `;
  return (new Function('NK', 'data', 'selectedFormat', body))(NK, data, selectedFormat || 'srt');
}
const persistHarness = makePersistenceHarness(null, 'srt');
persistHarness.state.cues = [{ start: 1000, end: 2500, text: 'kept cue' }];
persistHarness.elements.selFormat.value = 'vtt';
persistHarness.persist();
eq(JSON.parse(persistHarness.data['nukamiso.state.v1']).format, 'vtt', 'persist stores the selected save format');
const restoreFormatHarness = makePersistenceHarness(JSON.stringify({
  cues: [{ start: 1000, end: 2500, text: 'restored cue' }],
  cues2: [], dict: [], lang: 'ja', format: 'ass'
}), 'srt');
restoreFormatHarness.restore();
eq(restoreFormatHarness.elements.selFormat.value, 'ass', 'restore applies the saved format');
eq(restoreFormatHarness.state.cues, [{ start: 1000, end: 2500, text: 'restored cue' }], 'restore with saved format still restores cues');
const badFormatHarness = makePersistenceHarness(JSON.stringify({ cues: [], format: 'bogus' }), 'srt');
badFormatHarness.restore();
eq(badFormatHarness.elements.selFormat.value, 'srt', 'invalid saved format leaves the default format unchanged');

/* ---- cue table time-input undo/redo regression harness ---- */
const cueTableSection = html.match(/\/\* ---------- cue tables ---------- \*\/[\s\S]*?\/\* ---------- dictionary UI ---------- \*\//);
ok(!!cueTableSection, 'cue table section found in UI script');
function makeFakeElement(tag) {
  const el = {
    tagName: String(tag).toUpperCase(), children: [], listeners: {}, style: {},
    className: '', type: '', value: '', textContent: '', disabled: false,
    appendChild: function (child) { this.children.push(child); child.parentNode = this; return child; },
    addEventListener: function (type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  };
  Object.defineProperty(el, 'innerHTML', {
    get: function () { return ''; },
    set: function (v) { if (v === '') this.children = []; else throw new Error('fake DOM only supports clearing innerHTML'); }
  });
  return el;
}
function makeCueTableHarness() {
  const body = `
    var state = { cues: [{ start: 1000, end: 2000, text: 'alpha' }], cues2: [], current: -1 };
    var mediaEl = { duration: 0 };
    var elements = { cueBody: makeElement('tbody'), cueBody2: makeElement('tbody') };
    var $ = function (id) { return elements[id]; };
    var document = { createElement: function (tag) { return makeElement(tag); } };
    var persistCount = 0;
    function persistSoon() { persistCount++; }
    function t(k) { return k; }
  ` + (cueTableSection ? cueTableSection[0] : '') + `
    function fire(el, type, props) {
      var ev = props || {}; ev.type = type; ev.target = el;
      (el.listeners[type] || []).forEach(function (fn) { fn(ev); });
    }
    renderCues(elements.cueBody, state.cues, true);
    return { state: state, tbody: elements.cueBody, fire: fire, persistCount: function () { return persistCount; },
      render: function () { renderCues(elements.cueBody, state.cues, true); } };
  `;
  return (new Function('NK', 'makeElement', body))(NK, makeFakeElement);
}
const timeUndoHarness = makeCueTableHarness();
const timeUndoRow = timeUndoHarness.tbody.children[0];
const startTimeInput = timeUndoRow.children[0].children[0];
const endTimeInput = timeUndoRow.children[1].children[0];
startTimeInput.value = '00:00:01,500';
timeUndoHarness.fire(startTimeInput, 'change');
eq(timeUndoHarness.state.cues[0].start, 1500, 'time change commits start time baseline');
startTimeInput.value = '00:00:01,000';
timeUndoHarness.fire(startTimeInput, 'input', { inputType: 'historyUndo' });
eq(timeUndoHarness.state.cues[0].start, 1000, 'native undo in start time input commits without blur');
startTimeInput.value = '00:00:01,500';
timeUndoHarness.fire(startTimeInput, 'input', { inputType: 'historyRedo' });
eq(timeUndoHarness.state.cues[0].start, 1500, 'native redo in start time input commits without blur');
startTimeInput.value = '00:00:01,250';
timeUndoHarness.fire(startTimeInput, 'input', { inputType: 'insertText' });
eq(timeUndoHarness.state.cues[0].start, 1500, 'ordinary typing in time input still waits for change commit');
endTimeInput.value = '00:00:02,500';
timeUndoHarness.fire(endTimeInput, 'change');
endTimeInput.value = '00:00:02,000';
timeUndoHarness.fire(endTimeInput, 'input', { inputType: 'historyUndo' });
eq(timeUndoHarness.state.cues[0].end, 2000, 'native undo in end time input commits without blur');
const brokenTimeDisplayHarness = makeCueTableHarness();
brokenTimeDisplayHarness.state.cues = [
  { start: -1, end: 1000, text: 'negative' },
  { start: NaN, end: NaN, text: 'nan' },
  { start: Infinity, end: Infinity, text: 'infinite' },
  { start: Number.MAX_SAFE_INTEGER + 2000, end: Number.MAX_SAFE_INTEGER + 2000, text: 'beyond safe' },
  { start: 0.5, end: 1500.5, text: 'fractional' },
  { start: '1000', end: '2000', text: 'strings' },
  { start: 1000, end: 2000, text: 'valid' }
];
brokenTimeDisplayHarness.render();
eq(brokenTimeDisplayHarness.tbody.children.map(row => [
  row.children[0].children[0].value,
  row.children[1].children[0].value
]), [
  ['', '00:00:01,000'],
  ['', ''],
  ['', ''],
  ['', ''],
  ['', ''],
  ['', ''],
  ['00:00:01,000', '00:00:02,000']
], 'cue time inputs blank unsafe values without hiding valid times');

const shiftButtonSection = html.match(/\$\('btnShift'\)\.addEventListener\('click', function \(\) \{[\s\S]*?\n  \}\);/);
ok(!!shiftButtonSection, 'shift button handler section found in UI script');
function makeShiftButtonHarness(inputValue) {
  const body = `
    var state = { cues: [{ start: 1000, end: 2000, text: 'alpha' }] };
    var captured = { calls: 0, isMain: null, cues: null };
    var btnShift = { listeners: {}, addEventListener: function (type, fn) { this.listeners[type] = fn; } };
    var elements = { btnShift: btnShift, shiftSec: { value: inputValue } };
    var $ = function (id) { return elements[id]; };
    function setCues(isMain, cues) { captured.calls++; captured.isMain = isMain; captured.cues = cues; }
  ` + (shiftButtonSection ? shiftButtonSection[0] : '') + `
    btnShift.listeners.click();
    return captured;
  `;
  return (new Function('NK', 'inputValue', body))(NK, inputValue);
}
const goodShiftHarness = makeShiftButtonHarness('+0.5s');
eq(goodShiftHarness.cues, [{ start: 1500, end: 2500, text: 'alpha' }], 'shift button applies a well-formed seconds shift');
eq(goodShiftHarness.isMain, true, 'shift button updates the main cue track');
const junkShiftHarness = makeShiftButtonHarness('1junk');
eq(junkShiftHarness.calls, 0, 'shift button rejects trailing junk instead of applying its numeric prefix');

const asrButtonSection = html.match(/\$\('btnAsr'\)\.addEventListener\('click', function \(\) \{[\s\S]*?\n  \}\);/);
ok(!!asrButtonSection, 'speech recognition handler section found in UI script');
function makeAsrSeekHarness() {
  const body = `
    var captured = { cues: null, isMain: null };
    var mediaTime = 100000;
    var mediaEl = { duration: 120, currentTime: 100 };
    function mediaNowMs() { return mediaTime; }
    var recog = null, recogOn = false, recogBase = 0, recogStartPerf = 0, lastFinalAt = 0, recogInstance = null;
    var performance = { now: function () { return 0; } };
    function SR() {
      recogInstance = this;
      this.start = function () { };
      this.stop = function () { };
    }
    var btnAsr = {
      listeners: {},
      classList: { add: function () { }, remove: function () { } },
      querySelector: function () { return { textContent: '' }; },
      addEventListener: function (type, fn) { this.listeners[type] = fn; }
    };
    var elements = {
      btnAsr: btnAsr,
      selAsrLang: { value: 'en-US' },
      chkDictAuto: { checked: false },
      asrInterim: { textContent: '' },
      asrStatus: { textContent: '' }
    };
    var $ = function (id) { return elements[id]; };
    var state = { cues: [] };
    function setCues(isMain, cues) { captured.isMain = isMain; captured.cues = cues; state.cues = cues; }
    function t(k) { return k; }
  ` + (asrButtonSection ? asrButtonSection[0] : '') + `
    btnAsr.listeners.click();
    function finalResult(text) {
      var result = [{ transcript: text }];
      result.isFinal = true;
      recogInstance.onresult({ resultIndex: 0, results: [result] });
    }
    finalResult('x');
    mediaTime = 50000;
    finalResult('x');
    return captured;
  `;
  return (new Function('NK', body))(NK);
}
const asrSeekHarness = makeAsrSeekHarness();
eq(asrSeekHarness.isMain, true, 'speech recognition updates the main cue track');
eq(asrSeekHarness.cues[0], { start: 49200, end: 50000, text: 'x' }, 'speech recognition after a backward media seek keeps a positive in-timeline cue');
ok(asrSeekHarness.cues.every(c => c.end > c.start), 'speech recognition emits no zero-length or reversed cues across a backward seek');

/* ---- dictionary bulk-apply UI regression harness ---- */
const fileSubSection = html.match(/\$\('fileSub'\)\.addEventListener\('change', function \(\) \{[\s\S]*?\n  \}\);/);
const dictApplySection = html.match(/\$\('btnDictApply'\)\.addEventListener\('click', function \(\) \{[\s\S]*?\n  \}\);/);
const importIssuesHelperSection = html.match(/  function showImportIssuesForCues\(importIssues, cues\) \{[\s\S]*?\n  \}\n/);
ok(!!fileSubSection, 'subtitle import handler section found in UI script');
ok(!!dictApplySection, 'dictionary apply handler section found in UI script');
ok(!!importIssuesHelperSection, 'import issue revalidation helper found in UI script');
function makeDictImportHarness(documentText) {
  const body = `
    var captured = { cues: null, issues: null, isMain: null, format: null };
    var elements = { chkDictAuto: { checked: true }, selFormat: { value: 'srt' } };
    var fileSub = {
      files: [{ text: function () { return { then: function (fn) { fn(documentText); } }; } }],
      value: 'fixture.srt', listeners: {},
      addEventListener: function (type, fn) { this.listeners[type] = fn; }
    };
    var $ = function (id) { return id === 'fileSub' ? fileSub : elements[id]; };
    function setCues(isMain, cues) { captured.isMain = isMain; captured.cues = cues; }
    function showIssues(issues) { captured.issues = issues; }
  ` + (importIssuesHelperSection ? importIssuesHelperSection[0] : '') + (fileSubSection ? fileSubSection[0] : '') + `
    fileSub.listeners.change.call(fileSub);
    captured.format = elements.selFormat.value;
    return captured;
  `;
  return (new Function('NK', 'documentText', body))(NK, documentText);
}
const savedDictEntries = NK.dict.entries;
NK.dict.entries = [{ from: '0', to: 'X' }, { from: 'WEBVTT', to: 'BROKEN' }, { from: 'remove me', to: '' }];
const dictImportHarness = makeDictImportHarness('1\n00:00:01,000 --> 00:00:02,500\nremove me\n\n2\n00:00:03,000 --> 00:00:04,000\nbody text\n');
eq(dictImportHarness.cues, [
  { start: 1000, end: 2500, text: '' },
  { start: 3000, end: 4000, text: 'body text' }
], 'auto dictionary import changes only cue text and keeps empty cue rows');
ok(dictImportHarness.issues && dictImportHarness.issues.some(i => i.code === 'issueEmptyText' && i.cue === 0),
   'auto dictionary import surfaces a cue emptied by replacement');
const dictImportVttHarness = makeDictImportHarness('WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nremove me\n');
eq(dictImportVttHarness.cues, [{ start: 1000, end: 2500, text: '' }],
   'auto dictionary import leaves VTT header and timing lines outside replacement scope');
const dictImportUnknownHarness = makeDictImportHarness('remove me\n');
ok(dictImportUnknownHarness.issues && dictImportUnknownHarness.issues.some(i => i.code === 'issueUnknownFormat'),
   'post-replacement import revalidation keeps document-level issues');
ok(dictImportUnknownHarness.issues && dictImportUnknownHarness.issues.some(i => i.code === 'issueEmptyText'),
   'post-replacement import revalidation also applies to plain-text fallback cues');
const inputCapImportHarness = makeDictImportHarness(overCapSizedInput);
eq(inputCapImportHarness.cues.length, 0, 'subtitle import UI does not fall back to plain text for over-cap input');
ok(inputCapImportHarness.issues && inputCapImportHarness.issues.some(i => i.code === 'issueInputTooLarge'),
   'subtitle import UI surfaces the over-cap input issue');

/* pre-read file-size cap: a file over NK.MAX_INPUT_BYTES can never decode to
   at most IMPORT_INPUT_CAP chars (UTF-8 needs at most 3 bytes per char, plus
   a BOM), so the import handler rejects it from File.size alone and never
   reads it into a string. Files at the byte cap are still read and judged by
   the char cap. */
eq(NK.MAX_INPUT_BYTES, (IMPORT_INPUT_CAP + 1) * 3, 'byte cap is derived from the char cap');
const fileTooLargeIssue = NK.fileTooLargeIssue(NK.MAX_INPUT_BYTES + 1);
eq(fileTooLargeIssue.level, 'error', 'file-too-large issue is an error');
eq(fileTooLargeIssue.code, 'issueFileTooLarge', 'file-too-large issue code');
eq(fileTooLargeIssue.params, { limit: NK.MAX_INPUT_BYTES, total: NK.MAX_INPUT_BYTES + 1 }, 'file-too-large issue params');
eq(fileTooLargeIssue.message, 'Input file is too large (' + (NK.MAX_INPUT_BYTES + 1) + ' bytes > ' + NK.MAX_INPUT_BYTES + ' bytes).',
   'file-too-large issue keeps English message');
function makeSizedImportHarness(byteSize, documentText) {
  const body = `
    var captured = { cues: null, issues: null, textCalled: false };
    var elements = { chkDictAuto: { checked: true }, selFormat: { value: 'srt' } };
    var fileSub = {
      files: [{ size: byteSize, text: function () { captured.textCalled = true; return { then: function (fn) { fn(documentText); } }; } }],
      value: 'fixture.srt', listeners: {},
      addEventListener: function (type, fn) { this.listeners[type] = fn; }
    };
    var $ = function (id) { return id === 'fileSub' ? fileSub : elements[id]; };
    function setCues(isMain, cues) { captured.cues = cues; }
    function showIssues(issues) { captured.issues = issues; }
  ` + (importIssuesHelperSection ? importIssuesHelperSection[0] : '') + (fileSubSection ? fileSubSection[0] : '') + `
    fileSub.listeners.change.call(fileSub);
    return captured;
  `;
  return (new Function('NK', 'byteSize', 'documentText', body))(NK, byteSize, documentText);
}
const overByteCapHarness = makeSizedImportHarness(NK.MAX_INPUT_BYTES + 1, '1\n00:00:01,000 --> 00:00:02,000\nhello\n');
eq(overByteCapHarness.textCalled, false, 'over-byte-cap file is rejected before it is read');
eq(overByteCapHarness.cues, null, 'over-byte-cap file imports no cues');
ok(overByteCapHarness.issues && overByteCapHarness.issues.length === 1 && overByteCapHarness.issues[0].code === 'issueFileTooLarge',
   'over-byte-cap file surfaces only the file-too-large issue');
const atByteCapHarness = makeSizedImportHarness(NK.MAX_INPUT_BYTES, '1\n00:00:01,000 --> 00:00:02,000\nhello\n');
eq(atByteCapHarness.textCalled, true, 'file exactly at the byte cap is still read');
eq(atByteCapHarness.cues, [{ start: 1000, end: 2000, text: 'hello' }], 'file exactly at the byte cap imports normally');
function makeDictApplyHarness() {
  const body = `
    var state = { cues: [{ start: 1000, end: 2500, text: 'remove me' }, { start: 3000, end: 4000, text: 'body text' }] };
    var captured = { cues: null, issues: null, isMain: null };
    var btnDictApply = {
      listeners: {},
      addEventListener: function (type, fn) { this.listeners[type] = fn; }
    };
    var $ = function (id) { return id === 'btnDictApply' ? btnDictApply : null; };
    function setCues(isMain, cues) { captured.isMain = isMain; captured.cues = cues; }
    function showIssues(issues) { captured.issues = issues; }
  ` + (dictApplySection ? dictApplySection[0] : '') + `
    btnDictApply.listeners.click();
    return captured;
  `;
  return (new Function('NK', 'state', body))(NK);
}
const dictApplyHarness = makeDictApplyHarness();
eq(dictApplyHarness.cues, [
  { start: 1000, end: 2500, text: '' },
  { start: 3000, end: 4000, text: 'body text' }
], 'manual dictionary apply changes only cue text and keeps empty cue rows');
ok(dictApplyHarness.issues && dictApplyHarness.issues.some(i => i.code === 'issueEmptyText' && i.cue === 0),
   'manual dictionary apply surfaces a cue emptied by replacement');
NK.dict.entries = savedDictEntries;

/* ---- locale files and generated bundle (i18n stage 2) ---- */
const localeManifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', 'manifest.json'), 'utf8'));
const localeIds = localeManifest.locales.map(l => l.id);
eq(localeIds, ['ja', 'en', 'es', 'de', 'fr', 'pt', 'ko', 'zh-Hans', 'zh-Hant', 'it', 'ru', 'uk', 'pl', 'nl', 'hi', 'id', 'th', 'vi', 'ar', 'tr'], 'locale manifest lists the 20 stage-2 locales');
const localeData = {};
for (const id of localeIds) {
  localeData[id] = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', id + '.json'), 'utf8'));
}
const canonicalLocaleKeys = Object.keys(localeData.ja).sort();
eq(canonicalLocaleKeys.length, 95, 'canonical ja locale has 95 keys');
for (const id of localeIds) {
  eq(Object.keys(localeData[id]).sort(), canonicalLocaleKeys, 'locale key set matches ja: ' + id);
}
function localePlaceholders(s) {
  return Array.from(new Set((String(s).match(/\{[A-Za-z0-9_]+\}/g) || []))).sort().join(' ');
}
ok(localeIds.every(id => canonicalLocaleKeys.every(k =>
  typeof localeData[id][k] === 'string' && localeData[id][k].length > 0 &&
  localePlaceholders(localeData[id][k]) === localePlaceholders(localeData.ja[k])
)), 'all locale values are non-empty and preserve placeholders');
const htmlDataKeys = new Set();
for (const m of html.matchAll(/data-i18n(?:-ph)?="([^"]+)"/g)) htmlDataKeys.add(m[1]);
ok(Array.from(htmlDataKeys).every(k => canonicalLocaleKeys.includes(k)), 'every data-i18n key exists in the locale files');
const literalTranslationKeys = new Set();
for (const m of html.matchAll(/\btf?\('([^']+)'/g)) literalTranslationKeys.add(m[1]);
ok(Array.from(literalTranslationKeys).every(k => canonicalLocaleKeys.includes(k)), 'every literal t()/tf() key exists in the locale files');
const issueCodes = new Set();
for (const m of html.matchAll(/nkIssue\('[^']+',\s*'([^']+)'/g)) issueCodes.add(m[1]);
ok(Array.from(issueCodes).every(k => canonicalLocaleKeys.includes(k)), 'every validation issue code exists in the locale files');
ok(TX.MODELS.every(m => canonicalLocaleKeys.includes(m.labelKey)), 'every transcription model label key exists in the locale files');
const localeBuild = childProcess.spawnSync(process.execPath,
  [path.join(__dirname, '..', 'tools', 'build-locales.js'), '--check'],
  { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
eq(localeBuild.status, 0, 'embedded locale bundle is up to date' + (localeBuild.status ? ': ' + localeBuild.stderr : ''));

console.log('tests: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
