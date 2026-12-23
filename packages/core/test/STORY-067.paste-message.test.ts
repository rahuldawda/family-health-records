// STORY-067 (developer tests): what a person pastes into "Use an invite" may be the whole message around the link. The link itself is checked exactly as before (parseInviteLink, unchanged).
import { describe, expect, it } from 'vitest';
import { parseInviteLink, parsePastedInvite } from '../src/invite-link.ts';

const TOKEN = 'A'.repeat(43);
const OTHER = 'B'.repeat(43);
const o = { allowedOrigins: ['https://fhr.example.test'] };
const link = `https://fhr.example.test/join#t=${TOKEN}`;
const paste = (s: string) => parsePastedInvite(s, o);

describe('STORY-067 a pasted invite message', () => {
  it.each([
    ['the bare link', link],
    ['the Android share text', `${link}\nThis invite is for someone 18 or older.`],
    ['the same text with the line break turned into a space', `${link} This invite is for someone 18 or older.`],
    ['CRLF and words before the link', `Join us\r\n${link}\r\nThis invite is for someone 18 or older.`],
    ['the same link twice', `${link}\n${link}`],
    ['one good link among other addresses', `See https://example.org/x and\n${link}`],
    ...['.', ',', ';', ':', '!', '?', ')'].map((ch): [string, string] => [`"${ch}" right after the link`, `Open ${link}${ch}`]),
    ['a closing bracket and a full stop after the link', `(see ${link}).`],
    ['three exclamation marks after the link', `${link}!!!`],
    ['the same link twice, one with a comma and one with a full stop', `${link}, or ${link}.`],
    ['a link broken over two lines, as before', `${link.slice(0, -10)}\n${link.slice(-10)}`],
  ])('STORY-067 accepts %s', (_n, text) => { expect(paste(text)).toEqual({ token: TOKEN }); });

  it.each([
    ['two different invite links', `${link}\nhttps://fhr.example.test/join#t=${OTHER}`],
    ['another origin', `https://evil.example.test/join#t=${TOKEN}\nThis invite is for someone 18 or older.`],
    ['the token in the query', `https://fhr.example.test/join?t=${TOKEN}\nhello`],
    ['another path', `https://fhr.example.test/x#t=${TOKEN} hello`],
    ['a long token', `${link}x hello`],
    ['words glued to the link', `${link}This invite is for someone 18 or older.`],
    ['a token one character short, with a full stop', `${link.slice(0, -1)}.`],
    ['a token one character long, with a full stop', `${link}A.`],
    ['".This" glued on', `${link}.This invite`],
    ['"-." after the link', `${link}-.`],
    ['an encoded full stop', `${link}%2E`],
    ['four full stops', `${link}....`],
    ['another origin with a full stop', `https://evil.example.test/join#t=${TOKEN}.`],
    ['http with a full stop', `http://fhr.example.test/join#t=${TOKEN}.`],
    ['a user-info address with a full stop', `https://a@fhr.example.test/join#t=${TOKEN}.`],
    ['the token in the query with a full stop', `https://fhr.example.test/join?t=${TOKEN}.`],
    ['two different links, one ending in a full stop', `${link}.\nhttps://fhr.example.test/join#t=${OTHER}`],
    ['no link', 'This invite is for someone 18 or older.'],
    ['nothing', ''],
  ])('STORY-067 refuses %s', (_n, text) => { expect(paste(text)).toBeNull(); });

  it('STORY-067 the check of a link that arrives from outside the app is no looser: a message is still not a link', () => {
    expect(parseInviteLink(`${link}\nThis invite is for someone 18 or older.`, o)).toBeNull();
    expect(parseInviteLink(`${link}.`, o)).toBeNull();
  });
});
