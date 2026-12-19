
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "feedback_seen": {
                  Row: {
                    "playlist_id": string,"seen_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "playlist_id": string,"seen_at"?: string
                  }
                  Update: {
                    "playlist_id"?: string,"seen_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feedback_seen_playlist_id_fkey"
      columns: ["playlist_id"]
isOneToOne: true
      referencedRelation: "playlists"
      referencedColumns: ["id"]
    }
                  ]
                },"friend_items": {
                  Row: {
                    "friend_id": string,"id": string,"playlist_id": string | null,"sent_at": string,"track_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "friend_id": string,"id"?: string,"playlist_id"?: string | null,"sent_at"?: string,"track_id"?: string | null
                  }
                  Update: {
                    "friend_id"?: string,"id"?: string,"playlist_id"?: string | null,"sent_at"?: string,"track_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "friend_items_friend_id_fkey"
      columns: ["friend_id"]
isOneToOne: false
      referencedRelation: "friends"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friend_items_playlist_id_fkey"
      columns: ["playlist_id"]
isOneToOne: false
      referencedRelation: "playlists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friend_items_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"friends": {
                  Row: {
                    "account_email": string | null,"approved_at": string | null,"created_at": string,"id": string,"invite_code": string | null,"invite_expires_at": string | null,"name": string,"owner_id": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_email"?: string | null,"approved_at"?: string | null,"created_at"?: string,"id"?: string,"invite_code"?: string | null,"invite_expires_at"?: string | null,"name": string,"owner_id": string,"user_id"?: string | null
                  }
                  Update: {
                    "account_email"?: string | null,"approved_at"?: string | null,"created_at"?: string,"id"?: string,"invite_code"?: string | null,"invite_expires_at"?: string | null,"name"?: string,"owner_id"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"genres": {
                  Row: {
                    "created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"playlist_tracks": {
                  Row: {
                    "playlist_id": string,"position": number,"track_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "playlist_id": string,"position": number,"track_id": string
                  }
                  Update: {
                    "playlist_id"?: string,"position"?: number,"track_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "playlist_tracks_playlist_id_fkey"
      columns: ["playlist_id"]
isOneToOne: false
      referencedRelation: "playlists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "playlist_tracks_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"playlists": {
                  Row: {
                    "cover_path": string | null,"created_at": string,"description": string | null,"id": string,"purpose": Database["public"]['Enums']["playlist_purpose"],"title": string,"updated_at": string,"user_id": string,"visibility": Database["public"]['Enums']["track_visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_path"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"purpose"?: Database["public"]['Enums']["playlist_purpose"],"title": string,"updated_at"?: string,"user_id"?: string,"visibility"?: Database["public"]['Enums']["track_visibility"]
                  }
                  Update: {
                    "cover_path"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"purpose"?: Database["public"]['Enums']["playlist_purpose"],"title"?: string,"updated_at"?: string,"user_id"?: string,"visibility"?: Database["public"]['Enums']["track_visibility"]
                  }
                  Relationships: [
                    
                  ]
                },"plays": {
                  Row: {
                    "completed": boolean,"created_at": string,"id": number,"listener": Database["public"]['Enums']["listener_kind"],"listener_id": string,"owner_id": string,"played_on": string,"playlist_id": string | null,"track_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed"?: boolean,"created_at"?: string,"id"?: never,"listener": Database["public"]['Enums']["listener_kind"],"listener_id": string,"owner_id": string,"played_on"?: string,"playlist_id"?: string | null,"track_id": string
                  }
                  Update: {
                    "completed"?: boolean,"created_at"?: string,"id"?: never,"listener"?: Database["public"]['Enums']["listener_kind"],"listener_id"?: string,"owner_id"?: string,"played_on"?: string,"playlist_id"?: string | null,"track_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plays_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"bio": string | null,"created_at": string,"display_name": string | null,"role": Database["public"]['Enums']["account_role"],"tagline": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"bio"?: string | null,"created_at"?: string,"display_name"?: string | null,"role"?: Database["public"]['Enums']["account_role"],"tagline"?: string | null,"user_id": string
                  }
                  Update: {
                    "avatar_path"?: string | null,"bio"?: string | null,"created_at"?: string,"display_name"?: string | null,"role"?: Database["public"]['Enums']["account_role"],"tagline"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"subgenres": {
                  Row: {
                    "created_at": string,"genre_id": string,"id": string,"name": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"genre_id": string,"id"?: string,"name": string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"genre_id"?: string,"id"?: string,"name"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "subgenres_genre_id_fkey"
      columns: ["genre_id"]
isOneToOne: false
      referencedRelation: "genres"
      referencedColumns: ["id"]
    }
                  ]
                },"tracks": {
                  Row: {
                    "album": string | null,"audio_path": string,"composers": string | null,"cover_path": string | null,"created_at": string,"description": string | null,"duration_seconds": number | null,"genre_id": string | null,"has_lyrics": boolean | null,"has_synced_lyrics": boolean | null,"id": string,"lyrics": string | null,"lyrics_glossary": NonNullable<Json>,"lyrics_synced": Json | null,"mastered": boolean,"mime_type": string,"peaks": Json | null,"size_bytes": number,"status": Database["public"]['Enums']["track_status"],"subgenre_id": string | null,"suno_prompt": string | null,"sync_needs_review": boolean,"title": string,"updated_at": string,"user_id": string,"visibility": Database["public"]['Enums']["track_visibility"],"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "album"?: string | null,"audio_path": string,"composers"?: string | null,"cover_path"?: string | null,"created_at"?: string,"description"?: string | null,"duration_seconds"?: number | null,"genre_id"?: string | null,"has_lyrics"?: never,"has_synced_lyrics"?: never,"id"?: string,"lyrics"?: string | null,"lyrics_glossary"?: NonNullable<Json>,"lyrics_synced"?: Json | null,"mastered"?: boolean,"mime_type": string,"peaks"?: Json | null,"size_bytes": number,"status"?: Database["public"]['Enums']["track_status"],"subgenre_id"?: string | null,"suno_prompt"?: string | null,"sync_needs_review"?: boolean,"title": string,"updated_at"?: string,"user_id"?: string,"visibility"?: Database["public"]['Enums']["track_visibility"],"year"?: number | null
                  }
                  Update: {
                    "album"?: string | null,"audio_path"?: string,"composers"?: string | null,"cover_path"?: string | null,"created_at"?: string,"description"?: string | null,"duration_seconds"?: number | null,"genre_id"?: string | null,"has_lyrics"?: never,"has_synced_lyrics"?: never,"id"?: string,"lyrics"?: string | null,"lyrics_glossary"?: NonNullable<Json>,"lyrics_synced"?: Json | null,"mastered"?: boolean,"mime_type"?: string,"peaks"?: Json | null,"size_bytes"?: number,"status"?: Database["public"]['Enums']["track_status"],"subgenre_id"?: string | null,"suno_prompt"?: string | null,"sync_needs_review"?: boolean,"title"?: string,"updated_at"?: string,"user_id"?: string,"visibility"?: Database["public"]['Enums']["track_visibility"],"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tracks_genre_id_fkey"
      columns: ["genre_id"]
isOneToOne: false
      referencedRelation: "genres"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tracks_subgenre_id_fkey"
      columns: ["subgenre_id"]
isOneToOne: false
      referencedRelation: "subgenres"
      referencedColumns: ["id"]
    }
                  ]
                },"version_votes": {
                  Row: {
                    "comment": string | null,"created_at": string,"name": string | null,"playlist_id": string,"track_id": string,"updated_at": string,"voter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string | null,"created_at"?: string,"name"?: string | null,"playlist_id": string,"track_id": string,"updated_at"?: string,"voter_id": string
                  }
                  Update: {
                    "comment"?: string | null,"created_at"?: string,"name"?: string | null,"playlist_id"?: string,"track_id"?: string,"updated_at"?: string,"voter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "version_votes_playlist_id_fkey"
      columns: ["playlist_id"]
isOneToOne: false
      referencedRelation: "playlists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "version_votes_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "tracks"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_code": string }; Returns: undefined
                           },
"append_playlist_tracks":
{ Args: { "p_playlist_id": string,"p_track_ids": (string)[] }; Returns: undefined
                           },
"approve_friend":
{ Args: { "p_friend_id": string }; Returns: undefined
                           },
"cast_version_vote":
{ Args: { "p_comment": string,"p_name": string,"p_playlist_id": string,"p_track_id": string,"p_voter_id": string }; Returns: undefined
                           },
"check_version_voting":
{ Args: { "p_playlist_id": string,"p_voter_id": string }; Returns: undefined
                           },
"get_friendships":
{ Args: Record<PropertyKey, never>; Returns: {
              "approved": boolean,"name": string,"owner_avatar_path": string,"owner_bio": string,"owner_google_picture": string,"owner_name": string,"owner_tagline": string
            }[]
                           },
"get_invitation":
{ Args: { "p_code": string }; Returns: {
              "name": string,"owner_avatar_path": string,"owner_bio": string,"owner_google_picture": string,"owner_name": string,"owner_tagline": string
            }[]
                           },
"get_profile":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_path": string,"bio": string,"google_picture": string,"member_since": string,"name": string,"tagline": string
            }[]
                           },
"get_shared_playlist":
{ Args: { "p_playlist_id": string }; Returns: {
              "can_share": boolean,"cover_path": string,"description": string,"id": string,"purpose": Database["public"]['Enums']["playlist_purpose"],"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["track_visibility"]
            }[]
                           },
"get_shared_playlist_cover":
{ Args: { "p_playlist_id": string }; Returns: string
                           },
"get_shared_playlist_track_audio":
{ Args: { "p_playlist_id": string,"p_track_id": string }; Returns: string
                           },
"get_shared_playlist_tracks":
{ Args: { "p_playlist_id": string }; Returns: {
              "album": string,"can_share": boolean,"composers": string,"cover_path": string,"description": string,"duration_seconds": number,"genre": string,"id": string,"lyrics": string,"lyrics_glossary": Json,"lyrics_synced": Json,"peaks": Json,"position": number,"status": Database["public"]['Enums']["track_status"],"title": string,"updated_at": string,"year": number
            }[]
                           },
"get_shared_track":
{ Args: { "p_track_id": string }; Returns: {
              "album": string,"audio_path": string,"can_share": boolean,"composers": string,"cover_path": string,"description": string,"duration_seconds": number,"genre": string,"id": string,"lyrics": string,"lyrics_glossary": Json,"lyrics_synced": Json,"peaks": Json,"status": Database["public"]['Enums']["track_status"],"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["track_visibility"],"year": number
            }[]
                           },
"get_shared_with_me":
{ Args: Record<PropertyKey, never>; Returns: {
              "can_share": boolean,"composers": string,"cover_path": string,"duration_seconds": number,"id": string,"owner_avatar_path": string,"owner_bio": string,"owner_google_picture": string,"owner_name": string,"owner_tagline": string,"playlist_id": string,"purpose": Database["public"]['Enums']["playlist_purpose"],"sent_at": string,"title": string,"track_count": number,"track_id": string
            }[]
                           },
"get_version_vote":
{ Args: { "p_playlist_id": string,"p_voter_id": string }; Returns: {
              "comment": string,"friend_name": string,"is_owner": boolean,"name": string,"open": boolean,"track_id": string
            }[]
                           },
"hook_before_user_created":
{ Args: { "event": Json }; Returns: Json
                           },
"invite_friend":
{ Args: { "p_name": string }; Returns: string
                           },
"record_play":
{ Args: { "p_completed": boolean,"p_listener_id": string,"p_playlist_id": string,"p_track_id": string }; Returns: undefined
                           },
"refuse_friend":
{ Args: { "p_friend_id": string }; Returns: undefined
                           },
"renew_invitation":
{ Args: { "p_friend_id": string }; Returns: undefined
                           },
"set_playlist_tracks":
{ Args: { "p_playlist_id": string,"p_track_ids": (string)[] }; Returns: undefined
                           },
"shared_group_owner":
{ Args: { "p_playlist_id": string }; Returns: string
                           },
"version_voting_open":
{ Args: { "p_playlist_id": string }; Returns: boolean
                           },
"withdraw_version_vote":
{ Args: { "p_playlist_id": string,"p_voter_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "account_role": "owner"|"listener","listener_kind": "visitor"|"owner"|"friend","playlist_purpose": "playlist"|"versions","track_status": "draft"|"final","track_visibility": "private"|"unlisted"|"public"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "account_role": ["owner", "listener"],"listener_kind": ["visitor", "owner", "friend"],"playlist_purpose": ["playlist", "versions"],"track_status": ["draft", "final"],"track_visibility": ["private", "unlisted", "public"]
          }
        }
} as const
