// SPDX-License-Identifier: GPL-2.0-or-later
// A thing has one name on all pages of the settings window, the one it has in the menus too, and one spelling.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import test from 'node:test';

const folder = new URL('../../prefs/', import.meta.url);
/** What a person can read: text with a space or a capital in it. Names of keys have neither. */
const texts = readdirSync(folder).flatMap(file => {
    const code = readFileSync(new URL(file, folder), 'utf8').replace(/\/\*[^]*?\*\/|^\s*\/\/.*$/gm, '');
    return [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|`([^`]*)`/g)].map(m => m[1] ?? m[2])
        .filter(text => / |^[A-Z]/.test(text)).map(text => [file, text]);
});

test('names', () => {
    const NAMES = [
        [/show apps/gi, 'Show Apps'], [/show desktop/gi, 'Show Desktop'], [/quick settings/gi, 'Quick Settings'],
        [/system menu\b/gi, 'Quick Settings'], [/system icon/gi, 'status icon'],
    ];
    assert.ok(texts.length > 400);
    for (const [file, text] of texts) {
        for (const [pattern, name] of NAMES) {
            for (const [found] of text.matchAll(pattern))
                assert.equal(found, name, `${file}: “${text}”`);
        }
    }
});

test('British spelling', () => {
    for (const [file, text] of texts)
        assert.doesNotMatch(text, / .*\b(color|center|gray|behavior|minimize|maximize)|^(Color|Center|Behavior|Minimize|Maximize)/, file);
});
