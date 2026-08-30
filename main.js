const path = require("path");
const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const { scanFolder, renamePath, assertTargetPath } = require("./src/fileSystem");

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#f8f3ea",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

function registerIpcHandlers() {
  ipcMain.handle("choose-folder", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "选择项目文件夹",
      properties: ["openDirectory"]
    });

    return result.canceled ? "" : result.filePaths[0];
  });

  ipcMain.handle("scan-folder", async (_event, folderPath) => {
    return scanFolder(folderPath);
  });

  ipcMain.handle("open-path", async (_event, targetPath) => {
    assertTargetPath(targetPath);
    const error = await shell.openPath(targetPath);
    if (error) {
      throw new Error(error);
    }
    return { ok: true };
  });

  ipcMain.handle("show-in-folder", async (_event, targetPath) => {
    assertTargetPath(targetPath);
    shell.showItemInFolder(targetPath);
    return { ok: true };
  });

  ipcMain.handle("rename-path", async (_event, { targetPath, newName }) => {
    return renamePath(targetPath, newName);
  });
}
