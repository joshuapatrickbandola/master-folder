# Master Folder

A Windows desktop app for your to-dos, journal, lecture notes and plans. Everything you write stays on your computer. There is no account, and the app works offline.

## Install

You need a 64-bit PC with Windows 10 or 11.

1. Open the [latest release](https://github.com/joshuapatrickbandola/master-folder/releases/latest).
2. Under **Assets**, download the file that ends in `.exe`.
3. Open the downloaded file. Master Folder installs and adds a shortcut to your desktop and Start menu. You don't need administrator rights.

### If Windows shows a warning

Windows may say "Windows protected your PC", because the installer is not signed by a registered publisher. If you downloaded it from the link above, click **More info**, then **Run anyway**.

If there is no **Run anyway** button, Smart App Control may be blocking the installer. Master Folder can't be installed while it does.

## Your files

Your documents are saved in a folder called `Master Folder` inside your Windows user folder, for example `C:\Users\you\Master Folder`. To open it or choose another place, click the gear at the bottom of the sidebar.

The app does not make backups for you. To back up your documents, copy that folder somewhere safe.

## Update

The app does not check for updates. To update, close Master Folder, then download and open the newest installer. Your documents stay as they are.

## Uninstall

Open Windows **Settings > Apps > Installed apps**, find Master Folder and choose **Uninstall**. Your documents are not deleted. If you don't want them anymore, delete the `Master Folder` folder yourself.

## Run it from the source code

You need [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org) 22.12 or newer.

```
git clone https://github.com/joshuapatrickbandola/master-folder.git
cd master-folder
npm install
npm run dev
```

If Master Folder is already installed, close it before `npm run dev`. Only one copy can be open at a time, and both use the same documents.

To make your own installer, run:

```
npm run build:win
```

The installer is saved in the `dist` folder.

## Made with

Electron, React, TipTap and React Flow. The font is Creato Display, under the [SIL Open Font License](src/renderer/src/assets/fonts/OFL.txt).
