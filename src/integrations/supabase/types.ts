export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      account_deletion_log: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          id: string
          reason: string | null
          target_user_email: string | null
          target_user_id: string | null
          target_user_name: string | null
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          id?: string
          reason?: string | null
          target_user_email?: string | null
          target_user_id?: string | null
          target_user_name?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          id?: string
          reason?: string | null
          target_user_email?: string | null
          target_user_id?: string | null
          target_user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_deletion_log_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      account_deletion_notes: {
        Row: {
          admin_id: string | null
          created_at: string
          id: string
          log_id: string
          note: string
        }
        Insert: {
          admin_id?: string | null
          created_at?: string
          id?: string
          log_id: string
          note: string
        }
        Update: {
          admin_id?: string | null
          created_at?: string
          id?: string
          log_id?: string
          note?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_deletion_notes_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_deletion_notes_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "account_deletion_log"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_inbox: {
        Row: {
          body: string | null
          created_at: string
          from_email: string | null
          from_name: string | null
          id: string
          is_read: boolean
          metadata: Json | null
          subject: string
          type: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          from_email?: string | null
          from_name?: string | null
          id?: string
          is_read?: boolean
          metadata?: Json | null
          subject: string
          type: string
        }
        Update: {
          body?: string | null
          created_at?: string
          from_email?: string | null
          from_name?: string | null
          id?: string
          is_read?: boolean
          metadata?: Json | null
          subject?: string
          type?: string
        }
        Relationships: []
      }
      admin_security_actions: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          id: string
          reason: string | null
          target_email: string | null
          target_user_id: string | null
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          id?: string
          reason?: string | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          id?: string
          reason?: string | null
          target_email?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          artist_id: string | null
          estimated_grams_co2: number | null
          id: string
          used_at: string | null
        }
        Insert: {
          artist_id?: string | null
          estimated_grams_co2?: number | null
          id?: string
          used_at?: string | null
        }
        Update: {
          artist_id?: string | null
          estimated_grams_co2?: number | null
          id?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      artist_accounts: {
        Row: {
          account_deactivated_at: string | null
          account_deactivated_by: string | null
          admin_suspended: boolean
          admin_suspended_at: string | null
          admin_suspended_by: string | null
          admin_suspended_reason: string | null
          banner_image_url: string | null
          bio_banner_image_url: string | null
          bogo_ends_at: string | null
          bogo_message: string | null
          bogo_percent: number | null
          break_message: string | null
          break_returns_at: string | null
          break_started_at: string | null
          created_at: string
          custom_fee_expires_at: string | null
          custom_fee_percent: number | null
          default_tax_category: string | null
          exclude_from_discovery: boolean
          fee_reminder_2day_sent_at: string | null
          fee_reminder_7day_sent_at: string | null
          fee_reminder_expired_sent_at: string | null
          hero_opt_out: boolean
          id: string
          is_shop_published: boolean
          on_break: boolean
          payout_enabled: boolean | null
          ship_from_address: Json | null
          shop_logo_url: string | null
          slug: string
          social_links: Json | null
          store_name: string
          store_sale_ends_at: string | null
          store_sale_message: string | null
          store_sale_percent: number | null
          stripe_connect_id: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          account_deactivated_at?: string | null
          account_deactivated_by?: string | null
          admin_suspended?: boolean
          admin_suspended_at?: string | null
          admin_suspended_by?: string | null
          admin_suspended_reason?: string | null
          banner_image_url?: string | null
          bio_banner_image_url?: string | null
          bogo_ends_at?: string | null
          bogo_percent?: number | null
          break_message?: string | null
          break_returns_at?: string | null
          break_started_at?: string | null
          created_at?: string
          custom_fee_expires_at?: string | null
          custom_fee_percent?: number | null
          default_tax_category?: string | null
          exclude_from_discovery?: boolean
          fee_reminder_2day_sent_at?: string | null
          fee_reminder_7day_sent_at?: string | null
          fee_reminder_expired_sent_at?: string | null
          hero_opt_out?: boolean
          id?: string
          is_shop_published?: boolean
          on_break?: boolean
          payout_enabled?: boolean | null
          ship_from_address?: Json | null
          shop_logo_url?: string | null
          slug?: string
          social_links?: Json | null
          store_name: string
          store_sale_ends_at?: string | null
          store_sale_message?: string | null
          bogo_message?: string | null
          store_sale_percent?: number | null
          stripe_connect_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          account_deactivated_at?: string | null
          account_deactivated_by?: string | null
          admin_suspended?: boolean
          admin_suspended_at?: string | null
          admin_suspended_by?: string | null
          admin_suspended_reason?: string | null
          banner_image_url?: string | null
          bio_banner_image_url?: string | null
          break_message?: string | null
          break_returns_at?: string | null
          break_started_at?: string | null
          created_at?: string
          custom_fee_expires_at?: string | null
          custom_fee_percent?: number | null
          default_tax_category?: string | null
          exclude_from_discovery?: boolean
          fee_reminder_2day_sent_at?: string | null
          fee_reminder_7day_sent_at?: string | null
          fee_reminder_expired_sent_at?: string | null
          hero_opt_out?: boolean
          id?: string
          is_shop_published?: boolean
          on_break?: boolean
          payout_enabled?: boolean | null
          ship_from_address?: Json | null
          shop_logo_url?: string | null
          slug?: string
          social_links?: Json | null
          store_name?: string
          bogo_ends_at?: string | null
          bogo_message?: string | null
          bogo_percent?: number | null
          store_sale_ends_at?: string | null
          store_sale_message?: string | null
          store_sale_percent?: number | null
          stripe_connect_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "artist_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      artist_applications: {
        Row: {
          admin_notes: string | null
          applicant_replied_at: string | null
          applicant_reply: string | null
          craft_summary: string
          craft_type: string
          created_at: string
          email: string
          full_name: string
          id: string
          info_reply_token: string | null
          info_request_history: Json
          info_request_question: string | null
          info_requested_at: string | null
          info_requested_by: string | null
          instagram_url: string | null
          invite_code_id: string | null
          location: string | null
          other_url: string | null
          photo_urls: string[]
          process_description: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          website_url: string | null
        }
        Insert: {
          admin_notes?: string | null
          applicant_replied_at?: string | null
          applicant_reply?: string | null
          craft_summary: string
          craft_type: string
          created_at?: string
          email: string
          full_name: string
          id?: string
          info_reply_token?: string | null
          info_request_history?: Json
          info_request_question?: string | null
          info_requested_at?: string | null
          info_requested_by?: string | null
          instagram_url?: string | null
          invite_code_id?: string | null
          location?: string | null
          other_url?: string | null
          photo_urls?: string[]
          process_description: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          website_url?: string | null
        }
        Update: {
          admin_notes?: string | null
          applicant_replied_at?: string | null
          applicant_reply?: string | null
          craft_summary?: string
          craft_type?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          info_reply_token?: string | null
          info_request_history?: Json
          info_request_question?: string | null
          info_requested_at?: string | null
          info_requested_by?: string | null
          instagram_url?: string | null
          invite_code_id?: string | null
          location?: string | null
          other_url?: string | null
          photo_urls?: string[]
          process_description?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "artist_applications_invite_code_id_fkey"
            columns: ["invite_code_id"]
            isOneToOne: false
            referencedRelation: "invite_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      artist_follows: {
        Row: {
          artist_id: string
          created_at: string
          follower_id: string
          id: string
        }
        Insert: {
          artist_id: string
          created_at?: string
          follower_id: string
          id?: string
        }
        Update: {
          artist_id?: string
          created_at?: string
          follower_id?: string
          id?: string
        }
        Relationships: []
      }
      artist_performance_flags: {
        Row: {
          admin_notes: string | null
          artist_id: string
          created_at: string
          flag_type: string
          id: string
          metric_value: number
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          threshold_value: number
        }
        Insert: {
          admin_notes?: string | null
          artist_id: string
          created_at?: string
          flag_type: string
          id?: string
          metric_value: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          threshold_value: number
        }
        Update: {
          admin_notes?: string | null
          artist_id?: string
          created_at?: string
          flag_type?: string
          id?: string
          metric_value?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          threshold_value?: number
        }
        Relationships: []
      }
      artist_stories: {
        Row: {
          artist_id: string | null
          blocks: Json | null
          content: string
          cover_image_url: string | null
          created_at: string | null
          id: string
          is_published: boolean | null
          slug: string | null
          story_type: string | null
          summary: string | null
          title: string
          updated_at: string | null
        }
        Insert: {
          artist_id?: string | null
          blocks?: Json | null
          content: string
          cover_image_url?: string | null
          created_at?: string | null
          id?: string
          is_published?: boolean | null
          slug?: string | null
          story_type?: string | null
          summary?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          artist_id?: string | null
          blocks?: Json | null
          content?: string
          cover_image_url?: string | null
          created_at?: string | null
          id?: string
          is_published?: boolean | null
          slug?: string | null
          story_type?: string | null
          summary?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "artist_stories_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cart_reservations: {
        Row: {
          expires_at: string
          id: string
          item_id: string
          quantity: number
          user_id: string
        }
        Insert: {
          expires_at: string
          id?: string
          item_id: string
          quantity: number
          user_id: string
        }
        Update: {
          expires_at?: string
          id?: string
          item_id?: string
          quantity?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_reservations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          id: string
          image: string | null
          item_id: string
          name: string
          price: number
          quantity: number
          updated_at: string | null
          user_id: string
        }
        Insert: {
          id?: string
          image?: string | null
          item_id: string
          name: string
          price: number
          quantity?: number
          updated_at?: string | null
          user_id: string
        }
        Update: {
          id?: string
          image?: string | null
          item_id?: string
          name?: string
          price?: number
          quantity?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "carts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          artist_id: string
          created_at: string | null
          customer_id: string
          id: string
          last_message: string | null
          last_message_at: string | null
        }
        Insert: {
          artist_id: string
          created_at?: string | null
          customer_id: string
          id?: string
          last_message?: string | null
          last_message_at?: string | null
        }
        Update: {
          artist_id?: string
          created_at?: string | null
          customer_id?: string
          id?: string
          last_message?: string | null
          last_message_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_submissions: {
        Row: {
          created_at: string
          description: string
          id: string
          status: string
          submitter_name: string | null
          title: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          status?: string
          submitter_name?: string | null
          title: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          status?: string
          submitter_name?: string | null
          title?: string
          user_id?: string | null
        }
        Relationships: []
      }
      forum_flags: {
        Row: {
          created_at: string
          id: string
          post_id: string
          reason: string
          reporter_id: string
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          reason: string
          reporter_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          reason?: string
          reporter_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_flags_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_moderation_log: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          id: string
          note: string | null
          target_flag_id: string | null
          target_post_id: string | null
          target_post_preview: string | null
          target_user_id: string | null
          target_user_name: string | null
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          target_flag_id?: string | null
          target_post_id?: string | null
          target_post_preview?: string | null
          target_user_id?: string | null
          target_user_name?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          target_flag_id?: string | null
          target_post_id?: string | null
          target_post_preview?: string | null
          target_user_id?: string | null
          target_user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "forum_moderation_log_target_flag_id_fkey"
            columns: ["target_flag_id"]
            isOneToOne: false
            referencedRelation: "forum_flags"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_moderation_log_target_post_id_fkey"
            columns: ["target_post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_posts: {
        Row: {
          author_id: string | null
          content: string
          created_at: string
          id: string
          is_feature_request: boolean
          is_question: boolean | null
          is_removed: boolean
          parent_id: string | null
          removed_at: string | null
          removed_by: string | null
          removed_reason: string | null
          title: string
          updated_at: string
        }
        Insert: {
          author_id?: string | null
          content: string
          created_at?: string
          id?: string
          is_feature_request?: boolean
          is_question?: boolean | null
          is_removed?: boolean
          parent_id?: string | null
          removed_at?: string | null
          removed_by?: string | null
          removed_reason?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          content?: string
          created_at?: string
          id?: string
          is_feature_request?: boolean
          is_question?: boolean | null
          is_removed?: boolean
          parent_id?: string | null
          removed_at?: string | null
          removed_by?: string | null
          removed_reason?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_posts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_votes: {
        Row: {
          post_id: string
          user_id: string
        }
        Insert: {
          post_id: string
          user_id: string
        }
        Update: {
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_votes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      hero_images: {
        Row: {
          attribution_name: string | null
          attribution_url: string | null
          created_at: string
          id: string
          is_active: boolean
          label: string | null
          sort_order: number
          storage_path: string
          url: string
        }
        Insert: {
          attribution_name?: string | null
          attribution_url?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          sort_order?: number
          storage_path: string
          url: string
        }
        Update: {
          attribution_name?: string | null
          attribution_url?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          sort_order?: number
          storage_path?: string
          url?: string
        }
        Relationships: []
      }
      invite_codes: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          label: string | null
          max_uses: number
          reminder_sent_at: string | null
          use_count: number
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          label?: string | null
          max_uses?: number
          reminder_sent_at?: string | null
          use_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          label?: string | null
          max_uses?: number
          reminder_sent_at?: string | null
          use_count?: number
        }
        Relationships: []
      }
      item_addons: {
        Row: {
          addon_item_id: string
          created_at: string
          id: string
          item_id: string
        }
        Insert: {
          addon_item_id: string
          created_at?: string
          id?: string
          item_id: string
        }
        Update: {
          addon_item_id?: string
          created_at?: string
          id?: string
          item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_addons_addon_item_id_fkey"
            columns: ["addon_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_addons_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_images: {
        Row: {
          created_at: string | null
          display_order: number | null
          id: string
          is_cover: boolean | null
          item_id: string
          url: string
        }
        Insert: {
          created_at?: string | null
          display_order?: number | null
          id?: string
          is_cover?: boolean | null
          item_id: string
          url: string
        }
        Update: {
          created_at?: string | null
          display_order?: number | null
          id?: string
          is_cover?: boolean | null
          item_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_images_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_stories: {
        Row: {
          display_order: number | null
          item_id: string
          story_id: string
        }
        Insert: {
          display_order?: number | null
          item_id: string
          story_id: string
        }
        Update: {
          display_order?: number | null
          item_id?: string
          story_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_stories_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_stories_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "artist_stories"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          artist_id: string
          bogo_percent: number | null
          category: string | null
          created_at: string
          description: string | null
          featured_order: number | null
          free_shipping: boolean | null
          height_in: number | null
          id: string
          image_url: string | null
          is_addon: boolean
          is_featured: boolean | null
          keep_full_quality: boolean
          length_in: number | null
          media_archived_at: string | null
          price: number
          quantity: number
          sale_ends_at: string | null
          sale_percent: number | null
          sale_price: number | null
          shipping_cost: number | null
          sold_off_platform_at: string | null
          status: string | null
          tags: string | null
          tax_category: string | null
          title: string
          updated_at: string
          video_url: string | null
          view_count: number | null
          weight_oz: number | null
          width_in: number | null
        }
        Insert: {
          artist_id: string
          category?: string | null
          created_at?: string
          description?: string | null
          featured_order?: number | null
          free_shipping?: boolean | null
          height_in?: number | null
          id?: string
          image_url?: string | null
          is_addon?: boolean
          is_featured?: boolean | null
          keep_full_quality?: boolean
          length_in?: number | null
          media_archived_at?: string | null
          price: number
          quantity?: number
          sale_ends_at?: string | null
          sale_percent?: number | null
          shipping_cost?: number | null
          sold_off_platform_at?: string | null
          status?: string | null
          tags?: string | null
          tax_category?: string | null
          title: string
          updated_at?: string
          video_url?: string | null
          view_count?: number | null
          weight_oz?: number | null
          width_in?: number | null
        }
        Update: {
          artist_id?: string
          category?: string | null
          created_at?: string
          description?: string | null
          featured_order?: number | null
          free_shipping?: boolean | null
          height_in?: number | null
          id?: string
          image_url?: string | null
          is_addon?: boolean
          is_featured?: boolean | null
          keep_full_quality?: boolean
          length_in?: number | null
          media_archived_at?: string | null
          price?: number
          quantity?: number
          sale_ends_at?: string | null
          sale_percent?: number | null
          shipping_cost?: number | null
          sold_off_platform_at?: string | null
          status?: string | null
          tags?: string | null
          tax_category?: string | null
          title?: string
          updated_at?: string
          video_url?: string | null
          view_count?: number | null
          weight_oz?: number | null
          width_in?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "items_artist_id_fkey"
            columns: ["artist_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string | null
          id: string
          read_at: string | null
          sender_id: string
        }
        Insert: {
          body: string
          conversation_id: string
          created_at?: string | null
          id?: string
          read_at?: string | null
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string | null
          id?: string
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_reset_requests: {
        Row: {
          created_at: string
          expires_at: string
          factor_id: string
          id: string
          token_hash: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          factor_id: string
          id?: string
          token_hash: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          factor_id?: string
          id?: string
          token_hash?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      order_fulfillments: {
        Row: {
          artist_id: string | null
          carrier: string | null
          created_at: string
          delivered_at: string | null
          easypost_shipment_id: string | null
          id: string
          insurance_amount_cents: number | null
          insurance_id: string | null
          label_cost_cents: number | null
          label_url: string | null
          notes: string | null
          order_id: string
          overdue_notified_at: string | null
          payout_eligible_at: string | null
          payout_status: string
          quoted_carrier: string | null
          quoted_cents: number | null
          quoted_rate_id: string | null
          quoted_service: string | null
          quoted_shipment_id: string | null
          quoted_tier: string | null
          shipped_at: string | null
          status: string
          tracking_number: string | null
          updated_at: string
        }
        Insert: {
          artist_id?: string | null
          carrier?: string | null
          created_at?: string
          delivered_at?: string | null
          easypost_shipment_id?: string | null
          id?: string
          insurance_amount_cents?: number | null
          insurance_id?: string | null
          label_cost_cents?: number | null
          label_url?: string | null
          notes?: string | null
          order_id: string
          overdue_notified_at?: string | null
          payout_eligible_at?: string | null
          payout_status?: string
          quoted_carrier?: string | null
          quoted_cents?: number | null
          quoted_rate_id?: string | null
          quoted_service?: string | null
          quoted_shipment_id?: string | null
          quoted_tier?: string | null
          shipped_at?: string | null
          status?: string
          tracking_number?: string | null
          updated_at?: string
        }
        Update: {
          artist_id?: string | null
          carrier?: string | null
          created_at?: string
          delivered_at?: string | null
          easypost_shipment_id?: string | null
          id?: string
          insurance_amount_cents?: number | null
          insurance_id?: string | null
          label_cost_cents?: number | null
          label_url?: string | null
          notes?: string | null
          order_id?: string
          overdue_notified_at?: string | null
          payout_eligible_at?: string | null
          payout_status?: string
          quoted_carrier?: string | null
          quoted_cents?: number | null
          quoted_rate_id?: string | null
          quoted_service?: string | null
          quoted_shipment_id?: string | null
          quoted_tier?: string | null
          shipped_at?: string | null
          status?: string
          tracking_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_fulfillments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_fulfillments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          artist_id: string | null
          cancelled_at: string | null
          created_at: string
          deal_group: string | null
          deal_standalone_cents: number | null
          id: string
          item_image_url: string | null
          item_price: number
          item_title: string | null
          label_cost_cents: number | null
          order_id: string
          product_id: string
          quantity: number
        }
        Insert: {
          artist_id?: string | null
          cancelled_at?: string | null
          created_at?: string
          deal_group?: string | null
          deal_standalone_cents?: number | null
          id?: string
          item_image_url?: string | null
          item_price: number
          item_title?: string | null
          label_cost_cents?: number | null
          order_id: string
          product_id: string
          quantity: number
        }
        Update: {
          artist_id?: string | null
          cancelled_at?: string | null
          created_at?: string
          deal_group?: string | null
          deal_standalone_cents?: number | null
          id?: string
          item_image_url?: string | null
          item_price?: number
          item_title?: string | null
          label_cost_cents?: number | null
          order_id?: string
          product_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          carrier: string | null
          created_at: string
          delivered_at: string | null
          destination_state: string | null
          id: string
          insurance_amount_cents: number | null
          insurance_id: string | null
          label_cost_cents: number | null
          label_url: string | null
          notes: string | null
          overdue_notified_at: string | null
          payout_eligible_at: string | null
          payout_status: string | null
          review_request_sent_at: string | null
          shipped_at: string | null
          shipping_address: Json | null
          status: string
          stripe_payment_intent_id: string | null
          total_amount: number
          tracking_number: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          carrier?: string | null
          created_at?: string
          delivered_at?: string | null
          destination_state?: string | null
          id?: string
          insurance_amount_cents?: number | null
          insurance_id?: string | null
          label_cost_cents?: number | null
          label_url?: string | null
          notes?: string | null
          overdue_notified_at?: string | null
          payout_eligible_at?: string | null
          payout_status?: string | null
          review_request_sent_at?: string | null
          shipped_at?: string | null
          shipping_address?: Json | null
          status?: string
          stripe_payment_intent_id?: string | null
          total_amount: number
          tracking_number?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          carrier?: string | null
          created_at?: string
          delivered_at?: string | null
          destination_state?: string | null
          id?: string
          insurance_amount_cents?: number | null
          insurance_id?: string | null
          label_cost_cents?: number | null
          label_url?: string | null
          notes?: string | null
          overdue_notified_at?: string | null
          payout_eligible_at?: string | null
          payout_status?: string | null
          review_request_sent_at?: string | null
          shipped_at?: string | null
          shipping_address?: Json | null
          status?: string
          stripe_payment_intent_id?: string | null
          total_amount?: number
          tracking_number?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      owner_contributions: {
        Row: {
          amount_cents: number
          created_at: string
          date: string
          description: string
          id: string
          notes: string | null
        }
        Insert: {
          amount_cents: number
          created_at?: string
          date: string
          description: string
          id?: string
          notes?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          date?: string
          description?: string
          id?: string
          notes?: string | null
        }
        Relationships: []
      }
      owner_distributions: {
        Row: {
          amount_cents: number
          created_at: string
          date: string
          description: string
          id: string
          notes: string | null
        }
        Insert: {
          amount_cents: number
          created_at?: string
          date: string
          description: string
          id?: string
          notes?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          date?: string
          description?: string
          id?: string
          notes?: string | null
        }
        Relationships: []
      }
      page_views: {
        Row: {
          created_at: string
          id: string
          path: string
          referrer: string | null
          visitor_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          path: string
          referrer?: string | null
          visitor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          path?: string
          referrer?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      platform_expenses: {
        Row: {
          amount_cents: number
          category: string
          created_at: string
          date: string
          description: string
          id: string
          notes: string | null
          vendor: string
        }
        Insert: {
          amount_cents: number
          category: string
          created_at?: string
          date: string
          description: string
          id?: string
          notes?: string | null
          vendor: string
        }
        Update: {
          amount_cents?: number
          category?: string
          created_at?: string
          date?: string
          description?: string
          id?: string
          notes?: string | null
          vendor?: string
        }
        Relationships: []
      }
      product_reviews: {
        Row: {
          artist_id: string | null
          comment: string | null
          created_at: string | null
          id: string
          item_id: string | null
          item_name: string | null
          rating: number
          reviewer_name: string | null
          user_id: string
        }
        Insert: {
          artist_id?: string | null
          comment?: string | null
          created_at?: string | null
          id?: string
          item_id?: string | null
          item_name?: string | null
          rating: number
          reviewer_name?: string | null
          user_id: string
        }
        Update: {
          artist_id?: string | null
          comment?: string | null
          created_at?: string | null
          id?: string
          item_id?: string | null
          item_name?: string | null
          rating?: number
          reviewer_name?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          accepts_custom_orders: boolean | null
          avatar_url: string | null
          bio: string | null
          bio_blocks: Json | null
          created_at: string
          forum_ban_reason: string | null
          forum_banned: boolean
          forum_banned_at: string | null
          forum_banned_by: string | null
          full_name: string | null
          id: string
          is_bio_published: boolean
          location: string | null
          role: Database["public"]["Enums"]["user_role"]
          terms_agreed_at: string | null
          terms_reagreement_notified_at: string | null
          terms_version: number | null
          updated_at: string
          username: string | null
        }
        Insert: {
          accepts_custom_orders?: boolean | null
          avatar_url?: string | null
          bio?: string | null
          bio_blocks?: Json | null
          created_at?: string
          forum_ban_reason?: string | null
          forum_banned?: boolean
          forum_banned_at?: string | null
          forum_banned_by?: string | null
          full_name?: string | null
          id: string
          is_bio_published?: boolean
          location?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          terms_agreed_at?: string | null
          terms_reagreement_notified_at?: string | null
          terms_version?: number | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          accepts_custom_orders?: boolean | null
          avatar_url?: string | null
          bio?: string | null
          bio_blocks?: Json | null
          created_at?: string
          forum_ban_reason?: string | null
          forum_banned?: boolean
          forum_banned_at?: string | null
          forum_banned_by?: string | null
          full_name?: string | null
          id?: string
          is_bio_published?: boolean
          location?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          terms_agreed_at?: string | null
          terms_reagreement_notified_at?: string | null
          terms_version?: number | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      rate_limit_events: {
        Row: {
          created_at: string
          endpoint: string
          id: string
          identifier: string
        }
        Insert: {
          created_at?: string
          endpoint: string
          id?: string
          identifier: string
        }
        Update: {
          created_at?: string
          endpoint?: string
          id?: string
          identifier?: string
        }
        Relationships: []
      }
      rate_limit_log: {
        Row: {
          created_at: string | null
          endpoint: string
          id: number
          identifier: string
        }
        Insert: {
          created_at?: string | null
          endpoint: string
          id?: number
          identifier: string
        }
        Update: {
          created_at?: string | null
          endpoint?: string
          id?: number
          identifier?: string
        }
        Relationships: []
      }
      return_requests: {
        Row: {
          artist_condition: string | null
          artist_condition_photo_path: string | null
          artist_id: string | null
          artist_reported_at: string | null
          carrier_claim_needed: boolean
          claimed_refund_amount_cents: number | null
          created_at: string
          customer_photo_path: string | null
          dispute_flagged: boolean
          id: string
          is_full_refund: boolean
          label_cost_cents: number
          order_id: string
          reason: string
          refund_amount_cents: number | null
          refunded_at: string | null
          return_label_url: string | null
          return_tracking_number: string | null
          status: string
          stripe_refund_id: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          artist_condition?: string | null
          artist_condition_photo_path?: string | null
          artist_id?: string | null
          artist_reported_at?: string | null
          carrier_claim_needed?: boolean
          claimed_refund_amount_cents?: number | null
          created_at?: string
          customer_photo_path?: string | null
          dispute_flagged?: boolean
          id?: string
          is_full_refund?: boolean
          label_cost_cents?: number
          order_id: string
          reason: string
          refund_amount_cents?: number | null
          refunded_at?: string | null
          return_label_url?: string | null
          return_tracking_number?: string | null
          status?: string
          stripe_refund_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          artist_condition?: string | null
          artist_condition_photo_path?: string | null
          artist_id?: string | null
          artist_reported_at?: string | null
          carrier_claim_needed?: boolean
          claimed_refund_amount_cents?: number | null
          created_at?: string
          customer_photo_path?: string | null
          dispute_flagged?: boolean
          id?: string
          is_full_refund?: boolean
          label_cost_cents?: number
          order_id?: string
          reason?: string
          refund_amount_cents?: number | null
          refunded_at?: string | null
          return_label_url?: string | null
          return_tracking_number?: string | null
          status?: string
          stripe_refund_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "return_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          artist_id: string | null
          customer_id: string | null
          id: string
          item_id: string | null
          quantity: number
          sale_date: string
          status: string | null
          total_amount: number
        }
        Insert: {
          artist_id?: string | null
          customer_id?: string | null
          id?: string
          item_id?: string | null
          quantity: number
          sale_date?: string
          status?: string | null
          total_amount: number
        }
        Update: {
          artist_id?: string | null
          customer_id?: string | null
          id?: string
          item_id?: string | null
          quantity?: number
          sale_date?: string
          status?: string | null
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_searches: {
        Row: {
          created_at: string
          filters: Json
          id: string
          label: string | null
          query: string
          user_id: string
        }
        Insert: {
          created_at?: string
          filters?: Json
          id?: string
          label?: string | null
          query: string
          user_id: string
        }
        Update: {
          created_at?: string
          filters?: Json
          id?: string
          label?: string | null
          query?: string
          user_id?: string
        }
        Relationships: []
      }
      shipping_quotes: {
        Row: {
          artist_id: string
          carrier: string
          cents: number
          created_at: string
          delivery_days: number | null
          expires_at: string
          id: string
          rate_id: string
          service: string
          shipment_id: string
          tier: string
          user_id: string
        }
        Insert: {
          artist_id: string
          carrier: string
          cents: number
          created_at?: string
          delivery_days?: number | null
          expires_at?: string
          id?: string
          rate_id?: string
          service: string
          shipment_id?: string
          tier: string
          user_id: string
        }
        Update: {
          artist_id?: string
          carrier?: string
          cents?: number
          created_at?: string
          delivery_days?: number | null
          expires_at?: string
          id?: string
          rate_id?: string
          service?: string
          shipment_id?: string
          tier?: string
          user_id?: string
        }
        Relationships: []
      }
      stripe_disputes: {
        Row: {
          amount_cents: number
          created_at: string
          dispute_id: string
          evidence_due_by: string | null
          id: string
          order_id: string | null
          outcome: string | null
          payment_intent_id: string
          reason: string
          resolved_at: string | null
          status: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          dispute_id: string
          evidence_due_by?: string | null
          id?: string
          order_id?: string | null
          outcome?: string | null
          payment_intent_id: string
          reason: string
          resolved_at?: string | null
          status?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          dispute_id?: string
          evidence_due_by?: string | null
          id?: string
          order_id?: string | null
          outcome?: string | null
          payment_intent_id?: string
          reason?: string
          resolved_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_disputes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_disputes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          amount_total: number
          artist_payout: number
          created_at: string
          customer_id: string | null
          effective_fee_percent: number | null
          id: string
          order_id: string
          payout_eligible_at: string | null
          payout_status: string | null
          platform_fee: number
          status: string
          stripe_fee_cents: number | null
          stripe_payment_intent_id: string | null
          updated_at: string
        }
        Insert: {
          amount_total: number
          artist_payout: number
          created_at?: string
          customer_id?: string | null
          effective_fee_percent?: number | null
          id?: string
          order_id: string
          payout_eligible_at?: string | null
          payout_status?: string | null
          platform_fee: number
          status: string
          stripe_fee_cents?: number | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_total?: number
          artist_payout?: number
          created_at?: string
          customer_id?: string | null
          effective_fee_percent?: number | null
          id?: string
          order_id?: string
          payout_eligible_at?: string | null
          payout_status?: string | null
          platform_fee?: number
          status?: string
          stripe_fee_cents?: number | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      wishlists: {
        Row: {
          created_at: string
          id: string
          item_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlists_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_artists: {
        Row: {
          admin_suspended: boolean | null
          admin_suspended_reason: string | null
          custom_fee_percent: number | null
          deactivated: boolean | null
          email: string | null
          full_name: string | null
          has_ship_from: boolean | null
          joined_at: string | null
          on_break: boolean | null
          payout_enabled: boolean | null
          shop_published: boolean | null
          store_name: string | null
          stripe_connect_id: string | null
          stripe_connected: boolean | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "artist_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_order_fulfillments: {
        Row: {
          artist_name: string | null
          carrier: string | null
          customer_email: string | null
          customer_name: string | null
          delivered_at: string | null
          fulfillment_id: string | null
          insured_dollars: number | null
          label_cost_dollars: number | null
          order_date: string | null
          order_id: string | null
          order_ref: string | null
          order_status: string | null
          order_total_dollars: number | null
          payout_eligible_at: string | null
          payout_status: string | null
          shipped_at: string | null
          status: string | null
          store_name: string | null
          tracking_number: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_fulfillments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_fulfillments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      v_orders: {
        Row: {
          carrier: string | null
          customer_email: string | null
          customer_name: string | null
          delivered_at: string | null
          id: string | null
          items: string | null
          line_items: number | null
          order_date: string | null
          order_ref: string | null
          payout_eligible_at: string | null
          payout_status: string | null
          shipped_at: string | null
          status: string | null
          stores: string | null
          stripe_payment_intent_id: string | null
          total_dollars: number | null
          tracking_number: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_artist_last_logins: {
        Args: never
        Returns: {
          id: string
          last_sign_in_at: string
        }[]
      }
      admin_profiles_directory: {
        Args: never
        Returns: {
          account_deactivated_at: string
          admin_suspended: boolean
          admin_suspended_at: string
          admin_suspended_reason: string
          break_returns_at: string
          created_at: string
          custom_fee_expires_at: string
          custom_fee_percent: number
          email: string
          forum_ban_reason: string
          forum_banned: boolean
          full_name: string
          hero_opt_out: boolean
          id: string
          on_break: boolean
          store_name: string
          terms_reagreement_notified_at: string
          terms_version: number
        }[]
      }
      admin_purge_artist: { Args: { p_artist_id: string }; Returns: undefined }
      admin_set_forum_ban: {
        Args: { banned: boolean; reason: string; target_user_id: string }
        Returns: undefined
      }
      admin_storage_usage: { Args: never; Returns: Json }
      can_access_return_photo: {
        Args: { object_name: string }
        Returns: boolean
      }
      check_rate_limit: {
        Args: {
          p_endpoint: string
          p_identifier: string
          p_max_requests: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      convert_to_artist: {
        Args: { invite_code_input: string }
        Returns: undefined
      }
      create_artist_account: { Args: never; Returns: undefined }
      count_unanswered_conversations: {
        Args: { p_cutoff: string }
        Returns: number
      }
      current_terms_version: { Args: never; Returns: number }
      decrement_item_stock: {
        Args: { p_item_id: string; p_quantity: number }
        Returns: boolean
      }
      evaluate_artist_performance_metrics: {
        Args: { p_since?: string }
        Returns: {
          artist_id: string
          avg_rating: number
          avg_response_hours: number
          dispute_rate: number
        }[]
      }
      get_cron_secret: { Args: never; Returns: string }
      get_artist_signup_mode: { Args: never; Returns: string }
      get_own_profile: {
        Args: never
        Returns: {
          accepts_custom_orders: boolean | null
          avatar_url: string | null
          bio: string | null
          bio_blocks: Json | null
          created_at: string
          forum_ban_reason: string | null
          forum_banned: boolean
          forum_banned_at: string | null
          forum_banned_by: string | null
          full_name: string | null
          id: string
          is_bio_published: boolean
          location: string | null
          role: Database["public"]["Enums"]["user_role"]
          terms_agreed_at: string | null
          terms_reagreement_notified_at: string | null
          terms_version: number | null
          updated_at: string
          username: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_store_names: {
        Args: { p_user_ids: string[] }
        Returns: {
          store_name: string
          user_id: string
        }[]
      }
      increment_item_stock: {
        Args: { p_item_id: string; p_quantity: number }
        Returns: undefined
      }
      increment_item_view_count: {
        Args: { p_item_id: string }
        Returns: undefined
      }
      is_admin: { Args: never; Returns: boolean }
      is_artist: { Args: never; Returns: boolean }
      peek_rate_limit: {
        Args: {
          p_endpoint: string
          p_identifier: string
          p_max_requests: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      record_rate_limit_usage: {
        Args: {
          p_endpoint: string
          p_identifier: string
          p_window_seconds: number
        }
        Returns: undefined
      }
      record_terms_agreement: { Args: never; Returns: undefined }
      reserve_cart_items: { Args: { p_items: Json }; Returns: Json }
      user_has_artist_items_in_order: {
        Args: { p_order_id: string }
        Returns: boolean
      }
      validate_invite_code: { Args: { p_code: string }; Returns: boolean }
    }
    Enums: {
      user_role: "admin" | "artist" | "customer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      user_role: ["admin", "artist", "customer"],
    },
  },
} as const
