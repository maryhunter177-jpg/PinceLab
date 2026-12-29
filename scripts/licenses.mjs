// Fail closed for packages installed on this platform. This is an inventory check,
// not a replacement for reviewing bundled notices, assets or toolchain licenses.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'

const accepted = new Set([
  'MIT',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BSD-0-Clause',
  '0BSD',
  'ISC',
  'Zlib',
])
function allowed(spdx) {
  if (!spdx) return false
  // Nested expressions and exceptions require a manual review.
  return spdx
    .replace(/^\(([^()]+)\)$/, '$1')
    .split(/ OR |\//)
    .some((choice) => choice.split(' AND ').every((id) => accepted.has(id.trim())))
}
const visited = new Set()
const issues = []
function inspect(pkg, chain) {
  if (!allowed(pkg.license))
    issues.push([pkg.name + '@' + pkg.version, pkg.license ?? 'UNKNOWN', chain.join(' > ')])
}
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const queue = [[resolve('package.json'), []]]
while (queue.length) {
  const [file, chain] = queue.shift()
  if (visited.has(file)) continue
  visited.add(file)
  const pkg = read(file)
  if (chain.length) inspect(pkg, chain)
  const req = createRequire(file)
  const deps = {
    ...pkg.dependencies,
    ...pkg.optionalDependencies,
    ...(chain.length ? {} : pkg.devDependencies),
  }
  for (const name of Object.keys(deps)) {
    const paths = req.resolve.paths(name + '/package.json') ?? []
    const path = paths.map((base) => join(base, name, 'package.json')).find(existsSync)
    if (!path) {
      if (!pkg.optionalDependencies?.[name])
        throw Error('missing dependency ' + name + ' in ' + dirname(file))
      continue
    }
    queue.push([realpathSync(path), [...chain, name]])
  }
}
const meta = JSON.parse(
  execFileSync(
    'cargo',
    [
      'metadata',
      '--locked',
      '--offline',
      '--format-version',
      '1',
      '--filter-platform',
      'x86_64-pc-windows-msvc',
      '--manifest-path',
      'src-tauri/Cargo.toml',
    ],
    { maxBuffer: 32 * 1024 * 1024, encoding: 'utf8' },
  ),
)
const byId = new Map(meta.packages.map((p) => [p.id, p]))
const graph = new Map(meta.resolve.nodes.map((node) => [node.id, node.dependencies]))
queue.push([meta.resolve.root, []])
while (queue.length) {
  const [id, chain] = queue.shift()
  if (visited.has(id)) continue
  visited.add(id)
  if (chain.length) inspect(byId.get(id), chain)
  for (const dep of graph.get(id)) queue.push([dep, [...chain, byId.get(dep).name]])
}
console.log(visited.size - 2, 'packages checked,', issues.length, 'outside allowlist')
for (const issue of issues.sort()) console.error(issue.join(' | '))
if (issues.length) process.exitCode = 1
