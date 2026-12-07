import { expect, test } from 'claude-code/testing'

import { cells, found, ofCall, imageNumbers, mediaPaths, pastedBytes, pngSize } from './media'

test('imageNumbers reads each tag once', () => {
  expect(imageNumbers('[Image #2] and [Image #10] and [Image #2]')).toEqual([2, 10])
})

test('mediaPaths resolves the paths a reply names and skips other text', () => {
  const text = 'Saved `out/chart.png` and **~/a.pdf**, see /tmp/x.JPG. Not notes.md.'
  expect(mediaPaths(text, '/work', '/home/me')).toEqual(['/work/out/chart.png', '/home/me/a.pdf', '/tmp/x.JPG'])
})

test('found reads a Read image, an MCP image block and a PDF', () => {
  expect(found({ type: 'image', file: { base64: 'AAAA', type: 'image/png' } })).toEqual([{ source: { data: 'AAAA' } }])
  expect(found({ content: [{ type: 'image', data: 'BBBB', mimeType: 'image/jpeg' }] })).toEqual([{ source: { data: 'BBBB' } }])
  expect(found({ type: 'pdf', file: { filePath: '/d/spec.pdf', base64: 'CCCC' } })).toEqual([{ source: { path: '/d/spec.pdf' }, label: 'spec.pdf' }])
  expect(found({ type: 'text', file: { filePath: '/d/a.ts', content: 'x' } })).toEqual([])
})

test('ofCall draws the file a Read names when its bytes were moved away', () => {
  const moved = { type: 'image', file: { base64: '[62424 base64 chars — image bytes moved to the REPL result]', type: 'image/png' } }
  expect(found(moved)).toEqual([])
  expect(ofCall('Read', { file_path: '/d/a.png' }, moved)).toEqual([{ source: { path: '/d/a.png' }, label: 'a.png' }])
  expect(ofCall('Read', { file_path: '/d/a.png' }, undefined)).toEqual([])
  expect(ofCall('Poll', {}, { content: [{ type: 'image', data: 'BBBB', mimeType: 'image/png' }] })).toEqual([])
  expect(ofCall('REPL', { code: '' }, { content: [{ type: 'image', data: 'BBBB', mimeType: 'image/png' }] })).toEqual([])
  expect(ofCall('Read', { file_path: '/d/a.ts' }, { type: 'text', file: { filePath: '/d/a.ts' } })).toEqual([])
})

test('cells keeps the aspect ratio, fits the box and never enlarges', () => {
  expect(cells({ width: 1600, height: 800 }, 100, 20)).toEqual({ columns: 90, rows: 20 })
  expect(cells({ width: 4000, height: 400 }, 100, 20)).toEqual({ columns: 100, rows: 4 })
  expect(cells({ width: 80, height: 80 }, 100, 20)).toEqual({ columns: 10, rows: 4 })
})

test('pngSize reads a PNG header and refuses other bytes', () => {
  const header = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 4, 234, 0, 0, 3, 46]
  expect(pngSize(btoa(String.fromCharCode(...header)))).toEqual({ width: 1258, height: 814 })
  expect(pngSize(btoa('x'.repeat(24)))).toBeUndefined()
})

test('pastedBytes pairs tags with image blocks in order', () => {
  const image = (data: string) => ({ type: 'image', source: { type: 'base64', media_type: 'image/png', data } })
  const messages = [
    { role: 'user', content: [{ type: 'text', text: '[Image #3] and [Image #4]' }, image('AAAA'), image('BBBB')] },
    { role: 'assistant', content: [{ type: 'text', text: '[Image #9]' }] },
    { role: 'user', content: [{ type: 'text', text: 'no image, [Image #5] was compacted away' }] },
  ]
  expect([...pastedBytes(messages)]).toEqual([[3, 'AAAA'], [4, 'BBBB']])
})
