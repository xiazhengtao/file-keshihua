const fs = require("fs/promises");
const path = require("path");

const IGNORED_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "dist",
  "build",
  ".next",
  ".nuxt",
  ".cache",
  "coverage",
  "__pycache__"
]);

const MAX_NODES = 500000;
const MAX_CHILDREN_PER_DIR = Number.MAX_SAFE_INTEGER;

async function scanFolder(folderPath) {
  if (!folderPath || typeof folderPath !== "string") {
    throw new Error("No folder path was provided.");
  }

  const absolutePath = path.resolve(folderPath);
  const rootStat = await fs.stat(absolutePath);

  if (!rootStat.isDirectory()) {
    throw new Error("The selected path is not a folder.");
  }

  const scanState = { count: 0, truncated: false };
  const tree = await readNode(absolutePath, path.dirname(absolutePath), scanState);

  return {
    rootPath: absolutePath,
    generatedAt: new Date().toISOString(),
    truncated: scanState.truncated,
    nodeCount: scanState.count,
    tree
  };
}

async function readNode(targetPath, basePath, scanState) {
  scanState.count += 1;

  const node = await createNode(targetPath, basePath);
  const isDirectory = node.type === "directory";

  if (!isDirectory || scanState.count >= MAX_NODES) {
    if (scanState.count >= MAX_NODES) {
      scanState.truncated = true;
    }
    return node;
  }

  let entries = [];
  try {
    entries = await fs.readdir(targetPath, { withFileTypes: true });
  } catch (error) {
    node.error = error.message;
    return node;
  }

  const filteredEntries = entries.filter((entry) => !shouldIgnore(entry));
  const visibleEntries = filteredEntries
    .sort(sortEntries)
    .slice(0, MAX_CHILDREN_PER_DIR);

  if (filteredEntries.length > visibleEntries.length) {
    scanState.truncated = true;
  }

  for (const entry of visibleEntries) {
    const childPath = path.join(targetPath, entry.name);
    if (scanState.count >= MAX_NODES) {
      scanState.truncated = true;
      node.children.push(await readShallowNode(childPath, basePath, entry));
      continue;
    }

    try {
      node.children.push(await readNode(childPath, basePath, scanState));
    } catch (error) {
      node.children.push({
        id: childPath,
        name: entry.name,
        path: childPath,
        relativePath: path.relative(basePath, childPath),
        type: entry.isDirectory() ? "directory" : "file",
        extension: entry.isDirectory() ? "" : path.extname(entry.name).toLowerCase(),
        size: 0,
        createdAt: "",
        modifiedAt: "",
        error: error.message,
        children: []
      });
    }
  }

  node.size = node.children.reduce((total, child) => total + (Number.isFinite(child.size) ? child.size : 0), 0);
  return node;
}

async function createNode(targetPath, basePath) {
  const stat = await fs.stat(targetPath);
  const isDirectory = stat.isDirectory();
  const name = path.basename(targetPath) || targetPath;

  return {
    id: targetPath,
    name,
    path: targetPath,
    relativePath: path.relative(basePath, targetPath) || name,
    type: isDirectory ? "directory" : "file",
    extension: isDirectory ? "" : path.extname(targetPath).toLowerCase(),
    size: stat.size,
    createdAt: stat.birthtime.toISOString(),
    modifiedAt: stat.mtime.toISOString(),
    children: []
  };
}

async function readShallowNode(targetPath, basePath, entry) {
  try {
    const node = await createNode(targetPath, basePath);
    if (node.type === "directory") {
      node.truncated = true;
    }
    return node;
  } catch (error) {
    return {
      id: targetPath,
      name: entry.name,
      path: targetPath,
      relativePath: path.relative(basePath, targetPath),
      type: entry.isDirectory() ? "directory" : "file",
      extension: entry.isDirectory() ? "" : path.extname(entry.name).toLowerCase(),
      size: 0,
      createdAt: "",
      modifiedAt: "",
      error: error.message,
      children: []
    };
  }
}

async function renamePath(targetPath, newName) {
  assertTargetPath(targetPath);
  const cleanName = validateNewName(newName);
  const absolutePath = path.resolve(targetPath);
  const parentPath = path.dirname(absolutePath);
  const nextPath = path.join(parentPath, cleanName);
  const samePath = normalizeForCompare(absolutePath) === normalizeForCompare(nextPath);

  if (samePath && path.basename(absolutePath) === cleanName) {
    return { oldPath: absolutePath, newPath: absolutePath };
  }

  if (!samePath) {
    try {
      await fs.access(nextPath);
      throw new Error("A file or folder with that name already exists.");
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }
  }

  await fs.rename(absolutePath, nextPath);
  return { oldPath: absolutePath, newPath: nextPath };
}

function validateNewName(newName) {
  if (!newName || typeof newName !== "string") {
    throw new Error("Please enter a new name.");
  }

  const cleanName = newName.trim();
  if (!cleanName || cleanName === "." || cleanName === "..") {
    throw new Error("Please enter a valid name.");
  }

  if (/[<>:"/\\|?*\x00-\x1F]/.test(cleanName) || /[. ]$/.test(cleanName)) {
    throw new Error("The name contains characters that Windows cannot use.");
  }

  if (path.basename(cleanName) !== cleanName) {
    throw new Error("Please enter only a file or folder name, not a path.");
  }

  return cleanName;
}

function normalizeForCompare(targetPath) {
  return process.platform === "win32" ? targetPath.toLowerCase() : targetPath;
}

function shouldIgnore(entry) {
  return entry.isDirectory() && IGNORED_DIRS.has(entry.name);
}

function sortEntries(a, b) {
  if (a.isDirectory() !== b.isDirectory()) {
    return a.isDirectory() ? -1 : 1;
  }

  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

function assertTargetPath(targetPath) {
  if (!targetPath || typeof targetPath !== "string") {
    throw new Error("No target path was provided.");
  }
}

module.exports = {
  scanFolder,
  renamePath,
  assertTargetPath
};
