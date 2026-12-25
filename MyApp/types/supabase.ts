// Generado con el MCP de Supabase (generate_typescript_types) para el proyecto zoidnphuqxuvocoelrfj.
// No editar a mano: regenerar después de cada migración.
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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      adult_confirmations: {
        Row: {
          confirmed_at: string
          user_id: string
        }
        Insert: {
          confirmed_at?: string
          user_id?: string
        }
        Update: {
          confirmed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "adult_confirmations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_events: {
        Row: {
          app_version: string | null
          created_at: string
          id: number
          name: string
          platform: string | null
          props: Json
          user_id: string
        }
        Insert: {
          app_version?: string | null
          created_at?: string
          id?: never
          name: string
          platform?: string | null
          props?: Json
          user_id?: string
        }
        Update: {
          app_version?: string | null
          created_at?: string
          id?: never
          name?: string
          platform?: string | null
          props?: Json
          user_id?: string
        }
        Relationships: []
      }
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campuses: {
        Row: {
          campus: string
          city: string
          created_at: string
          id: string
          is_active: boolean
          latitude: number
          longitude: number
          short_name: string
          state: string
          university: string
        }
        Insert: {
          campus: string
          city: string
          created_at?: string
          id?: string
          is_active?: boolean
          latitude: number
          longitude: number
          short_name: string
          state: string
          university: string
        }
        Update: {
          campus?: string
          city?: string
          created_at?: string
          id?: string
          is_active?: boolean
          latitude?: number
          longitude?: number
          short_name?: string
          state?: string
          university?: string
        }
        Relationships: [
          {
            foreignKeyName: "campuses_short_name_fkey"
            columns: ["short_name"]
            isOneToOne: false
            referencedRelation: "universities"
            referencedColumns: ["short_name"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          created_at: string
          id: string
          last_message: string
          last_message_at: string
          mentor_id: string
          student_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_message?: string
          last_message_at?: string
          mentor_id: string
          student_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message?: string
          last_message_at?: string
          mentor_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_sessions_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_sessions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          created_at: string
          id: string
          post_id: string
          text: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          text: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_answer_comments: {
        Row: {
          answer_id: string
          content: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          answer_id: string
          content: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          answer_id?: string
          content?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_answer_comments_answer_id_fkey"
            columns: ["answer_id"]
            isOneToOne: false
            referencedRelation: "forum_answers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_answer_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_answer_likes: {
        Row: {
          answer_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          answer_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          answer_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_answer_likes_answer_id_fkey"
            columns: ["answer_id"]
            isOneToOne: false
            referencedRelation: "forum_answers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_answer_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_answers: {
        Row: {
          content: string
          created_at: string
          id: string
          question_id: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          question_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "forum_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_answers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_categories: {
        Row: {
          icon: string
          is_active: boolean
          name: string
          position: number
          slug: string
        }
        Insert: {
          icon: string
          is_active?: boolean
          name: string
          position?: number
          slug: string
        }
        Update: {
          icon?: string
          is_active?: boolean
          name?: string
          position?: number
          slug?: string
        }
        Relationships: []
      }
      forum_questions: {
        Row: {
          category: string
          created_at: string
          id: string
          title: string
          user_id: string
        }
        Insert: {
          category?: string
          created_at?: string
          id?: string
          title: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_questions_category_fkey"
            columns: ["category"]
            isOneToOne: false
            referencedRelation: "forum_categories"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "forum_questions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: string
        }
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "friendships_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      housing_listings: {
        Row: {
          available_from: string
          campus_id: string
          created_at: string
          description: string
          expires_at: string
          furnished: boolean
          hidden_at: string | null
          id: string
          kind: string
          living_preference: string | null
          min_stay_months: number | null
          owner_id: string
          photo_paths: string[]
          price_mxn: number
          services: string[]
          status: string
          zone: string
        }
        Insert: {
          available_from: string
          campus_id: string
          created_at?: string
          description?: string
          expires_at?: string
          furnished?: boolean
          hidden_at?: string | null
          id?: string
          kind: string
          living_preference?: string | null
          min_stay_months?: number | null
          owner_id?: string
          photo_paths?: string[]
          price_mxn: number
          services?: string[]
          status?: string
          zone: string
        }
        Update: {
          available_from?: string
          campus_id?: string
          created_at?: string
          description?: string
          expires_at?: string
          furnished?: boolean
          hidden_at?: string | null
          id?: string
          kind?: string
          living_preference?: string | null
          min_stay_months?: number | null
          owner_id?: string
          photo_paths?: string[]
          price_mxn?: number
          services?: string[]
          status?: string
          zone?: string
        }
        Relationships: [
          {
            foreignKeyName: "housing_listings_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campuses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "housing_listings_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      map_location_ratings: {
        Row: {
          location_id: string
          stars: number
          user_id: string
        }
        Insert: {
          location_id: string
          stars: number
          user_id: string
        }
        Update: {
          location_id?: string
          stars?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "map_location_ratings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "map_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_location_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      map_locations: {
        Row: {
          created_at: string
          created_by: string
          description: string
          id: string
          image_urls: string[]
          latitude: number
          longitude: number
          title: string
          types: string[]
          visibility: string
        }
        Insert: {
          created_at?: string
          created_by: string
          description?: string
          id?: string
          image_urls?: string[]
          latitude: number
          longitude: number
          title: string
          types?: string[]
          visibility?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          image_urls?: string[]
          latitude?: number
          longitude?: number
          title?: string
          types?: string[]
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "map_locations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mentors: {
        Row: {
          bio: string
          created_at: string
          is_available: boolean
          rating: number | null
          topics: string[]
          user_id: string
        }
        Insert: {
          bio?: string
          created_at?: string
          is_available?: boolean
          rating?: number | null
          topics?: string[]
          user_id: string
        }
        Update: {
          bio?: string
          created_at?: string
          is_available?: boolean
          rating?: number | null
          topics?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentors_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          sender_id: string
          session_id: string
          text: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          sender_id: string
          session_id: string
          text: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          sender_id?: string
          session_id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          content_id: string | null
          content_text: string | null
          created_at: string
          from_user_id: string
          id: string
          read: boolean
          related_content_id: string | null
          type: string
          user_id: string
        }
        Insert: {
          content_id?: string | null
          content_text?: string | null
          created_at?: string
          from_user_id: string
          id?: string
          read?: boolean
          related_content_id?: string | null
          type: string
          user_id: string
        }
        Update: {
          content_id?: string | null
          content_text?: string | null
          created_at?: string
          from_user_id?: string
          id?: string
          read?: boolean
          related_content_id?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_from_user_id_fkey"
            columns: ["from_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_attendees: {
        Row: {
          chat_notified: boolean
          joined_at: string
          last_read_at: string
          plan_id: string
          status: string
          user_id: string
        }
        Insert: {
          chat_notified?: boolean
          joined_at?: string
          last_read_at?: string
          plan_id: string
          status?: string
          user_id: string
        }
        Update: {
          chat_notified?: boolean
          joined_at?: string
          last_read_at?: string
          plan_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_attendees_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_messages: {
        Row: {
          created_at: string
          id: string
          plan_id: string
          sender_id: string
          text: string
        }
        Insert: {
          created_at?: string
          id?: string
          plan_id: string
          sender_id?: string
          text: string
        }
        Update: {
          created_at?: string
          id?: string
          plan_id?: string
          sender_id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_messages_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          attendee_count: number
          campus_id: string | null
          capacity: number
          category: string
          created_at: string
          details: string
          id: string
          organizer_id: string
          photo_path: string | null
          place: string
          reminded_at: string | null
          starts_at: string
          starts_tz: string
          status: string
          time_set_at: string
          title: string
          visibility: string
        }
        Insert: {
          attendee_count?: number
          campus_id?: string | null
          capacity: number
          category: string
          created_at?: string
          details?: string
          id?: string
          organizer_id: string
          photo_path?: string | null
          place: string
          reminded_at?: string | null
          starts_at: string
          starts_tz: string
          status?: string
          time_set_at?: string
          title: string
          visibility?: string
        }
        Update: {
          attendee_count?: number
          campus_id?: string | null
          capacity?: number
          category?: string
          created_at?: string
          details?: string
          id?: string
          organizer_id?: string
          photo_path?: string | null
          place?: string
          reminded_at?: string | null
          starts_at?: string
          starts_tz?: string
          status?: string
          time_set_at?: string
          title?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "plans_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campuses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plans_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          caption: string
          created_at: string
          id: string
          image_url: string | null
          user_id: string
        }
        Insert: {
          caption?: string
          created_at?: string
          id?: string
          image_url?: string | null
          user_id: string
        }
        Update: {
          caption?: string
          created_at?: string
          id?: string
          image_url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          campus_id: string | null
          created_at: string
          discoverable: boolean
          id: string
          interests: string[]
          name: string
          notifications_enabled: boolean
          origin: string | null
          origin_state: string | null
          photo_url: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          university: string | null
        }
        Insert: {
          campus_id?: string | null
          created_at?: string
          discoverable?: boolean
          id: string
          interests?: string[]
          name?: string
          notifications_enabled?: boolean
          origin?: string | null
          origin_state?: string | null
          photo_url?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          university?: string | null
        }
        Update: {
          campus_id?: string | null
          created_at?: string
          discoverable?: boolean
          id?: string
          interests?: string[]
          name?: string
          notifications_enabled?: boolean
          origin?: string | null
          origin_state?: string | null
          photo_url?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          university?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campuses"
            referencedColumns: ["id"]
          },
        ]
      }
      push_queue: {
        Row: {
          attempts: number
          body: string
          created_at: string
          data: Json
          id: string
          sent_at: string | null
          status: string
          title: string
          user_id: string
        }
        Insert: {
          attempts?: number
          body?: string
          created_at?: string
          data?: Json
          id?: string
          sent_at?: string | null
          status?: string
          title: string
          user_id: string
        }
        Update: {
          attempts?: number
          body?: string
          created_at?: string
          data?: Json
          id?: string
          sent_at?: string | null
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_queue_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      raite_requests: {
        Row: {
          accepted_by: string | null
          created_at: string
          from_lat: number | null
          from_lng: number | null
          recipients: string[]
          requester_id: string
          status: string
          to_lat: number
          to_lng: number
        }
        Insert: {
          accepted_by?: string | null
          created_at?: string
          from_lat?: number | null
          from_lng?: number | null
          recipients: string[]
          requester_id: string
          status?: string
          to_lat: number
          to_lng: number
        }
        Update: {
          accepted_by?: string | null
          created_at?: string
          from_lat?: number | null
          from_lng?: number | null
          recipients?: string[]
          requester_id?: string
          status?: string
          to_lat?: number
          to_lng?: number
        }
        Relationships: [
          {
            foreignKeyName: "raite_requests_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raite_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      raite_seats: {
        Row: {
          created_at: string
          passenger_id: string
          raite_id: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          passenger_id: string
          raite_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          passenger_id?: string
          raite_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "raite_seats_passenger_id_fkey"
            columns: ["passenger_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raite_seats_raite_id_fkey"
            columns: ["raite_id"]
            isOneToOne: false
            referencedRelation: "raites"
            referencedColumns: ["id"]
          },
        ]
      }
      raites: {
        Row: {
          created_at: string
          departs_at: string
          departure_tz: string
          destination: string
          driver_id: string
          id: string
          notes: string
          origin: string
          seats: number
          seats_taken: number
          status: string
          university: string
        }
        Insert: {
          created_at?: string
          departs_at: string
          departure_tz: string
          destination: string
          driver_id: string
          id?: string
          notes?: string
          origin: string
          seats?: number
          seats_taken?: number
          status?: string
          university: string
        }
        Update: {
          created_at?: string
          departs_at?: string
          departure_tz?: string
          destination?: string
          driver_id?: string
          id?: string
          notes?: string
          origin?: string
          seats?: number
          seats_taken?: number
          status?: string
          university?: string
        }
        Relationships: [
          {
            foreignKeyName: "raites_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raites_university_fkey"
            columns: ["university"]
            isOneToOne: false
            referencedRelation: "universities"
            referencedColumns: ["short_name"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          id: string
          reason: string
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          target_id: string
          target_type: string
        }
        Insert: {
          created_at?: string
          id?: string
          reason: string
          reporter_id: string
          status?: string
          target_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          target_type: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          reporter_id?: string
          status?: string
          target_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      roomie_profiles: {
        Row: {
          cleanliness: number
          guests: number
          noise: number
          pets: number
          schedule: number
          smoking: number
          user_id: string
        }
        Insert: {
          cleanliness: number
          guests: number
          noise: number
          pets: number
          schedule: number
          smoking: number
          user_id?: string
        }
        Update: {
          cleanliness?: number
          guests?: number
          noise?: number
          pets?: number
          schedule?: number
          smoking?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "roomie_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      universities: {
        Row: {
          created_at: string
          name: string
          short_name: string
        }
        Insert: {
          created_at?: string
          name: string
          short_name: string
        }
        Update: {
          created_at?: string
          name?: string
          short_name?: string
        }
        Relationships: []
      }
      university_domains: {
        Row: {
          created_at: string
          domain: string
          university: string
        }
        Insert: {
          created_at?: string
          domain: string
          university: string
        }
        Update: {
          created_at?: string
          domain?: string
          university?: string
        }
        Relationships: [
          {
            foreignKeyName: "university_domains_university_fkey"
            columns: ["university"]
            isOneToOne: false
            referencedRelation: "universities"
            referencedColumns: ["short_name"]
          },
        ]
      }
      university_requests: {
        Row: {
          campus: string
          city: string
          created_at: string
          email: string | null
          email_confirmed_at: string | null
          email_domain: string | null
          id: string
          name: string
          rejection_reason: string | null
          resolved_at: string | null
          state: string
          status: string
          university: string | null
          user_id: string
        }
        Insert: {
          campus: string
          city: string
          created_at?: string
          email?: string | null
          email_confirmed_at?: string | null
          email_domain?: never
          id?: string
          name: string
          rejection_reason?: string | null
          resolved_at?: string | null
          state: string
          status: string
          university?: string | null
          user_id: string
        }
        Update: {
          campus?: string
          city?: string
          created_at?: string
          email?: string | null
          email_confirmed_at?: string | null
          email_domain?: never
          id?: string
          name?: string
          rejection_reason?: string | null
          resolved_at?: string | null
          state?: string
          status?: string
          university?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "university_requests_university_fkey"
            columns: ["university"]
            isOneToOne: false
            referencedRelation: "universities"
            referencedColumns: ["short_name"]
          },
          {
            foreignKeyName: "university_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      university_verifications: {
        Row: {
          email: string
          expiry_reminders: number
          university: string
          user_id: string
          verified_at: string
        }
        Insert: {
          email: string
          expiry_reminders?: number
          university: string
          user_id: string
          verified_at?: string
        }
        Update: {
          email?: string
          expiry_reminders?: number
          university?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "university_verifications_university_fkey"
            columns: ["university"]
            isOneToOne: false
            referencedRelation: "universities"
            referencedColumns: ["short_name"]
          },
          {
            foreignKeyName: "university_verifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_raite: { Args: { p_requester_id: string }; Returns: undefined }
      admin_delete_user: { Args: { p_user_id: string }; Returns: undefined }
      admin_list_university_domains: {
        Args: never
        Returns: {
          domain: string
          university: string
          verified_count: number
        }[]
      }
      admin_list_users: {
        Args: never
        Returns: {
          created_at: string
          email: string
          id: string
          is_admin: boolean
          is_mentor: boolean
          name: string
          photo_url: string
          university: string
        }[]
      }
      admin_set_listing_hidden: {
        Args: { p_hidden: boolean; p_listing_id: string }
        Returns: undefined
      }
      approve_university_request: {
        Args: {
          p_campuses?: Json
          p_name?: string
          p_request_id: string
          p_short_name: string
        }
        Returns: Json
      }
      cancel_plan: { Args: { p_plan_id: string }; Returns: Json }
      cancel_raite: { Args: { p_raite_id: string }; Returns: Json }
      cancel_raite_seat: { Args: { p_raite_id: string }; Returns: Json }
      confirm_university_verification: { Args: { p_code: string }; Returns: Json }
      delete_my_account: { Args: never; Returns: undefined }
      get_university_badge: { Args: { p_user_id: string }; Returns: string }
      is_admin: { Args: never; Returns: boolean }
      join_plan: {
        Args: { p_accept_blocked?: boolean; p_plan_id: string }
        Returns: Json
      }
      leave_plan: { Args: { p_plan_id: string }; Returns: Json }
      mark_plan_chat_read: { Args: { p_plan_id: string }; Returns: undefined }
      my_plan_chats: {
        Args: Record<PropertyKey, never>
        Returns: {
          category: string
          last_at: string
          last_sender_id: string
          last_sender_name: string
          last_text: string
          plan_id: string
          starts_at: string
          title: string
          unread: number
        }[]
      }
      my_university_verification: {
        Args: never
        Returns: Json
      }
      publish_plan: {
        Args: {
          p_capacity: number
          p_category: string
          p_details?: string
          p_photo_path?: string
          p_place: string
          p_starts_at: string
          p_starts_tz: string
          p_title: string
          p_visibility?: string
        }
        Returns: Json
      }
      publish_raite: {
        Args: {
          p_departs_at: string
          p_departure_tz: string
          p_destination: string
          p_notes?: string
          p_origin: string
          p_seats: number
        }
        Returns: Json
      }
      reject_university_request: {
        Args: { p_reason: string; p_request_id: string }
        Returns: Json
      }
      remove_attendee: {
        Args: { p_plan_id: string; p_user_id: string }
        Returns: Json
      }
      renew_housing_listing: { Args: { p_listing_id: string }; Returns: string }
      request_raite_seat: { Args: { p_raite_id: string }; Returns: Json }
      respond_raite_seat: {
        Args: { p_accept: boolean; p_passenger_id: string; p_raite_id: string }
        Returns: Json
      }
      roommate_match: {
        Args: { p_listing_ids: string[] }
        Returns: {
          clashes: string[]
          level: string
          listing_id: string
          matches: string[]
          similar_habits: string[]
        }[]
      }
      search_forum: {
        Args: {
          p_after_created_at?: string
          p_after_id?: string
          p_after_rank?: number
          p_category?: string
          p_limit?: number
          p_query?: string
        }
        Returns: {
          answer_count: number
          answer_excerpt: string
          author_id: string
          author_name: string
          author_photo_url: string
          category: string
          created_at: string
          id: string
          match_rank: number
          title: string
        }[]
      }
      submit_university_request: {
        Args: {
          p_campus: string
          p_city: string
          p_email?: string
          p_name: string
          p_state: string
        }
        Returns: Json
      }
      suggest_people: {
        Args: { p_limit?: number }
        Returns: {
          id: string
          name: string
          origin_state: string
          photo_url: string
          same_campus: boolean
          same_state: boolean
          score: number
          shared_interests: string[]
          university: string
        }[]
      }
      update_plan: {
        Args: {
          p_capacity: number
          p_category: string
          p_details?: string
          p_photo_path?: string
          p_place: string
          p_plan_id: string
          p_starts_at: string
          p_starts_tz: string
          p_title: string
          p_visibility: string
        }
        Returns: Json
      }
      verify_with_account_email: {
        Args: never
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
  public: {
    Enums: {},
  },
} as const
