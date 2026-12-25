import { contextBridge } from 'electron'

// The only functions the page can call. Storage functions are added in Phase 1.
const api = {}

contextBridge.exposeInMainWorld('api', api)
