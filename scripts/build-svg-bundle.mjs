import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const DEFAULT_ASSETS_DIR = path.join(REPO_ROOT, 'assets', 'exercises');
const DEFAULT_OUT_PATH = path.join(REPO_ROOT, 'src', 'data', 'svgFrames.json');

const IGNORED_TOP_LEVEL_FILES = new Set(['manifest.json', 'ATTRIBUTION.md', 'LICENSE-ASSETS.md']);
const MAX_TOTAL_BYTES = 10_000_000; // 10 MB decimal cap (NFR-PERF-005)
const MAX_DIFF_KEYS_SHOWN = 10;

function compareUtf16(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseArgs(argv) {
  let check = false;
  let outPath = DEFAULT_OUT_PATH;
  let assetsDir = DEFAULT_ASSETS_DIR;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') {
      check = true;
    } else if (arg === '--out') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('Flag "--out" requires a file path argument.');
      }
      outPath = path.resolve(process.cwd(), value);
      i += 1;
    } else if (arg.startsWith('--out=')) {
      const value = arg.slice('--out='.length);
      if (!value) {
        throw new Error('Flag "--out=" requires a non-empty file path.');
      }
      outPath = path.resolve(process.cwd(), value);
    } else if (arg === '--assets-dir') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('Flag "--assets-dir" requires a directory path argument.');
      }
      assetsDir = path.resolve(process.cwd(), value);
      i += 1;
    } else if (arg.startsWith('--assets-dir=')) {
      const value = arg.slice('--assets-dir='.length);
      if (!value) {
        throw new Error('Flag "--assets-dir=" requires a non-empty directory path.');
      }
      assetsDir = path.resolve(process.cwd(), value);
    } else {
      throw new Error(
        `Unknown argument "${arg}". Usage: node scripts/build-svg-bundle.mjs [--check] [--out <path>] [--assets-dir <path>]`,
      );
    }
  }

  return { check, outPath, assetsDir };
}

function listFilesRecursively(rootDir, fail, currentDir = rootDir, result = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const relPosix = path.relative(rootDir, fullPath).split(path.sep).join('/');
    if (entry.isSymbolicLink()) {
      fail(`Symlink not permitted in assets directory: ${relPosix}`);
    } else if (entry.isDirectory()) {
      listFilesRecursively(rootDir, fail, fullPath, result);
    } else if (entry.isFile()) {
      result.push(relPosix);
    }
  }
  return result;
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

function validateAttributeBlock(attrSource, tagName, relPath, fail) {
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

function validateSvgContent(relPath, content, fail) {
  const stack = [];
  let rootTag = null;
  let rootClosed = false;
  let hasScript = false;
  let hasPrimaryMuscleLayer = false;
  let i = 0;

  while (i < content.length) {
    const lt = content.indexOf('<', i);
    if (lt === -1) {
      if (rootClosed && content.slice(i).trim().length > 0) {
        fail(`Unexpected trailing content after </svg>: ${relPath}`);
      }
      break;
    }

    if (stack.length === 0 && content.slice(i, lt).trim().length > 0) {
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

    const { hasPrimaryMuscleId } = validateAttributeBlock(attrSource, tagName, relPath, fail);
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
  if (/data:image\//i.test(content)) {
    fail(`Forbidden data:image/ payload in SVG: ${relPath}`);
  }
  if (!hasPrimaryMuscleLayer) {
    fail(`Missing <g id="primary-muscle-highlight"> layer: ${relPath}`);
  }
}

function validateManifestSchema(manifest, fail) {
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
    !manifest.missingSlugs.every((slug) => typeof slug === 'string')
  ) {
    fail('manifest.json missingSlugs must be an array of strings');
  }
  if (!isPlainObject(manifest.exercises)) {
    fail('manifest.json exercises must be an object');
  }
}

function formatDriftSummary(expectedBuffer, actualBuffer, expectedBundle) {
  const lines = [`expected ${expectedBuffer.byteLength} B, actual ${actualBuffer.byteLength} B`];

  const minLen = Math.min(expectedBuffer.byteLength, actualBuffer.byteLength);
  let firstDiff = minLen;
  for (let i = 0; i < minLen; i += 1) {
    if (expectedBuffer[i] !== actualBuffer[i]) {
      firstDiff = i;
      break;
    }
  }
  lines.push(`first byte difference at offset ${firstDiff}`);

  try {
    const actualBundle = JSON.parse(actualBuffer.toString('utf8'));
    if (isPlainObject(actualBundle) && isPlainObject(actualBundle.frames)) {
      if (actualBundle.schemaVersion !== expectedBundle.schemaVersion) {
        lines.push(
          `schemaVersion: actual=${JSON.stringify(actualBundle.schemaVersion)}, expected=${JSON.stringify(expectedBundle.schemaVersion)}`,
        );
      }
      if (actualBundle.exerciseCount !== expectedBundle.exerciseCount) {
        lines.push(
          `exerciseCount: actual=${actualBundle.exerciseCount}, expected=${expectedBundle.exerciseCount}`,
        );
      }
      if (actualBundle.frameCount !== expectedBundle.frameCount) {
        lines.push(
          `frameCount: actual=${actualBundle.frameCount}, expected=${expectedBundle.frameCount}`,
        );
      }

      const expectedKeys = Object.keys(expectedBundle.frames);
      const actualKeys = Object.keys(actualBundle.frames);
      const expectedKeySet = new Set(expectedKeys);
      const actualKeySet = new Set(actualKeys);

      const added = expectedKeys.filter((k) => !actualKeySet.has(k));
      const removed = actualKeys.filter((k) => !expectedKeySet.has(k));
      const changed = expectedKeys.filter(
        (k) => actualKeySet.has(k) && actualBundle.frames[k] !== expectedBundle.frames[k],
      );

      if (added.length > 0) {
        lines.push(`missing from bundle (${added.length}): ${formatKeyPreview(added)}`);
      }
      if (removed.length > 0) {
        lines.push(`extra in bundle (${removed.length}): ${formatKeyPreview(removed)}`);
      }
      if (changed.length > 0) {
        lines.push(`modified content (${changed.length}): ${formatKeyPreview(changed)}`);
      }
      if (added.length === 0 && removed.length === 0 && changed.length === 0) {
        lines.push('formatting or key-ordering drift detected (re-run build:svg-bundle)');
      }
    }
  } catch {
    lines.push('existing bundle is not valid JSON');
  }

  return lines;
}

function formatKeyPreview(keys) {
  const preview = keys.slice(0, MAX_DIFF_KEYS_SHOWN).join(', ');
  return keys.length > MAX_DIFF_KEYS_SHOWN ? `${preview}, ...` : preview;
}

function buildBundle(assetsDir) {
  const errors = [];
  const fail = (message) => errors.push(message);
  const manifestPath = path.join(assetsDir, 'manifest.json');

  if (!fs.existsSync(manifestPath)) {
    return { errors: [`Missing manifest file: ${manifestPath}`], bundle: null, rawBytes: 0 };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    return {
      errors: [`Could not parse manifest.json (${manifestPath}): ${err.message}`],
      bundle: null,
      rawBytes: 0,
    };
  }

  if (!isPlainObject(manifest)) {
    return {
      errors: ['manifest.json must contain a top-level JSON object'],
      bundle: null,
      rawBytes: 0,
    };
  }

  validateManifestSchema(manifest, fail);

  if (manifest.missingCount !== 0) {
    fail(`manifest.json must have missingCount === 0 (found ${manifest.missingCount})`);
  }
  if (Array.isArray(manifest.missingSlugs) && manifest.missingSlugs.length !== 0) {
    fail(
      `manifest.json must have empty missingSlugs (found [${manifest.missingSlugs.join(', ')}])`,
    );
  }
  if (manifest.coveredCount + manifest.missingCount !== manifest.catalogSize) {
    fail(
      `manifest.json count mismatch: coveredCount (${manifest.coveredCount}) + ` +
        `missingCount (${manifest.missingCount}) !== catalogSize (${manifest.catalogSize})`,
    );
  }

  const frames = {};
  const manifestPaths = new Set();
  let sortedSlugs = [];
  let manifestSumBytes = 0;
  let diskSumBytes = 0;
  let coveredCount = 0;

  if (isPlainObject(manifest.exercises)) {
    sortedSlugs = Object.keys(manifest.exercises).sort(compareUtf16);

    for (const slug of sortedSlugs) {
      const entry = manifest.exercises[slug];
      if (!isPlainObject(entry) || !Array.isArray(entry.frames)) {
        fail(`manifest.json invalid exercise entry: ${slug}`);
        continue;
      }
      if (entry.frames.length === 0) {
        fail(`Exercise "${slug}" has no frames in manifest.json`);
        continue;
      }
      coveredCount += 1;

      const seenFrameIndices = new Set();
      const normalizedFrames = [];

      for (const frame of entry.frames) {
        if (!isPlainObject(frame) || typeof frame.path !== 'string' || frame.path.length === 0) {
          fail(`manifest.json invalid frame entry under exercise "${slug}"`);
          continue;
        }
        const normPath = frame.path.replaceAll('\\', '/');
        if (
          normPath.startsWith('/') ||
          normPath.split('/').includes('..') ||
          !normPath.startsWith(`${slug}/`)
        ) {
          fail(`manifest.json illegal frame path for "${slug}": ${normPath}`);
          continue;
        }
        if (manifestPaths.has(normPath)) {
          fail(`manifest.json duplicate frame path: ${normPath}`);
          continue;
        }
        manifestPaths.add(normPath);

        if (!Number.isInteger(frame.frameIndex) || frame.frameIndex < 0) {
          fail(`manifest.json invalid frameIndex for "${normPath}": ${frame.frameIndex}`);
          continue;
        }
        if (seenFrameIndices.has(frame.frameIndex)) {
          fail(`manifest.json duplicate frameIndex ${frame.frameIndex} under "${slug}"`);
          continue;
        }
        seenFrameIndices.add(frame.frameIndex);

        const ext = path.extname(normPath).toLowerCase();
        if (frame.format !== 'svg' || ext !== '.svg') {
          fail(
            `Only .svg frames are permitted (found format="${frame.format}", ext="${ext}"): ${normPath}`,
          );
          continue;
        }
        if (!Number.isInteger(frame.bytes) || frame.bytes < 0) {
          fail(`manifest.json invalid byte size for "${normPath}": ${frame.bytes}`);
          continue;
        }
        manifestSumBytes += frame.bytes;
        normalizedFrames.push({
          normPath,
          frameIndex: frame.frameIndex,
          expectedBytes: frame.bytes,
        });
      }

      normalizedFrames.sort(
        (a, b) => a.frameIndex - b.frameIndex || compareUtf16(a.normPath, b.normPath),
      );

      for (const item of normalizedFrames) {
        const fullPath = path.join(assetsDir, item.normPath);
        if (!fs.existsSync(fullPath)) {
          fail(`Manifest frame missing from disk: ${item.normPath}`);
          continue;
        }
        const stat = fs.lstatSync(fullPath);
        if (stat.isSymbolicLink() || !stat.isFile()) {
          fail(`Manifest frame must be a regular file (not symlink/dir): ${item.normPath}`);
          continue;
        }
        if (stat.size !== item.expectedBytes) {
          fail(
            `Byte size mismatch for ${item.normPath}: disk=${stat.size} B, manifest=${item.expectedBytes} B`,
          );
        }
        diskSumBytes += stat.size;
        const content = fs.readFileSync(fullPath, 'utf8');
        validateSvgContent(item.normPath, content, fail);
        frames[item.normPath] = content;
      }
    }
  }

  if (coveredCount !== manifest.coveredCount) {
    fail(
      `manifest.json coveredCount (${manifest.coveredCount}) !== exercises with frames (${coveredCount})`,
    );
  }
  if (manifestPaths.size !== manifest.totalMediaFiles) {
    fail(
      `manifest.json totalMediaFiles (${manifest.totalMediaFiles}) !== summed frame entries (${manifestPaths.size})`,
    );
  }
  if (manifestSumBytes !== manifest.totalBytes) {
    fail(
      `manifest.json totalBytes (${manifest.totalBytes}) !== summed frame bytes (${manifestSumBytes})`,
    );
  }
  if (diskSumBytes !== manifest.totalBytes) {
    fail(`Total disk bytes (${diskSumBytes} B) !== manifest totalBytes (${manifest.totalBytes} B)`);
  }
  if (diskSumBytes > MAX_TOTAL_BYTES) {
    fail(
      `Raw media bundle exceeds 10 MB decimal cap (NFR-PERF-005): ${diskSumBytes} B > ${MAX_TOTAL_BYTES} B`,
    );
  }

  const diskFiles = listFilesRecursively(assetsDir, fail);
  for (const relPath of diskFiles) {
    if (IGNORED_TOP_LEVEL_FILES.has(relPath)) continue;
    if (!manifestPaths.has(relPath)) {
      const ext = path.extname(relPath).toLowerCase();
      if (ext !== '.svg') {
        fail(`Disallowed non-SVG file on disk: ${relPath}`);
      } else {
        fail(`Orphan SVG file on disk not listed in manifest.json: ${relPath}`);
      }
    }
  }

  const bundle = {
    schemaVersion: manifest.schemaVersion,
    exerciseCount: sortedSlugs.length,
    frameCount: Object.keys(frames).length,
    frames,
  };

  return { errors, bundle, rawBytes: diskSumBytes };
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`FAIL: ${err.message}`);
    process.exit(1);
  }

  const { errors, bundle, rawBytes } = buildBundle(options.assetsDir);
  if (errors.length > 0 || !bundle) {
    console.error(`FAIL: svg-bundle validation failed with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const serialized = `${JSON.stringify(bundle)}\n`;
  const expectedBuffer = Buffer.from(serialized, 'utf8');
  const displayOutPath = path.relative(REPO_ROOT, options.outPath) || options.outPath;

  if (options.check) {
    if (!fs.existsSync(options.outPath)) {
      console.error(
        `FAIL: SVG bundle missing at ${displayOutPath}. Run "pnpm run build:svg-bundle" to generate it.`,
      );
      process.exit(1);
    }
    const actualBuffer = fs.readFileSync(options.outPath);
    if (!expectedBuffer.equals(actualBuffer)) {
      const diffLines = formatDriftSummary(expectedBuffer, actualBuffer, bundle);
      console.error(
        `FAIL: SVG bundle drift detected at ${displayOutPath}. Run "pnpm run build:svg-bundle" to regenerate.`,
      );
      for (const line of diffLines) {
        console.error(`  - ${line}`);
      }
      process.exit(1);
    }
    console.log(
      `PASS: svg-bundle up to date (${bundle.exerciseCount} exercises, ${bundle.frameCount} frames, ` +
        `${rawBytes} B raw / ${expectedBuffer.byteLength} B bundled)`,
    );
    return;
  }

  fs.mkdirSync(path.dirname(options.outPath), { recursive: true });
  fs.writeFileSync(options.outPath, expectedBuffer);
  console.log(
    `PASS: wrote ${displayOutPath} (${bundle.exerciseCount} exercises, ${bundle.frameCount} frames, ` +
      `${rawBytes} B raw / ${expectedBuffer.byteLength} B bundled)`,
  );
}

main();
