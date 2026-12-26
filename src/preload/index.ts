import { contextBridge, ipcRenderer } from 'electron'
import { API_METHODS, apiChannel } from '../shared/api'

// The only functions the page can call. Each one sends a request to src/main/ipc.ts.
const api = Object.fromEntries(
  API_METHODS.map((method) => [
    method,
    (...args: unknown[]) => ipcRenderer.invoke(apiChannel(method), ...args)
  ])
)

contextBridge.exposeInMainWorld('api', api)
