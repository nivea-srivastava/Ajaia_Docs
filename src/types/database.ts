export type DocumentPermission = "viewer" | "editor";
export type DocumentRole = "owner" | DocumentPermission;

export type TiptapMark = {
  type: string;
  attrs?: Record<string, unknown>;
};

export type TiptapNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
  text?: string;
};

export type TiptapDocumentContent = {
  type: "doc";
  content?: TiptapNode[];
};

export type ProfileRow = {
  id: string;
  email: string;
  full_name: string | null;
  created_at: string;
};

export type DocumentRow = {
  id: string;
  title: string;
  content: TiptapDocumentContent;
  owner_id: string;
  version: number;
  created_at: string;
  updated_at: string;
};

export type DocumentShareRow = {
  id: string;
  document_id: string;
  shared_with: string;
  permission: DocumentPermission;
  created_at: string;
};

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "12";
  };
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: {
          id: string;
          email: string;
          full_name?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      documents: {
        Row: DocumentRow;
        Insert: {
          id?: string;
          title?: string;
          content?: TiptapDocumentContent;
          owner_id: string;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          content?: TiptapDocumentContent;
          owner_id?: string;
          version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "documents_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      document_shares: {
        Row: DocumentShareRow;
        Insert: {
          id?: string;
          document_id: string;
          shared_with: string;
          permission: DocumentPermission;
          created_at?: string;
        };
        Update: {
          id?: string;
          document_id?: string;
          shared_with?: string;
          permission?: DocumentPermission;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "document_shares_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "document_shares_shared_with_fkey";
            columns: ["shared_with"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_document_owner: {
        Args: { p_document_id: string };
        Returns: boolean;
      };
      has_document_access: {
        Args: { p_document_id: string; p_min_permission?: string };
        Returns: boolean;
      };
      can_view_profile: {
        Args: { p_profile_id: string };
        Returns: boolean;
      };
      lookup_profile_by_email: {
        Args: { p_document_id: string; p_email: string };
        Returns: {
          id: string;
          email: string;
          full_name: string | null;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
