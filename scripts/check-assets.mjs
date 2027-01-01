import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const ASSETS_DIR = path.join(REPO_ROOT, 'assets', 'exercises');
const MANIFEST_PATH = path.join(ASSETS_DIR, 'manifest.json');
const ATTRIBUTION_PATH = path.join(ASSETS_DIR, 'ATTRIBUTION.md');
const LICENSE_PATH = path.join(ASSETS_DIR, 'LICENSE-ASSETS.md');
const README_PATH = path.join(REPO_ROOT, 'README.md');

const IGNORED_TOP_LEVEL_FILES = new Set(['manifest.json', 'ATTRIBUTION.md', 'LICENSE-ASSETS.md']);
const ALLOWED_MEDIA_EXTENSIONS = new Set(['.svg', '.webp']);
const FORBIDDEN_MEDIA_EXTENSIONS = new Set(['.jpg', '.jpeg', '.gif', '.png']);

const MAX_TOTAL_BYTES = 10_000_000; // 10 MB decimal cap (NFR-PERF-005)
const SVG_WARN_BYTES = 20_000;
const SVG_MAX_BYTES = 200_000;
const WEBP_MAX_BYTES = 40_000;

const REQUIRED_LICENSE_TOKEN = 'CC BY-SA 4.0';
const REQUIRED_REPDB_CREDIT = 'Exercise data by RepDB (repdb.co)';

const args = new Set(process.argv.slice(2));
const strictSvgOnly = args.has('--strict-svg-only');
const requireMuscleLayer = args.has('--require-muscle-layer');

const errors = [];
const notes = [];

function fail(message) {
  errors.push(message);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function listFilesRecursively(rootDir, currentDir = rootDir, result = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      listFilesRecursively(rootDir, fullPath, result);
    } else if (entry.isFile()) {
      const relPosix = path.relative(rootDir, fullPath).split(path.sep).join('/');
      result.push(relPosix);
    } else if (entry.isSymbolicLink()) {
      const relPosix = path.relative(rootDir, fullPath).split(path.sep).join('/');
      fail(`Symlink not permitted in assets/exercises: ${relPosix}`);
    }
  }
  return result;
}

function validateAttributeBlock(attrSource, tagName, relPath) {
  let i = 0;
  let hasPrimaryMuscleId = false;
  const seenAttrs = new Set();

  while (i < attrSource.length) {
    while (i < attrSource.length && /\s/.test(attrSource[i])) i += 1;
    if (i >= attrSource.length) break;

    const nameStart = i;
    while (i < attrSource.length && /[A-Za-z0-9_:.-]/.test(attrSource[i])) i += 1;
    const attrName = attrSource.slice(nameStart, i);
    if (!attrName) {
      fail(`Malformed attribute syntax in <${tagName}>: ${relPath}`);
      return { hasPrimaryMuscleId };
    }
    if (seenAttrs.has(attrName)) {
      fail(`Duplicate XML attribute "${attrName}" in <${tagName}>: ${relPath}`);
    }
    seenAttrs.add(attrName);

    while (i < attrSource.length && /\s/.test(attrSource[i])) i += 1;
    if (attrSource[i] !== '=') {
      fail(`Attribute "${attrName}" missing "=" in <${tagName}>: ${relPath}`);
      return { hasPrimaryMuscleId };
    }
    i += 1;
    while (i < attrSource.length && /\s/.test(attrSource[i])) i += 1;

    const quote = attrSource[i];
    if (quote !== '"' && quote !== "'") {
      fail(`Attribute "${attrName}" value must be quoted in <${tagName}>: ${relPath}`);
      return { hasPrimaryMuscleId };
    }
    i += 1;
    const valStart = i;
    const valEnd = attrSource.indexOf(quote, i);
    if (valEnd === -1) {
      fail(`Unclosed quote for attribute "${attrName}" in <${tagName}>: ${relPath}`);
      return { hasPrimaryMuscleId };
    }
    const attrValue = attrSource.slice(valStart, valEnd);
    i = valEnd + 1;

    if (/^on[a-z]+$/i.test(attrName)) {
      fail(`Forbidden inline event handler "${attrName}" in <${tagName}>: ${relPath}`);
    }
    if (attrName.toLowerCase() === 'id' && attrValue === 'primary-muscle-highlight') {
      hasPrimaryMuscleId = true;
    }
    if (/data:image\//i.test(attrValue)) {
      fail(`Forbidden embedded data:image/ URI in "${attrName}" of <${tagName}>: ${relPath}`);
    }
  }

  return { hasPrimaryMuscleId };
}

function findTagEnd(source, startIndex) {
  let activeQuote = null;
  for (let i = startIndex; i < source.length; i += 1) {
    const ch = source[i];
    if (activeQuote !== null) {
      if (ch === activeQuote) activeQuote = null;
    } else if (ch === '"' || ch === "'") {
      activeQuote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

function validateSvg(relPath, content) {
  const stack = [];
  let rootTag = null;
  let rootClosed = false;
  let hasScript = false;
  let hasDataImageInImageTag = false;
  let hasPrimaryMuscleLayer = false;
  let i = 0;

  while (i < content.length) {
    const lt = content.indexOf('<', i);
    if (lt === -1) {
      const trailing = content.slice(i);
      if (rootClosed && trailing.trim().length > 0) {
        fail(`Unexpected trailing content after </svg>: ${relPath}`);
      }
      break;
    }

    const between = content.slice(i, lt);
    if (stack.length === 0 && between.trim().length > 0) {
      fail(`Unexpected text outside root <svg> element: ${relPath}`);
    }

    if (content.startsWith('<!--', lt)) {
      const endComment = content.indexOf('-->', lt + 4);
      if (endComment === -1) {
        fail(`Unclosed XML comment in SVG: ${relPath}`);
        return;
      }
      i = endComment + 3;
      continue;
    }

    if (content.startsWith('<?', lt)) {
      const endPi = content.indexOf('?>', lt + 2);
      if (endPi === -1) {
        fail(`Unclosed XML processing instruction in SVG: ${relPath}`);
        return;
      }
      i = endPi + 2;
      continue;
    }

    if (content.startsWith('<![CDATA[', lt)) {
      const endCdata = content.indexOf(']]>', lt + 9);
      if (endCdata === -1) {
        fail(`Unclosed CDATA section in SVG: ${relPath}`);
        return;
      }
      i = endCdata + 3;
      continue;
    }

    if (content.startsWith('<!', lt)) {
      const endDecl = content.indexOf('>', lt + 2);
      if (endDecl === -1) {
        fail(`Unclosed XML declaration in SVG: ${relPath}`);
        return;
      }
      i = endDecl + 1;
      continue;
    }

    const gt = findTagEnd(content, lt + 1);
    if (gt === -1) {
      fail(`Unclosed XML tag starting at offset ${lt}: ${relPath}`);
      return;
    }

    const rawTag = content.slice(lt + 1, gt);
    i = gt + 1;

    if (rawTag.startsWith('/')) {
      const closeName = rawTag.slice(1).trim();
      if (!/^[A-Za-z_][\w:.-]*$/.test(closeName)) {
        fail(`Malformed closing tag </${rawTag.slice(1)}>: ${relPath}`);
        return;
      }
      if (stack.length === 0) {
        fail(`Unexpected closing tag </${closeName}> with empty stack: ${relPath}`);
        return;
      }
      const expected = stack.pop();
      if (expected !== closeName) {
        fail(`Mismatched closing tag </${closeName}> (expected </${expected}>): ${relPath}`);
        return;
      }
      if (stack.length === 0) {
        rootClosed = true;
      }
      continue;
    }

    const selfClosing = rawTag.endsWith('/');
    const inner = selfClosing ? rawTag.slice(0, -1) : rawTag;
    const nameMatch = /^([A-Za-z_][\w:.-]*)([\s\S]*)$/.exec(inner);
    if (!nameMatch) {
      fail(`Malformed opening tag <${rawTag}>: ${relPath}`);
      return;
    }

    const [, tagName, attrSource] = nameMatch;
    if (rootClosed) {
      fail(`Multiple root elements found (<${tagName}> after </svg>): ${relPath}`);
      return;
    }
    if (rootTag === null) {
      rootTag = tagName;
      if (tagName !== 'svg') {
        fail(`SVG root element must be <svg>, found <${tagName}>: ${relPath}`);
      }
    }

    const lowerName = tagName.toLowerCase();
    if (lowerName === 'script') {
      hasScript = true;
    }
    if (lowerName === 'image' && /data:image\//i.test(attrSource)) {
      hasDataImageInImageTag = true;
    }

    const { hasPrimaryMuscleId } = validateAttributeBlock(attrSource, tagName, relPath);
    if (lowerName === 'g' && hasPrimaryMuscleId) {
      hasPrimaryMuscleLayer = true;
    }

    if (!selfClosing) {
      stack.push(tagName);
    } else if (stack.length === 0) {
      rootClosed = true;
    }
  }

  if (rootTag === null) {
    fail(`SVG file contains no root <svg> element: ${relPath}`);
  } else if (stack.length > 0) {
    fail(`Unclosed XML tags in SVG (${stack.map((t) => `<${t}>`).join(', ')}): ${relPath}`);
  }

  if (hasScript || /<script\b/i.test(content)) {
    fail(`Forbidden <script> tag in SVG: ${relPath}`);
  }
  if (hasDataImageInImageTag || /<image\b[^>]*data:image\//i.test(content)) {
    fail(`Forbidden base64 data:image/ inside <image> tag: ${relPath}`);
  }
  if (requireMuscleLayer && !hasPrimaryMuscleLayer) {
    fail(`Missing <g id="primary-muscle-highlight"> layer (--require-muscle-layer): ${relPath}`);
  }
}

function validateWebp(relPath, buffer, byteSize) {
  if (strictSvgOnly) {
    fail(`WebP file disallowed under --strict-svg-only: ${relPath}`);
  }
  if (byteSize < 12) {
    fail(`WebP file too small for RIFF/WEBP header (${byteSize} B): ${relPath}`);
    return;
  }
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff !== 'RIFF' || webp !== 'WEBP') {
    fail(`Invalid WebP magic header (expected RIFF....WEBP, got "${riff}"/"${webp}"): ${relPath}`);
  }
  if (byteSize > WEBP_MAX_BYTES) {
    fail(`WebP exceeds ${WEBP_MAX_BYTES} B per-file cap (${byteSize} B): ${relPath}`);
  }
}

function validateLicenseFiles(hasRepDb) {
  if (!fs.existsSync(ATTRIBUTION_PATH)) {
    fail('Missing required file: assets/exercises/ATTRIBUTION.md');
  } else {
    const attribution = fs.readFileSync(ATTRIBUTION_PATH, 'utf8');
    if (attribution.trim().length === 0) {
      fail('File is empty: assets/exercises/ATTRIBUTION.md');
    }
    if (!attribution.includes(REQUIRED_LICENSE_TOKEN)) {
      fail(`assets/exercises/ATTRIBUTION.md must contain "${REQUIRED_LICENSE_TOKEN}"`);
    }
    if (hasRepDb && !attribution.includes(REQUIRED_REPDB_CREDIT)) {
      fail(
        'assets/exercises/ATTRIBUTION.md must contain ' +
          `"${REQUIRED_REPDB_CREDIT}" while RepDB assets are present`,
      );
    }
  }

  if (!fs.existsSync(LICENSE_PATH)) {
    fail('Missing required file: assets/exercises/LICENSE-ASSETS.md');
  } else {
    const license = fs.readFileSync(LICENSE_PATH, 'utf8');
    if (license.trim().length === 0) {
      fail('File is empty: assets/exercises/LICENSE-ASSETS.md');
    }
    if (!license.includes(REQUIRED_LICENSE_TOKEN)) {
      fail(`assets/exercises/LICENSE-ASSETS.md must contain "${REQUIRED_LICENSE_TOKEN}"`);
    }
    if (hasRepDb && !license.includes(REQUIRED_REPDB_CREDIT)) {
      fail(
        'assets/exercises/LICENSE-ASSETS.md must contain ' +
          `"${REQUIRED_REPDB_CREDIT}" while RepDB assets are present`,
      );
    }
  }

  if (hasRepDb) {
    if (!fs.existsSync(README_PATH)) {
      fail('Missing root README.md required to carry RepDB attribution credit');
    } else {
      const readme = fs.readFileSync(README_PATH, 'utf8');
      if (!readme.includes(REQUIRED_REPDB_CREDIT)) {
        fail(`README.md must contain "${REQUIRED_REPDB_CREDIT}" while RepDB assets are present`);
      }
    }
  }
}

function validateManifestSchema(manifest) {
  const requiredFields = [
    'schemaVersion',
    'catalogSize',
    'coveredCount',
    'missingCount',
    'missingSlugs',
    'totalMediaFiles',
    'totalBytes',
    'exercises',
  ];
  for (const field of requiredFields) {
    if (!(field in manifest)) {
      fail(`manifest.json missing required top-level field: ${field}`);
    }
  }
  if (typeof manifest.schemaVersion !== 'string' || manifest.schemaVersion.length === 0) {
    fail('manifest.json schemaVersion must be a non-empty string');
  }
  const numericFields = [
    'catalogSize',
    'coveredCount',
    'missingCount',
    'totalMediaFiles',
    'totalBytes',
  ];
  for (const numField of numericFields) {
    if (!Number.isInteger(manifest[numField]) || manifest[numField] < 0) {
      fail(`manifest.json ${numField} must be a non-negative integer`);
    }
  }
  if (
    !Array.isArray(manifest.missingSlugs) ||
    !manifest.missingSlugs.every((s) => typeof s === 'string')
  ) {
    fail('manifest.json missingSlugs must be an array of strings');
  }
  if (!isPlainObject(manifest.exercises)) {
    fail('manifest.json exercises must be an object');
  }
}

function main() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error('FAIL: Missing assets/exercises/manifest.json');
    process.exit(1);
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (err) {
    console.error(`FAIL: Could not parse assets/exercises/manifest.json: ${err.message}`);
    process.exit(1);
  }

  if (!isPlainObject(manifest)) {
    console.error('FAIL: assets/exercises/manifest.json must contain a JSON object');
    process.exit(1);
  }

  validateManifestSchema(manifest);

  if (manifest.coveredCount + manifest.missingCount !== manifest.catalogSize) {
    fail(
      `manifest.json count mismatch: coveredCount (${manifest.coveredCount}) + ` +
        `missingCount (${manifest.missingCount}) !== catalogSize (${manifest.catalogSize})`,
    );
  }
  if (manifest.missingSlugs.length !== manifest.missingCount) {
    fail(
      `manifest.json missingSlugs length (${manifest.missingSlugs.length}) !== ` +
        `missingCount (${manifest.missingCount})`,
    );
  }
  if (strictSvgOnly && manifest.missingCount !== 0) {
    fail(
      `manifest.json has missingCount=${manifest.missingCount} ` +
        '(disallowed under --strict-svg-only)',
    );
  }

  const manifestFrames = new Map();
  let hasRepDb = false;
  let actualCovered = 0;
  let actualMissingSlugs = [];
  let manifestSumBytes = 0;

  if (isPlainObject(manifest.exercises)) {
    for (const [slug, entry] of Object.entries(manifest.exercises)) {
      if (!isPlainObject(entry) || !Array.isArray(entry.frames)) {
        fail(`manifest.json invalid exercise entry: ${slug}`);
        continue;
      }
      if (entry.source === 'repdb') {
        hasRepDb = true;
      }
      if (entry.frames.length === 0) {
        actualMissingSlugs.push(slug);
        continue;
      }
      actualCovered += 1;
      for (const frame of entry.frames) {
        if (!isPlainObject(frame) || typeof frame.path !== 'string' || frame.path.length === 0) {
          fail(`manifest.json invalid frame entry under exercise "${slug}"`);
          continue;
        }
        const normPath = frame.path.replaceAll('\\', '/');
        if (normPath.startsWith('/') || normPath.split('/').includes('..')) {
          fail(`manifest.json illegal frame path (path traversal): ${normPath}`);
          continue;
        }
        if (manifestFrames.has(normPath)) {
          fail(`manifest.json duplicate frame path: ${normPath}`);
          continue;
        }
        if (!Number.isInteger(frame.bytes) || frame.bytes < 0) {
          fail(`manifest.json invalid byte size for frame "${normPath}": ${frame.bytes}`);
        }
        const ext = path.extname(normPath).toLowerCase();
        if (frame.format !== 'svg' && frame.format !== 'webp') {
          fail(`manifest.json unsupported format "${frame.format}" for frame "${normPath}"`);
        } else if (ext !== `.${frame.format}`) {
          fail(
            `manifest.json format "${frame.format}" does not match ` +
              `extension "${ext}" for "${normPath}"`,
          );
        }
        manifestFrames.set(normPath, frame);
        if (Number.isInteger(frame.bytes) && frame.bytes >= 0) {
          manifestSumBytes += frame.bytes;
        }
      }
    }
  }

  if (actualCovered !== manifest.coveredCount) {
    fail(
      `manifest.json coveredCount (${manifest.coveredCount}) !== ` +
        `exercises with frames (${actualCovered})`,
    );
  }
  const declaredMissing = [...manifest.missingSlugs].sort();
  actualMissingSlugs = actualMissingSlugs.sort();
  if (declaredMissing.join(',') !== actualMissingSlugs.join(',')) {
    fail(
      `manifest.json missingSlugs [${declaredMissing.join(', ')}] !== ` +
        `zero-frame exercises [${actualMissingSlugs.join(', ')}]`,
    );
  }
  if (manifestFrames.size !== manifest.totalMediaFiles) {
    fail(
      `manifest.json totalMediaFiles (${manifest.totalMediaFiles}) !== ` +
        `summed frame entries (${manifestFrames.size})`,
    );
  }
  if (manifestSumBytes !== manifest.totalBytes) {
    fail(
      `manifest.json totalBytes (${manifest.totalBytes}) !== ` +
        `summed frame bytes (${manifestSumBytes})`,
    );
  }

  validateLicenseFiles(hasRepDb);

  const allDiskFiles = listFilesRecursively(ASSETS_DIR);
  const diskMediaFiles = new Set();
  let diskSumBytes = 0;
  let svgCount = 0;
  let webpCount = 0;
  let svgOverWarnCount = 0;
  let maxSvg = { bytes: 0, path: 'none' };
  let maxWebp = { bytes: 0, path: 'none' };

  for (const relPath of allDiskFiles) {
    if (IGNORED_TOP_LEVEL_FILES.has(relPath)) continue;

    const ext = path.extname(relPath).toLowerCase();
    if (FORBIDDEN_MEDIA_EXTENSIONS.has(ext)) {
      fail(`Forbidden image format "${ext}" found in assets/exercises: ${relPath}`);
    } else if (!ALLOWED_MEDIA_EXTENSIONS.has(ext)) {
      fail(`Unsupported file extension "${ext || '(none)'}" in assets/exercises: ${relPath}`);
    }

    diskMediaFiles.add(relPath);
    const fullPath = path.join(ASSETS_DIR, relPath);
    const stat = fs.statSync(fullPath);
    diskSumBytes += stat.size;

    const manifestEntry = manifestFrames.get(relPath);
    if (!manifestEntry) {
      fail(`Orphan media file on disk not listed in manifest.json: ${relPath}`);
    } else if (stat.size !== manifestEntry.bytes) {
      fail(
        `Byte size mismatch for ${relPath}: disk=${stat.size} B, manifest=${manifestEntry.bytes} B`,
      );
    }

    if (ext === '.svg') {
      svgCount += 1;
      if (stat.size > maxSvg.bytes) {
        maxSvg = { bytes: stat.size, path: relPath };
      }
      if (stat.size > SVG_WARN_BYTES) {
        svgOverWarnCount += 1;
      }
      if (stat.size > SVG_MAX_BYTES) {
        fail(`SVG exceeds ${SVG_MAX_BYTES} B per-file cap (${stat.size} B): ${relPath}`);
      }
      const content = fs.readFileSync(fullPath, 'utf8');
      validateSvg(relPath, content);
    } else if (ext === '.webp') {
      webpCount += 1;
      if (stat.size > maxWebp.bytes) {
        maxWebp = { bytes: stat.size, path: relPath };
      }
      const buffer = fs.readFileSync(fullPath);
      validateWebp(relPath, buffer, stat.size);
    }
  }

  for (const relPath of manifestFrames.keys()) {
    if (!diskMediaFiles.has(relPath)) {
      fail(`Manifest frame missing from disk: ${relPath}`);
    }
  }

  if (diskMediaFiles.size !== manifestFrames.size) {
    fail(
      `1:1 bijection violated: disk media files (${diskMediaFiles.size}) !== ` +
        `manifest frames (${manifestFrames.size})`,
    );
  }
  if (diskSumBytes !== manifest.totalBytes) {
    fail(
      `Total byte mismatch: disk sum (${diskSumBytes} B) !== ` +
        `manifest totalBytes (${manifest.totalBytes} B)`,
    );
  }
  if (diskSumBytes > MAX_TOTAL_BYTES) {
    fail(
      'Asset bundle exceeds 10 MB decimal cap (NFR-PERF-005): ' +
        `${diskSumBytes} B > ${MAX_TOTAL_BYTES} B`,
    );
  }

  if (svgOverWarnCount > 0) {
    notes.push(
      `info: ${svgOverWarnCount} SVG file(s) > ${SVG_WARN_BYTES / 1000} KB ` +
        '(optional SVGO pass tracked in ADR-002)',
    );
  }

  const totalMb = (diskSumBytes / 1_000_000).toFixed(3);
  const maxSvgKb = (maxSvg.bytes / 1000).toFixed(2);
  const maxWebpKb = (maxWebp.bytes / 1000).toFixed(2);
  const summaryLine =
    `assets: covered=${manifest.coveredCount}/${manifest.catalogSize} ` +
    `mediaFiles=${diskMediaFiles.size} (${svgCount} svg, ${webpCount} webp) ` +
    `totalBytes=${diskSumBytes} (${totalMb} MB / 10.000 MB) ` +
    `maxSvg=${maxSvgKb} KB (${maxSvg.path}) ` +
    `maxWebp=${maxWebpKb} KB (${maxWebp.path})`;

  if (errors.length > 0) {
    console.error(`FAIL: ${summaryLine}`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(`PASS: ${summaryLine}`);
  for (const note of notes) {
    console.log(`  - ${note}`);
  }
}

main();
