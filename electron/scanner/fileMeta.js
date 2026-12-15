import path from "path";

const EXT_KIND = {
  ".exe": "windows-executable",
  ".dll": "windows-library",
  ".sys": "windows-driver",
  ".msi": "windows-installer",
  ".bat": "script",
  ".cmd": "script",
  ".ps1": "script",
  ".vbs": "script",
  ".js": "script",
  ".mjs": "script",
  ".cjs": "script",
  ".jar": "java-archive",
  ".apk": "android-package",
  ".dmg": "mac-disk-image",
  ".app": "mac-app",
  ".sh": "script",
  ".py": "script",
  ".pdf": "document",
  ".doc": "document",
  ".docx": "document",
  ".xls": "document",
  ".xlsx": "document",
  ".zip": "archive",
  ".rar": "archive",
  ".7z": "archive",
  ".gz": "archive",
  ".tar": "archive",
  ".iso": "disk-image",
  ".img": "disk-image",
  ".txt": "text",
  ".md": "text",
  ".json": "text",
  ".xml": "text",
  ".html": "text",
  ".htm": "text",
  ".png": "image",
  ".jpg": "image",
  ".jpeg": "image",
  ".gif": "image",
  ".webp": "image",
};

/**
 * @param {string} filePath
 * @param {{ size: number, sha256: string }} hashed
 */
export function buildFileMeta(filePath, hashed) {
  const ext = path.extname(filePath).toLowerCase();
  const base = path.basename(filePath);
  const nameWithoutExt = path.basename(filePath, ext);
  const innerExt = path.extname(nameWithoutExt).toLowerCase();
  return {
    path: filePath,
    name: base,
    extension: ext || null,
    kind: EXT_KIND[ext] || "unknown",
    size: hashed.size,
    sha256: hashed.sha256,
    doubleExtension: Boolean(innerExt && ext && innerExt !== ext),
  };
}
