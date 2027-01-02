// Lets the page show saved images through addresses such as
// "master-folder://images/<document id>/photo.png". They only work inside the app.
import { protocol } from 'electron'
import type { Library } from './library'
import { readImage } from './storage/images'

const SCHEME = 'master-folder'
const HOST = 'images'

/** The address of a saved image, for its path from addImage. */
export function imageUrl(path: string): string {
  return `${SCHEME}://${HOST}/${path.split('/').map(encodeURIComponent).join('/')}`
}

/** Announces the address type. Electron requires this before the app is ready. */
export function registerImageScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true } }
  ])
}

/** Starts answering image addresses, once the app is ready. */
export function serveImages(library: Library): void {
  protocol.handle(SCHEME, async (request) => {
    try {
      const { host, pathname } = new URL(request.url)
      if (request.method !== 'GET' || host !== HOST) return notFound()
      const { bytes, mime } = await readImage(library.folder, decodeURIComponent(pathname.slice(1)))
      return new Response(new Uint8Array(bytes), {
        headers: {
          'Content-Type': mime,
          'X-Content-Type-Options': 'nosniff',
          // An image from an encrypted journal must not end up in the browser's files.
          'Cache-Control': 'no-store'
        }
      })
    } catch (error) {
      // Missing or not allowed. The page shows a broken image either way.
      console.error('An image could not be shown:', error)
      return notFound()
    }
  })
}

function notFound(): Response {
  return new Response(null, { status: 404 })
}
