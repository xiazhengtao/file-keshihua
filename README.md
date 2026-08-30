# FileKeshihua

FileKeshihua is a Windows desktop app for visualizing project folders as an interactive graph. It is built with Electron and works fully offline after installation.

## Features

- Open a local project folder and render its file structure as a zoomable graph.
- Compact folders with many children into matrix panels.
- Collapse wide matrices after four columns and expand them when needed.
- Expand or hide child folders with the eye button.
- Search files or folders by name, with or without extension, and jump to matches.
- View absolute path, relative path, type, size, created time, and modified time.
- Open a file/folder or reveal it in Windows File Explorer.
- Rename selected files and folders from the left sidebar.
- Sort matrix children by name, size, modified time, or created time.

## Download

Download the latest Windows installer from the GitHub Releases page:

- `FileKeshihua-Setup-*-x64.exe`: recommended installer.
- `FileKeshihua-Portable-*-x64.exe`: portable version, no installation required.

Windows may show a SmartScreen warning because the app is not code-signed yet. Choose "More info" and "Run anyway" if you trust the download source.

## Development

Requirements:

- Node.js 18 or newer
- npm

Run locally:

```powershell
npm install
npm start
```

Build Windows installer and portable executable:

```powershell
npm run build
```

Build artifacts are written to `dist/`.

## Release

The GitHub Actions workflow builds Windows artifacts automatically on pushes and tags. To publish a release:

```powershell
git tag v1.0.0
git push origin v1.0.0
```

The workflow uploads the installer and portable executable to the GitHub Release.

## License

MIT
