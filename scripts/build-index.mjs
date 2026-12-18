#!/usr/bin/env node
/**
 * Build DSH plugin-market format 1 index.json from market.json and the
 * package.json of every listed plugin.
 *
 * A git source points at the last commit that touched the plugin directory.
 * Therefore plugin changes must be committed before this script is run.
 */

import { spawnSync } from 'node:child_process'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const checkOnly = process.argv.includes('--check')
const gitExecutable = process.env.GIT_EXECUTABLE || 'git'

function fail(message) {
  console.error(`build-index: ${message}`)
  process.exit(1)
}

async function exists(target) {
  try {
    await stat(target)
    return true
  } catch {
    return false
  }
}

function git(args) {
  const result = spawnSync(gitExecutable, args, {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim()
    throw new Error(`git ${args[0]} failed${detail ? `: ${detail}` : ''}`)
  }
  return result.stdout.trim()
}

async function readJson(relativePath) {
  const fullPath = path.join(root, relativePath)
  try {
    return JSON.parse(await readFile(fullPath, 'utf8'))
  } catch (error) {
    throw new Error(`cannot read ${relativePath}: ${error.message}`)
  }
}

function requireLocalizedText(value, field) {
  if (typeof value === 'string' && value.trim()) return
  if (value && typeof value === 'object' && typeof value.en === 'string' && value.en.trim()) return
  fail(`${field} must be a non-empty string or an object with a non-empty "en" string`)
}

if (!(await exists(path.join(root, '.git')))) fail('run this script inside the git checkout')

const config = await readJson('market.json')
const repoUrl = String(config.repositoryUrl || '').replace(/\/+$/, '')
if (!/^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(repoUrl)) {
  fail('market.json repositoryUrl must be an https://github.com/<owner>/<repo> URL')
}
const sourceUrl = String(config.sourceUrl || repoUrl).replace(/\/+$/, '')
if (!/^https:\/\/[^/\s]+\//.test(sourceUrl)) {
  fail('market.json sourceUrl must be an https URL')
}
requireLocalizedText(config.title, 'title')
requireLocalizedText(config.description, 'description')

const categories = config.metadata?.categories ?? {}
const labels = config.metadata?.labels ?? {}
const sortKeys = config.metadata?.sortKeys ?? {}
const plugins = []
const seenNames = new Set()
let indexFileBuilt = false

for (const item of config.plugins ?? []) {
  const folder = String(item.folder || '').replaceAll('\\', '/').replace(/\/+$/, '')
  if (!folder || folder.startsWith('/') || folder.split('/').includes('..')) {
    fail(`invalid plugin folder: ${JSON.stringify(item.folder)}`)
  }
  const packagePath = `${folder}/package.json`
  const pkg = await readJson(packagePath)
  if (typeof pkg.name !== 'string' || !pkg.name) fail(`${packagePath} has no package name`)
  if (seenNames.has(pkg.name)) fail(`duplicate plugin name: ${pkg.name}`)
  seenNames.add(pkg.name)
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(pkg.version)) {
    fail(`${pkg.name} has an invalid SemVer version: ${pkg.version}`)
  }
  if (typeof pkg.description !== 'string' || !pkg.description.trim()) {
    fail(`${pkg.name} has no package description`)
  }
  if (!pkg.dsh?.bundle?.patch) fail(`${pkg.name} does not declare dsh.bundle.patch`)
  if (typeof pkg.engines?.dsh !== 'string' || !pkg.engines.dsh.trim()) {
    fail(`${pkg.name} must declare engines.dsh`)
  }
  let icon = item.icon
  if (item.iconFile) {
    const iconBytes = await readFile(path.join(root, item.iconFile))
    const iconType = item.iconFile.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream'
    icon = `data:${iconType};base64,${iconBytes.toString('base64')}`
  }
  if (icon) {
    // A Git index source requires an absolute HTTPS icon URL or a data: URL.
    if (!/^(?:https:\/\/|data:)/.test(icon)) {
      fail(`icon for ${pkg.name} must be an absolute https: URL or a data: URL in a Git index: ${icon}`)
    }
  }
  if (item.category && !Object.hasOwn(categories, item.category)) fail(`unknown category: ${item.category}`)
  for (const label of item.labels ?? []) if (!Object.hasOwn(labels, label)) fail(`unknown label: ${label}`)
  for (const sortKey of Object.keys(item.sortKeys ?? {})) {
    if (!Object.hasOwn(sortKeys, sortKey)) fail(`unknown sort key: ${sortKey}`)
  }

  const dirty = git(['status', '--porcelain', '--', folder])
  if (dirty) fail(`uncommitted changes in ${folder}:\n${dirty}`)

  const commit = git(['log', '-1', '--format=%H', '--', folder])
  if (!/^[0-9a-f]{40}$/.test(commit)) fail(`${folder} has no 40-character git commit`)
  const committedPackage = JSON.parse(git(['show', `${commit}:${packagePath}`]))
  if (committedPackage.name !== pkg.name || committedPackage.version !== pkg.version) {
    fail(`${folder}: working package.json differs from commit ${commit}`)
  }
  const timestampText = git(['log', '-1', '--format=%ct', '--', folder])
  const publishTimestamp = Number(timestampText)
  if (!Number.isFinite(publishTimestamp) || publishTimestamp <= 0) fail(`invalid publish time for ${folder}`)

  requireLocalizedText(item.title, `${pkg.name} title`)
  requireLocalizedText(item.description, `${pkg.name} description`)
  const entry = {
    name: pkg.name,
    title: item.title,
    description: item.description,
    author: item.author ?? 'jeanvkk',
  }
  if (icon) entry.icon = icon
  if (item.homepage) entry.homepage = item.homepage
  if (item.repository) entry.repository = item.repository
  if (item.category || item.labels || item.sortKeys) {
    entry.metadata = {}
    if (item.category) entry.metadata.category = item.category
    if (item.labels?.length) entry.metadata.labels = item.labels
    if (item.sortKeys) entry.metadata.sortKeys = item.sortKeys
  }
  entry.versions = [{
    version: pkg.version,
    publishTimestamp,
    source: {
      type: 'git',
      url: sourceUrl,
      commit,
      path: folder,
    },
    engines: {
      dsh: pkg.engines.dsh,
    },
  }]
  plugins.push(entry)
  console.log(`  ${pkg.name}@${pkg.version} -> ${commit.slice(0, 12)} (${folder})`)
}

if (plugins.length === 0) fail('market.json contains no plugins')

const market = {
  format: 1,
  title: config.title,
  description: config.description,
  metadata: {
    categories,
    labels,
    sortKeys,
  },
  plugins,
}

const rendered = `${JSON.stringify(market, null, 2)}\n`
const target = path.join(root, 'index.json')
if (checkOnly) {
  let current = ''
  try {
    current = await readFile(target, 'utf8')
  } catch {
    // handled as an out-of-date file below
  }
  if (current !== rendered) fail('index.json is out of date; run npm run build-index')
  console.log('index.json is up to date')
} else {
  await writeFile(target, rendered, 'utf8')
  console.log(`wrote index.json with ${plugins.length} plugin(s)`)
}
