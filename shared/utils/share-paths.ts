/**
 * The addresses of the public share pages: a track's, /t/<id>, and a playlist's or group's,
 * /p/<id>. The app links to them, the server reports visitors' plays and Vercel's visits
 * against them, and the Statistics page matches the two: every side must spell them alike.
 */

/** What a share page shows. */
export type SharePageKind = 'track' | 'playlist'

const SHARE_PAGE_PREFIX: Record<SharePageKind, string> = { track: '/t/', playlist: '/p/' }

/** `/t/<id>` or `/p/<id>`. */
export function sharePagePath(kind: SharePageKind, id: string): string {
  return `${SHARE_PAGE_PREFIX[kind]}${id}`
}

const SHARE_PAGE = /^\/[tp]\/[^/]+$/

/** True for a share page's path; a trailing slash or a sub-path is not one. */
export function isSharePagePath(pathname: string): boolean {
  return SHARE_PAGE.test(pathname)
}
