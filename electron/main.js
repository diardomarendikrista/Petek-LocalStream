const { app, BrowserWindow, ipcMain, Tray, Menu, dialog } = require("electron");
const path = require("path");
const { spawn, fork } = require("child_process");
// removed axios

let mainWindow;
let tray;
let backendProcess;
let isQuitting = false;

function startBackend() {
  if (!app.isPackaged) {
    const backendPath = path.join(__dirname, "../localstream-be");
    backendProcess = spawn("npm", ["run", "dev"], {
      cwd: backendPath,
      shell: true,
    });

    if (backendProcess.stdout) {
      backendProcess.stdout.on("data", (data) =>
        console.log(`Backend: ${data}`),
      );
    }
    if (backendProcess.stderr) {
      backendProcess.stderr.on("data", (data) =>
        console.error(`Backend Error: ${data}`),
      );
    }
  } else {
    // In production standalone mode, import the compiled backend module directly
    // This removes the dependency on the IDE's npm run dev!
    try {
      import("../localstream-be/dist/index.js").catch((err) => {
        const { dialog } = require("electron");
        dialog.showErrorBox("Backend Crash", err.stack || err.toString());
      });
    } catch (err) {
      console.error(err);
    }
  }
}

function stopBackend() {
  if (backendProcess) {
    backendProcess.kill();
    backendProcess = null;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 768,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    autoHideMenuBar: true,
  });

  // Read port from settings.json to avoid hardcoding
  const fs = require("fs");
  let settingsPath = path.join(__dirname, "../settings.json");
  if (app.isPackaged) {
    const exeDir =
      process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(app.getPath("exe"));
    settingsPath = path.join(exeDir, "settings.json");
  }

  let port = 4000;
  try {
    if (fs.existsSync(settingsPath)) {
      const settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
      if (settings.port) port = settings.port;
    }
  } catch (e) {
    console.error("Failed to read settings for port", e);
  }

  const url = app.isPackaged
    ? `http://localhost:${port}`
    : "http://localhost:3000";

  // Wait for server
  mainWindow.loadURL(url).catch(() => {
    setTimeout(() => {
      mainWindow.loadURL(url);
    }, 3000);
  });

  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  const { nativeImage } = require("electron");
  const iconPath = path.join(__dirname, "icon.png");
  let icon = nativeImage.createFromPath(iconPath);

  if (icon.isEmpty()) {
    icon = nativeImage.createEmpty(); // Fallback if still missing
  } else {
    icon = icon.resize({ width: 16, height: 16 }); // Optimal for Windows Tray
  }

  tray = new Tray(icon);
  const contextMenu = Menu.buildFromTemplate([
    { label: "Open", click: () => mainWindow.show() },
    {
      label: "Quit",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setToolTip("Petek LocalStream");
  tray.setContextMenu(contextMenu);
  tray.on("click", () => mainWindow.show());
}

app.whenReady().then(() => {
  startBackend();
  createWindow();
  createTray();

  app.on("activate", function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("before-quit", () => {
  stopBackend();
});

app.on("window-all-closed", function () {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

ipcMain.handle("pick-folder", async (_e, defaultPath) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ["openDirectory"],
    defaultPath: defaultPath || undefined,
  });
  return res.canceled ? null : res.filePaths[0];
});

ipcMain.on("quit-app", () => {
  isQuitting = true;
  app.quit();
});
