const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("projectApi", {
  chooseFolder: () => ipcRenderer.invoke("choose-folder"),
  scan: (folderPath) => ipcRenderer.invoke("scan-folder", folderPath),
  renamePath: (targetPath, newName) => ipcRenderer.invoke("rename-path", { targetPath, newName }),
  openPath: (targetPath) => ipcRenderer.invoke("open-path", targetPath),
  showInFolder: (targetPath) => ipcRenderer.invoke("show-in-folder", targetPath)
});
