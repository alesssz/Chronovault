import type { AudioUploadTarget, Genre, LibraryTrack, PlaybackSource, Subgenre, SharedTrack, TrackDetail, TrackMetadata } from '~~/shared/types/track'
import type { AudioReplaceInput, AudioReplaceUpload, AudioUploadRequest, SubgenreCreate, SubgenreRename, TrackCreateInput, TrackUpdateInput } from '~~/shared/schemas/track'
import type {
  PlaylistDetail, PlaylistPurpose, PlaylistSummary, SharedPlaylist, UnseenFeedback, VersionFeedback, VersionVoteState,
} from '~~/shared/types/playlist'
import type { PlaylistCreateInput, PlaylistUpdateInput } from '~~/shared/schemas/playlist'
import type { StorageCleanupResult, StorageReport } from '~~/shared/types/storage'
import type { AnalyticsPeriod, AnalyticsReport, PlaysReport } from '~~/shared/types/analytics'
import type { FeedbackSeenInput, PlayRecordInput, VersionVoteInput } from '~~/shared/schemas/feedback'
import type { Account, Friend, FriendItem, Invitation, LibrarySummary, SharedWithMeItem } from '~~/shared/types/friend'
import type { ProfileUpdate } from '~~/shared/schemas/profile'
import type { FriendName, SendItem } from '~~/shared/schemas/friend'

/**
 * Typed client for the server API. The only place where the frontend
 * knows the backend URLs.
 *
 * A non-2xx response throws, with the server's message in `data.message`
 * (read by getErrorMessage). Response types are the shared domain types.
 */

/** The user's library (sign-in required). */
export const tracksApi = {
  list: () => $fetch<LibraryTrack[]>('/api/tracks'),
  get: (id: string) => $fetch<TrackDetail>(`/api/tracks/${id}`),
  /** Every metadata field of every track, long texts included (the metadata export and import). */
  metadata: () => $fetch<TrackMetadata[]>('/api/tracks/metadata'),
  uploadUrl: (body: AudioUploadRequest) => $fetch<AudioUploadTarget>('/api/tracks/upload-url', { method: 'POST', body }),
  create: (body: TrackCreateInput) => $fetch<TrackDetail>('/api/tracks', { method: 'POST', body }),
  update: (id: string, body: TrackUpdateInput) => $fetch<TrackDetail>(`/api/tracks/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => $fetch<null>(`/api/tracks/${id}`, { method: 'DELETE' }),
  playback: (id: string) => $fetch<PlaybackSource>(`/api/tracks/${id}/playback`),
  /** Replace audio, step 1: where to upload the new file (a key next to the track's current one). */
  replaceUploadUrl: (id: string, body: AudioReplaceUpload) =>
    $fetch<AudioUploadTarget>(`/api/tracks/${id}/audio/upload-url`, { method: 'POST', body }),
  /** Replace audio, step 3: moves the track to the uploaded file, its metadata untouched. */
  replaceAudio: (id: string, body: AudioReplaceInput) =>
    $fetch<TrackDetail>(`/api/tracks/${id}/audio`, { method: 'PUT', body }),
}

/** The user's playlists and groups of versions (sign-in required). */
export const playlistsApi = {
  /** One purpose only: curated playlists ('playlist') or groups of versions ('versions'). */
  list: (purpose: PlaylistPurpose) => $fetch<PlaylistSummary[]>('/api/playlists', { query: { purpose } }),
  get: (id: string) => $fetch<PlaylistDetail>(`/api/playlists/${id}`),
  create: (body: PlaylistCreateInput) => $fetch<PlaylistDetail>('/api/playlists', { method: 'POST', body }),
  update: (id: string, body: PlaylistUpdateInput) => $fetch<PlaylistDetail>(`/api/playlists/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => $fetch<null>(`/api/playlists/${id}`, { method: 'DELETE' }),
  /** Votes, plays and comments of a group of versions (Versions page). */
  feedback: (id: string) => $fetch<VersionFeedback>(`/api/playlists/${id}/feedback`),
  /** Feedback that came after the owner's last visit to each group (dot on "Versions", card badges). */
  unseenFeedback: () => $fetch<UnseenFeedback>('/api/feedback/unseen'),
  /**
   * Records the owner's visit to a group (sent when leaving its page), seen
   * up to `at` (the `asOf` of the feedback on screen). `keepalive`: the
   * request is completed even if the page is closing.
   */
  markFeedbackSeen: (id: string, at: string) =>
    $fetch<null>(`/api/playlists/${id}/feedback/seen`, { method: 'POST', body: { at } satisfies FeedbackSeenInput, keepalive: true }),
  /** Replaces the tracks, in order (reorder and remove). */
  setTracks: (id: string, trackIds: string[]) =>
    $fetch<PlaylistDetail>(`/api/playlists/${id}/tracks`, { method: 'PUT', body: { trackIds } }),
  /** Appends tracks; those already in the playlist are skipped. */
  addTracks: (id: string, trackIds: string[]) =>
    $fetch<PlaylistDetail>(`/api/playlists/${id}/tracks`, { method: 'POST', body: { trackIds } }),
}

/** Public endpoints of shared (unlisted/public) tracks and playlists: no sign-in needed. */
export const sharedApi = {
  /**
   * `fetcher`: during server rendering, the page passes useRequestFetch(), which
   * sends the visitor's cookies, so a friend signed in reaches what was sent to
   * them; the global $fetch would ask as nobody.
   */
  get: (id: string, fetcher: typeof $fetch = $fetch) => fetcher<SharedTrack>(`/api/shared/${id}`),
  playback: (id: string) => $fetch<PlaybackSource>(`/api/shared/${id}/playback`),
  /** `fetcher`: as for `get`. */
  playlist: (id: string, fetcher: typeof $fetch = $fetch) => fetcher<SharedPlaylist>(`/api/shared/playlists/${id}`),
  playlistTrackPlayback: (playlistId: string, trackId: string) =>
    $fetch<PlaybackSource>(`/api/shared/playlists/${playlistId}/tracks/${trackId}/playback`),
  /** A group's vote state for this browser (`voter`: app/lib/listener-id.ts). */
  voteState: (playlistId: string, voter: string) =>
    $fetch<VersionVoteState>(`/api/shared/playlists/${playlistId}/vote`, { query: { voter } }),
  /** Picks (or changes) this browser's preferred version, with an optional name and comment. */
  vote: (playlistId: string, body: VersionVoteInput) =>
    $fetch<VersionVoteState>(`/api/shared/playlists/${playlistId}/vote`, { method: 'PUT', body }),
  /** Takes this browser's pick back. */
  withdrawVote: (playlistId: string, voter: string) =>
    $fetch<VersionVoteState>(`/api/shared/playlists/${playlistId}/vote`, { method: 'DELETE', query: { voter } }),
}

/** Plays counted by the player (share pages and the library; no sign-in needed). */
export const playsApi = {
  record: (body: PlayRecordInput) => $fetch<null>('/api/plays', { method: 'POST', body }),
}

/** Storage usage and clean-up of orphaned files (sign-in required). */
export const storageApi = {
  report: () => $fetch<StorageReport>('/api/storage'),
  cleanOrphans: () => $fetch<StorageCleanupResult>('/api/storage/orphans', { method: 'DELETE' }),
}

/** Visits to the user's share pages, Statistics page (sign-in required). */
export const analyticsApi = {
  report: (days: AnalyticsPeriod) => $fetch<AnalyticsReport>('/api/analytics', { query: { days } }),
  /** Plays of the user's tracks (counted by the app itself, not by Vercel). */
  plays: (days: AnalyticsPeriod) => $fetch<PlaysReport>('/api/analytics/plays', { query: { days } }),
}

/**
 * The genres with their subgenres, and the user's own subgenres: created
 * (editor, import), renamed and deleted (import page). Sign-in required.
 */
export const genresApi = {
  list: () => $fetch<Genre[]>('/api/genres'),
  /** A custom subgenre under the genre (or its existing one with that name); 409 when incoherent with it. */
  createSubgenre: (genreId: string, body: SubgenreCreate) =>
    $fetch<Subgenre>(`/api/genres/${genreId}/subgenres`, { method: 'POST', body }),
  /** One of the user's own subgenres, renamed; 409 when its genre has the name already, or it is incoherent. */
  renameSubgenre: (id: string, body: SubgenreRename) =>
    $fetch<Subgenre>(`/api/subgenres/${id}`, { method: 'PATCH', body }),
  /** Deletes one of the user's own subgenres; its tracks keep their genre. */
  deleteSubgenre: (id: string) => $fetch<null>(`/api/subgenres/${id}`, { method: 'DELETE' }),
}

/**
 * The owner's friends and their invitations (an owner's session: a listener
 * gets 403). Each change answers with the friend as it now is.
 */
export const friendsApi = {
  /** Newest first. */
  list: () => $fetch<Friend[]>('/api/friends'),
  /** A new friend, with a link valid 7 days (`invitationCode`). */
  invite: (body: FriendName) => $fetch<Friend>('/api/friends', { method: 'POST', body }),
  rename: (id: string, body: FriendName) => $fetch<Friend>(`/api/friends/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => $fetch<null>(`/api/friends/${id}`, { method: 'DELETE' }),
  /** A new link, replacing any unspent one; a joined friend keeps their account until it is accepted. */
  renew: (id: string) => $fetch<Friend>(`/api/friends/${id}/invitation`, { method: 'POST' }),
  /** Approves the account that accepted the link; 409 while nobody has. */
  approve: (id: string) => $fetch<Friend>(`/api/friends/${id}/approve`, { method: 'POST' }),
  /** Unties the account waiting for approval: the friend needs a new link. */
  refuse: (id: string) => $fetch<Friend>(`/api/friends/${id}/refuse`, { method: 'POST' }),
}

/** The signed-in account, owner or listener. */
export const accountApi = {
  /** Its role, name and picture, and a listener's friendships. */
  me: () => $fetch<Account>('/api/me'),
  /** The owner's name and picture (a picture uploaded first; null removes it); answers with the account as it now is. */
  update: (body: ProfileUpdate) => $fetch<Account>('/api/me', { method: 'PATCH', body }),
  /** What the owner's library holds, counted. */
  library: () => $fetch<LibrarySummary>('/api/me/library'),
}

/** An invitation, by the code of its link (`/invite/<code>`). */
export const invitationsApi = {
  /** The friend's name, before sign-in; 404 for a link that no longer works (unknown, expired or spent). */
  get: (code: string) => $fetch<Invitation>(`/api/invitations/${code}`),
  /** Ties the signed-in listener to the friend, waiting for approval; 403 for an owner, 409 when this account is already another friend of that owner. */
  accept: (code: string) => $fetch<null>(`/api/invitations/${code}/accept`, { method: 'POST' }),
}

/** What the owner sends their friends (an owner's session). */
export const friendItemsApi = {
  /** Everything sent, newest first. */
  list: () => $fetch<FriendItem[]>('/api/friends/items'),
  /** Sends one track or playlist to joined friends; answers with every friend who has it now. */
  send: (body: SendItem) => $fetch<FriendItem[]>('/api/friends/items', { method: 'POST', body }),
  /** Takes one item back from the friend. */
  unsend: (id: string) => $fetch<null>(`/api/friends/items/${id}`, { method: 'DELETE' }),
}

/** What owners sent the signed-in account (Shared with me). */
export const sharedWithMeApi = {
  /** Newest first, each with who sent it. */
  list: () => $fetch<SharedWithMeItem[]>('/api/shared-with-me'),
}
