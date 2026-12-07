
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "agency_members": {
                  Row: {
                    "created_at": string,"role": Database["public"]['Enums']["agency_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"role"?: Database["public"]['Enums']["agency_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: Database["public"]['Enums']["agency_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agency_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"agency_settings": {
                  Row: {
                    "address": string | null,"default_attribution_window_months": number,"default_commission_rate": number,"default_escalation_days": number,"default_known_contact_window_hours": number,"default_quote_followup_days": number,"default_retention_months": number,"default_status_update_deadline_days": number,"email": string | null,"id": boolean,"legal_name": string | null,"logo_path": string | null,"phone": string | null,"tax_id": string | null,"trade_name": string,"updated_at": string,"verification_sample_pct": number,"weekly_digest_emails": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"default_attribution_window_months"?: number,"default_commission_rate"?: number,"default_escalation_days"?: number,"default_known_contact_window_hours"?: number,"default_quote_followup_days"?: number,"default_retention_months"?: number,"default_status_update_deadline_days"?: number,"email"?: string | null,"id"?: boolean,"legal_name"?: string | null,"logo_path"?: string | null,"phone"?: string | null,"tax_id"?: string | null,"trade_name"?: string,"updated_at"?: string,"verification_sample_pct"?: number,"weekly_digest_emails"?: (string)[]
                  }
                  Update: {
                    "address"?: string | null,"default_attribution_window_months"?: number,"default_commission_rate"?: number,"default_escalation_days"?: number,"default_known_contact_window_hours"?: number,"default_quote_followup_days"?: number,"default_retention_months"?: number,"default_status_update_deadline_days"?: number,"email"?: string | null,"id"?: boolean,"legal_name"?: string | null,"logo_path"?: string | null,"phone"?: string | null,"tax_id"?: string | null,"trade_name"?: string,"updated_at"?: string,"verification_sample_pct"?: number,"weekly_digest_emails"?: (string)[]
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_kind": Database["public"]['Enums']["actor_kind"],"after": Json | null,"before": Json | null,"company_id": string | null,"created_at": string,"entity_id": string | null,"entity_type": string,"id": number,"ip": unknown,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_kind": Database["public"]['Enums']["actor_kind"],"after"?: Json | null,"before"?: Json | null,"company_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: never,"ip"?: unknown,"user_agent"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_kind"?: Database["public"]['Enums']["actor_kind"],"after"?: Json | null,"before"?: Json | null,"company_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: never,"ip"?: unknown,"user_agent"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"commissions": {
                  Row: {
                    "accepted_on": string,"base_amount": number,"commission_amount": number,"company_id": string,"created_at": string,"id": string,"lead_id": string,"quote_id": string,"rate": number,"settlement_id": string | null,"updated_at": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_on": string,"base_amount": number,"commission_amount": number,"company_id": string,"created_at"?: string,"id"?: string,"lead_id": string,"quote_id": string,"rate": number,"settlement_id"?: string | null,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "accepted_on"?: string,"base_amount"?: number,"commission_amount"?: number,"company_id"?: string,"created_at"?: string,"id"?: string,"lead_id"?: string,"quote_id"?: string,"rate"?: number,"settlement_id"?: string | null,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "commissions_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "commissions_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "commissions_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: true
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "commissions_settlement_id_fkey"
      columns: ["settlement_id"]
isOneToOne: false
      referencedRelation: "settlements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "commissions_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "contact_name": string | null,"contact_phone": string | null,"created_at": string,"id": string,"joined_on": string,"legal_name": string | null,"notify_emails": (string)[],"notify_whatsapp": string | null,"service_area": string | null,"status": Database["public"]['Enums']["company_status"],"tax_id": string | null,"trade_name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"id"?: string,"joined_on"?: string,"legal_name"?: string | null,"notify_emails"?: (string)[],"notify_whatsapp"?: string | null,"service_area"?: string | null,"status"?: Database["public"]['Enums']["company_status"],"tax_id"?: string | null,"trade_name": string,"updated_at"?: string
                  }
                  Update: {
                    "contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"id"?: string,"joined_on"?: string,"legal_name"?: string | null,"notify_emails"?: (string)[],"notify_whatsapp"?: string | null,"service_area"?: string | null,"status"?: Database["public"]['Enums']["company_status"],"tax_id"?: string | null,"trade_name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"company_members": {
                  Row: {
                    "company_id": string,"created_at": string,"invited_by": string | null,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"invited_by"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"invited_by"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_members_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"company_settings": {
                  Row: {
                    "attribution_window_months": number,"commission_rate": number,"company_id": string,"escalation_days": number,"known_contact_window_hours": number,"quote_followup_days": number,"retention_months": number,"status_update_deadline_days": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attribution_window_months": number,"commission_rate": number,"company_id": string,"escalation_days": number,"known_contact_window_hours": number,"quote_followup_days": number,"retention_months": number,"status_update_deadline_days": number,"updated_at"?: string
                  }
                  Update: {
                    "attribution_window_months"?: number,"commission_rate"?: number,"company_id"?: string,"escalation_days"?: number,"known_contact_window_hours"?: number,"quote_followup_days"?: number,"retention_months"?: number,"status_update_deadline_days"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_settings_company_id_fkey"
      columns: ["company_id"]
isOneToOne: true
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"inbound_webhook_events": {
                  Row: {
                    "error": string | null,"id": number,"payload": NonNullable<Json>,"processed_at": string | null,"provider": Database["public"]['Enums']["lead_provider"],"received_at": string,"signature_valid": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "error"?: string | null,"id"?: never,"payload": NonNullable<Json>,"processed_at"?: string | null,"provider": Database["public"]['Enums']["lead_provider"],"received_at"?: string,"signature_valid": boolean
                  }
                  Update: {
                    "error"?: string | null,"id"?: never,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"provider"?: Database["public"]['Enums']["lead_provider"],"received_at"?: string,"signature_valid"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"dedupe_key": string | null,"finished_at": string | null,"id": number,"kind": string,"last_error": string | null,"locked_at": string | null,"max_attempts": number,"payload": NonNullable<Json>,"run_after": string,"status": Database["public"]['Enums']["job_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key"?: string | null,"finished_at"?: string | null,"id"?: never,"kind": string,"last_error"?: string | null,"locked_at"?: string | null,"max_attempts"?: number,"payload"?: NonNullable<Json>,"run_after"?: string,"status"?: Database["public"]['Enums']["job_status"]
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key"?: string | null,"finished_at"?: string | null,"id"?: never,"kind"?: string,"last_error"?: string | null,"locked_at"?: string | null,"max_attempts"?: number,"payload"?: NonNullable<Json>,"run_after"?: string,"status"?: Database["public"]['Enums']["job_status"]
                  }
                  Relationships: [
                    
                  ]
                },"lead_connection_forms": {
                  Row: {
                    "auto_detected": boolean,"campaign_label": string | null,"company_id": string,"connection_id": string,"created_at": string,"external_form_id": string,"id": string,"is_active": boolean,"last_sync_at": string | null,"name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_detected"?: boolean,"campaign_label"?: string | null,"company_id": string,"connection_id": string,"created_at"?: string,"external_form_id": string,"id"?: string,"is_active"?: boolean,"last_sync_at"?: string | null,"name"?: string | null
                  }
                  Update: {
                    "auto_detected"?: boolean,"campaign_label"?: string | null,"company_id"?: string,"connection_id"?: string,"created_at"?: string,"external_form_id"?: string,"id"?: string,"is_active"?: boolean,"last_sync_at"?: string | null,"name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_connection_forms_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_connection_forms_connection_id_fkey"
      columns: ["connection_id"]
isOneToOne: false
      referencedRelation: "lead_connections"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_connections": {
                  Row: {
                    "company_id": string,"created_at": string,"credentials_ciphertext": string | null,"credentials_expires_at": string | null,"credentials_hint": string | null,"external_account_id": string,"external_account_name": string | null,"id": string,"last_checked_at": string | null,"last_error": string | null,"last_lead_at": string | null,"last_sync_at": string | null,"provider": Database["public"]['Enums']["lead_provider"],"status": Database["public"]['Enums']["connection_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"credentials_ciphertext"?: string | null,"credentials_expires_at"?: string | null,"credentials_hint"?: string | null,"external_account_id": string,"external_account_name"?: string | null,"id"?: string,"last_checked_at"?: string | null,"last_error"?: string | null,"last_lead_at"?: string | null,"last_sync_at"?: string | null,"provider": Database["public"]['Enums']["lead_provider"],"status"?: Database["public"]['Enums']["connection_status"],"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"credentials_ciphertext"?: string | null,"credentials_expires_at"?: string | null,"credentials_hint"?: string | null,"external_account_id"?: string,"external_account_name"?: string | null,"id"?: string,"last_checked_at"?: string | null,"last_error"?: string | null,"last_lead_at"?: string | null,"last_sync_at"?: string | null,"provider"?: Database["public"]['Enums']["lead_provider"],"status"?: Database["public"]['Enums']["connection_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_connections_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_events": {
                  Row: {
                    "actor_id": string | null,"actor_kind": Database["public"]['Enums']["actor_kind"],"company_id": string,"created_at": string,"event_type": Database["public"]['Enums']["lead_event_type"],"from_status": Database["public"]['Enums']["lead_status"] | null,"id": number,"lead_id": string,"metadata": NonNullable<Json>,"note": string | null,"reason": string | null,"to_status": Database["public"]['Enums']["lead_status"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"actor_kind": Database["public"]['Enums']["actor_kind"],"company_id": string,"created_at"?: string,"event_type": Database["public"]['Enums']["lead_event_type"],"from_status"?: Database["public"]['Enums']["lead_status"] | null,"id"?: never,"lead_id": string,"metadata"?: NonNullable<Json>,"note"?: string | null,"reason"?: string | null,"to_status"?: Database["public"]['Enums']["lead_status"] | null
                  }
                  Update: {
                    "actor_id"?: string | null,"actor_kind"?: Database["public"]['Enums']["actor_kind"],"company_id"?: string,"created_at"?: string,"event_type"?: Database["public"]['Enums']["lead_event_type"],"from_status"?: Database["public"]['Enums']["lead_status"] | null,"id"?: never,"lead_id"?: string,"metadata"?: NonNullable<Json>,"note"?: string | null,"reason"?: string | null,"to_status"?: Database["public"]['Enums']["lead_status"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_events_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_events_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "ad_id": string | null,"ad_name": string | null,"adset_id": string | null,"adset_name": string | null,"anonymized_at": string | null,"attribution_ends_at": string,"attribution_starts_at": string,"attribution_window_months": number,"campaign": string | null,"campaign_id": string | null,"campaign_manual": boolean,"campaign_name": string | null,"company_id": string,"connection_id": string | null,"created_at": string,"created_by": string | null,"discard_reason": Database["public"]['Enums']["discard_reason"] | null,"duplicate_of_lead_id": string | null,"email": string | null,"escalated_at": string | null,"external_created_at": string | null,"external_form_id": string | null,"external_id": string | null,"external_page_id": string | null,"first_response_at": string | null,"form_answers": NonNullable<Json>,"form_name": string | null,"full_name": string | null,"id": string,"is_duplicate": boolean,"is_organic": boolean | null,"last_status_change_at": string,"municipality": string | null,"phone_e164": string | null,"phone_raw": string | null,"platform": string | null,"postal_code": string | null,"provider": Database["public"]['Enums']["lead_provider"] | null,"raw_payload": Json | null,"received_at": string,"rejection_reason": Database["public"]['Enums']["rejection_reason"] | null,"reminder_sent_at": string | null,"source": Database["public"]['Enums']["lead_source"],"status": Database["public"]['Enums']["lead_status"],"status_note": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_id"?: string | null,"ad_name"?: string | null,"adset_id"?: string | null,"adset_name"?: string | null,"anonymized_at"?: string | null,"attribution_ends_at": string,"attribution_starts_at": string,"attribution_window_months": number,"campaign"?: string | null,"campaign_id"?: string | null,"campaign_manual"?: boolean,"campaign_name"?: string | null,"company_id": string,"connection_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"discard_reason"?: Database["public"]['Enums']["discard_reason"] | null,"duplicate_of_lead_id"?: string | null,"email"?: string | null,"escalated_at"?: string | null,"external_created_at"?: string | null,"external_form_id"?: string | null,"external_id"?: string | null,"external_page_id"?: string | null,"first_response_at"?: string | null,"form_answers"?: NonNullable<Json>,"form_name"?: string | null,"full_name"?: string | null,"id"?: string,"is_duplicate"?: boolean,"is_organic"?: boolean | null,"last_status_change_at"?: string,"municipality"?: string | null,"phone_e164"?: string | null,"phone_raw"?: string | null,"platform"?: string | null,"postal_code"?: string | null,"provider"?: Database["public"]['Enums']["lead_provider"] | null,"raw_payload"?: Json | null,"received_at"?: string,"rejection_reason"?: Database["public"]['Enums']["rejection_reason"] | null,"reminder_sent_at"?: string | null,"source": Database["public"]['Enums']["lead_source"],"status"?: Database["public"]['Enums']["lead_status"],"status_note"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "ad_id"?: string | null,"ad_name"?: string | null,"adset_id"?: string | null,"adset_name"?: string | null,"anonymized_at"?: string | null,"attribution_ends_at"?: string,"attribution_starts_at"?: string,"attribution_window_months"?: number,"campaign"?: string | null,"campaign_id"?: string | null,"campaign_manual"?: boolean,"campaign_name"?: string | null,"company_id"?: string,"connection_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"discard_reason"?: Database["public"]['Enums']["discard_reason"] | null,"duplicate_of_lead_id"?: string | null,"email"?: string | null,"escalated_at"?: string | null,"external_created_at"?: string | null,"external_form_id"?: string | null,"external_id"?: string | null,"external_page_id"?: string | null,"first_response_at"?: string | null,"form_answers"?: NonNullable<Json>,"form_name"?: string | null,"full_name"?: string | null,"id"?: string,"is_duplicate"?: boolean,"is_organic"?: boolean | null,"last_status_change_at"?: string,"municipality"?: string | null,"phone_e164"?: string | null,"phone_raw"?: string | null,"platform"?: string | null,"postal_code"?: string | null,"provider"?: Database["public"]['Enums']["lead_provider"] | null,"raw_payload"?: Json | null,"received_at"?: string,"rejection_reason"?: Database["public"]['Enums']["rejection_reason"] | null,"reminder_sent_at"?: string | null,"source"?: Database["public"]['Enums']["lead_source"],"status"?: Database["public"]['Enums']["lead_status"],"status_note"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_connection_id_fkey"
      columns: ["connection_id"]
isOneToOne: false
      referencedRelation: "lead_connections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_duplicate_of_lead_id_fkey"
      columns: ["duplicate_of_lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "channel": string,"company_id": string | null,"created_at": string,"error": string | null,"id": number,"lead_id": string | null,"provider_message_id": string | null,"recipient": string,"sent_at": string | null,"settlement_id": string | null,"status": string,"template": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel": string,"company_id"?: string | null,"created_at"?: string,"error"?: string | null,"id"?: never,"lead_id"?: string | null,"provider_message_id"?: string | null,"recipient": string,"sent_at"?: string | null,"settlement_id"?: string | null,"status"?: string,"template": string
                  }
                  Update: {
                    "channel"?: string,"company_id"?: string | null,"created_at"?: string,"error"?: string | null,"id"?: never,"lead_id"?: string | null,"provider_message_id"?: string | null,"recipient"?: string,"sent_at"?: string | null,"settlement_id"?: string | null,"status"?: string,"template"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_settlement_id_fkey"
      columns: ["settlement_id"]
isOneToOne: false
      referencedRelation: "settlements"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string,"id": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"quotes": {
                  Row: {
                    "accepted_on": string | null,"amount_net": number,"company_id": string,"created_at": string,"created_by": string | null,"file_mime": string | null,"file_name": string | null,"file_path": string | null,"file_purged_at": string | null,"file_size": number | null,"id": string,"label": string,"lead_id": string,"notes": string | null,"rejected_on": string | null,"sent_on": string,"status": Database["public"]['Enums']["quote_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_on"?: string | null,"amount_net": number,"company_id": string,"created_at"?: string,"created_by"?: string | null,"file_mime"?: string | null,"file_name"?: string | null,"file_path"?: string | null,"file_purged_at"?: string | null,"file_size"?: number | null,"id"?: string,"label"?: string,"lead_id": string,"notes"?: string | null,"rejected_on"?: string | null,"sent_on": string,"status"?: Database["public"]['Enums']["quote_status"],"updated_at"?: string
                  }
                  Update: {
                    "accepted_on"?: string | null,"amount_net"?: number,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"file_mime"?: string | null,"file_name"?: string | null,"file_path"?: string | null,"file_purged_at"?: string | null,"file_size"?: number | null,"id"?: string,"label"?: string,"lead_id"?: string,"notes"?: string | null,"rejected_on"?: string | null,"sent_on"?: string,"status"?: Database["public"]['Enums']["quote_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotes_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"settlements": {
                  Row: {
                    "company_id": string,"confirmed_at": string | null,"confirmed_by": string | null,"created_at": string,"created_by": string | null,"dispute_comment": string | null,"disputed_at": string | null,"generated_at": string,"id": string,"internal_notes": string | null,"invoice_number": string | null,"invoiced_at": string | null,"line_count": number,"paid_at": string | null,"pdf_path": string | null,"period_end": string,"period_start": string,"sent_at": string | null,"status": Database["public"]['Enums']["settlement_status"],"total_base": number,"total_commission": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"dispute_comment"?: string | null,"disputed_at"?: string | null,"generated_at"?: string,"id"?: string,"internal_notes"?: string | null,"invoice_number"?: string | null,"invoiced_at"?: string | null,"line_count"?: number,"paid_at"?: string | null,"pdf_path"?: string | null,"period_end": string,"period_start": string,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["settlement_status"],"total_base"?: number,"total_commission"?: number,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"dispute_comment"?: string | null,"disputed_at"?: string | null,"generated_at"?: string,"id"?: string,"internal_notes"?: string | null,"invoice_number"?: string | null,"invoiced_at"?: string | null,"line_count"?: number,"paid_at"?: string | null,"pdf_path"?: string | null,"period_end"?: string,"period_start"?: string,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["settlement_status"],"total_base"?: number,"total_commission"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlements_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"verification_checks": {
                  Row: {
                    "called_at": string | null,"called_by": string | null,"company_id": string,"created_at": string,"discrepancy": boolean,"id": string,"lead_id": string,"note": string | null,"result": Database["public"]['Enums']["verification_result"] | null,"sample_id": string | null,"status_at_sampling": Database["public"]['Enums']["lead_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "called_at"?: string | null,"called_by"?: string | null,"company_id": string,"created_at"?: string,"discrepancy"?: boolean,"id"?: string,"lead_id": string,"note"?: string | null,"result"?: Database["public"]['Enums']["verification_result"] | null,"sample_id"?: string | null,"status_at_sampling": Database["public"]['Enums']["lead_status"],"updated_at"?: string
                  }
                  Update: {
                    "called_at"?: string | null,"called_by"?: string | null,"company_id"?: string,"created_at"?: string,"discrepancy"?: boolean,"id"?: string,"lead_id"?: string,"note"?: string | null,"result"?: Database["public"]['Enums']["verification_result"] | null,"sample_id"?: string | null,"status_at_sampling"?: Database["public"]['Enums']["lead_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "verification_checks_called_by_fkey"
      columns: ["called_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "verification_checks_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "verification_checks_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "verification_checks_sample_id_fkey"
      columns: ["sample_id"]
isOneToOne: false
      referencedRelation: "verification_samples"
      referencedColumns: ["id"]
    }
                  ]
                },"verification_samples": {
                  Row: {
                    "company_id": string | null,"created_at": string,"created_by": string | null,"id": string,"params": NonNullable<Json>,"period_from": string,"period_to": string,"sample_pct": number
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"params"?: NonNullable<Json>,"period_from": string,"period_to": string,"sample_pct": number
                  }
                  Update: {
                    "company_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"params"?: NonNullable<Json>,"period_from"?: string,"period_to"?: string,"sample_pct"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "verification_samples_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "verification_samples_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "agency_delete_company":
{ Args: { "p_company_id": string,"p_confirm_name": string }; Returns: (string)[]
                           },
"audit_access":
{ Args: { "p_action": string,"p_company_id": string,"p_entity_id": string,"p_entity_type": string }; Returns: undefined
                           },
"campaign_summary":
{ Args: { "p_company_id"?: string,"p_since"?: string }; Returns: {
              "abiertos": number,"aceptados": number,"campaign": string,"company_id": string,"total": number,"ultimo": string
            }[]
                           },
"commission_void":
{ Args: { "p_commission_id": string,"p_reason": string }; Returns: {
              "accepted_on": string,
"base_amount": number,
"commission_amount": number,
"company_id": string,
"created_at": string,
"id": string,
"lead_id": string,
"quote_id": string,
"rate": number,
"settlement_id": string | null,
"updated_at": string,
"void_reason": string | null,
"voided_at": string | null,
"voided_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "commissions"
        isOneToOne: true
        isSetofReturn: false
      } },
"ingest_lead":
{ Args: { "p_lead": Json }; Returns: {
              "duplicate_of": string,"is_duplicate": boolean,"lead_id": string,"was_created": boolean
            }[]
                           },
"jobs_claim":
{ Args: { "p_kinds"?: (string)[],"p_limit"?: number }; Returns: {
              "attempts": number,
"created_at": string,
"dedupe_key": string | null,
"finished_at": string | null,
"id": number,
"kind": string,
"last_error": string | null,
"locked_at": string | null,
"max_attempts": number,
"payload": NonNullable<Json>,
"run_after": string,
"status": Database["public"]['Enums']["job_status"]
            }[]
                          SetofOptions: {
        from: "*"
        to: "jobs"
        isOneToOne: false
        isSetofReturn: true
      } },
"jobs_finish":
{ Args: { "p_error"?: string,"p_job_id": number }; Returns: undefined
                           },
"jobs_health":
{ Args: Record<PropertyKey, never>; Returns: {
              "failed": number,"kind": string,"oldest_pending": string,"pending": number
            }[]
                           },
"lead_add_note":
{ Args: { "p_lead_id": string,"p_note": string }; Returns: undefined
                           },
"lead_anonymize":
{ Args: { "p_lead_id": string,"p_reason": string }; Returns: undefined
                           },
"lead_change_status":
{ Args: { "p_discard_reason"?: Database["public"]['Enums']["discard_reason"],"p_lead_id": string,"p_note"?: string,"p_rejection_reason"?: Database["public"]['Enums']["rejection_reason"],"p_to": Database["public"]['Enums']["lead_status"] }; Returns: {
              "ad_id": string | null,
"ad_name": string | null,
"adset_id": string | null,
"adset_name": string | null,
"anonymized_at": string | null,
"attribution_ends_at": string,
"attribution_starts_at": string,
"attribution_window_months": number,
"campaign": string | null,
"campaign_id": string | null,
"campaign_manual": boolean,
"campaign_name": string | null,
"company_id": string,
"connection_id": string | null,
"created_at": string,
"created_by": string | null,
"discard_reason": Database["public"]['Enums']["discard_reason"] | null,
"duplicate_of_lead_id": string | null,
"email": string | null,
"escalated_at": string | null,
"external_created_at": string | null,
"external_form_id": string | null,
"external_id": string | null,
"external_page_id": string | null,
"first_response_at": string | null,
"form_answers": NonNullable<Json>,
"form_name": string | null,
"full_name": string | null,
"id": string,
"is_duplicate": boolean,
"is_organic": boolean | null,
"last_status_change_at": string,
"municipality": string | null,
"phone_e164": string | null,
"phone_raw": string | null,
"platform": string | null,
"postal_code": string | null,
"provider": Database["public"]['Enums']["lead_provider"] | null,
"raw_payload": Json | null,
"received_at": string,
"rejection_reason": Database["public"]['Enums']["rejection_reason"] | null,
"reminder_sent_at": string | null,
"source": Database["public"]['Enums']["lead_source"],
"status": Database["public"]['Enums']["lead_status"],
"status_note": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "leads"
        isOneToOne: true
        isSetofReturn: false
      } },
"lead_external_note":
{ Args: { "p_external_id": string,"p_metadata"?: Json,"p_note": string,"p_provider": string }; Returns: string
                           },
"lead_set_campaign":
{ Args: { "p_campaign": string,"p_lead_id": string }; Returns: string
                           },
"quote_accept":
{ Args: { "p_accepted_on": string,"p_amount_net"?: number,"p_file_mime"?: string,"p_file_name"?: string,"p_file_path"?: string,"p_file_size"?: number,"p_quote_id": string }; Returns: {
              "accepted_on": string | null,
"amount_net": number,
"company_id": string,
"created_at": string,
"created_by": string | null,
"file_mime": string | null,
"file_name": string | null,
"file_path": string | null,
"file_purged_at": string | null,
"file_size": number | null,
"id": string,
"label": string,
"lead_id": string,
"notes": string | null,
"rejected_on": string | null,
"sent_on": string,
"status": Database["public"]['Enums']["quote_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "quotes"
        isOneToOne: true
        isSetofReturn: false
      } },
"quote_attach_file":
{ Args: { "p_file_mime": string,"p_file_name": string,"p_file_path": string,"p_file_size": number,"p_quote_id": string }; Returns: {
              "accepted_on": string | null,
"amount_net": number,
"company_id": string,
"created_at": string,
"created_by": string | null,
"file_mime": string | null,
"file_name": string | null,
"file_path": string | null,
"file_purged_at": string | null,
"file_size": number | null,
"id": string,
"label": string,
"lead_id": string,
"notes": string | null,
"rejected_on": string | null,
"sent_on": string,
"status": Database["public"]['Enums']["quote_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "quotes"
        isOneToOne: true
        isSetofReturn: false
      } },
"quote_create":
{ Args: { "p_amount_net": number,"p_label"?: string,"p_lead_id": string,"p_notes"?: string,"p_sent_on": string }; Returns: {
              "accepted_on": string | null,
"amount_net": number,
"company_id": string,
"created_at": string,
"created_by": string | null,
"file_mime": string | null,
"file_name": string | null,
"file_path": string | null,
"file_purged_at": string | null,
"file_size": number | null,
"id": string,
"label": string,
"lead_id": string,
"notes": string | null,
"rejected_on": string | null,
"sent_on": string,
"status": Database["public"]['Enums']["quote_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "quotes"
        isOneToOne: true
        isSetofReturn: false
      } },
"quote_reject":
{ Args: { "p_note"?: string,"p_quote_id": string }; Returns: {
              "accepted_on": string | null,
"amount_net": number,
"company_id": string,
"created_at": string,
"created_by": string | null,
"file_mime": string | null,
"file_name": string | null,
"file_path": string | null,
"file_purged_at": string | null,
"file_size": number | null,
"id": string,
"label": string,
"lead_id": string,
"notes": string | null,
"rejected_on": string | null,
"sent_on": string,
"status": Database["public"]['Enums']["quote_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "quotes"
        isOneToOne: true
        isSetofReturn: false
      } },
"quote_update_amount":
{ Args: { "p_amount_net": number,"p_quote_id": string,"p_reason": string }; Returns: {
              "accepted_on": string | null,
"amount_net": number,
"company_id": string,
"created_at": string,
"created_by": string | null,
"file_mime": string | null,
"file_name": string | null,
"file_path": string | null,
"file_purged_at": string | null,
"file_size": number | null,
"id": string,
"label": string,
"lead_id": string,
"notes": string | null,
"rejected_on": string | null,
"sent_on": string,
"status": Database["public"]['Enums']["quote_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "quotes"
        isOneToOne: true
        isSetofReturn: false
      } },
"retention_candidates":
{ Args: { "p_limit"?: number }; Returns: string[]
                           },
"settlement_generate":
{ Args: { "p_company_id": string,"p_period": string }; Returns: {
              "company_id": string,
"confirmed_at": string | null,
"confirmed_by": string | null,
"created_at": string,
"created_by": string | null,
"dispute_comment": string | null,
"disputed_at": string | null,
"generated_at": string,
"id": string,
"internal_notes": string | null,
"invoice_number": string | null,
"invoiced_at": string | null,
"line_count": number,
"paid_at": string | null,
"pdf_path": string | null,
"period_end": string,
"period_start": string,
"sent_at": string | null,
"status": Database["public"]['Enums']["settlement_status"],
"total_base": number,
"total_commission": number,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "settlements"
        isOneToOne: true
        isSetofReturn: false
      } },
"settlement_generate_all":
{ Args: { "p_period": string }; Returns: number
                           },
"settlement_respond":
{ Args: { "p_agree": boolean,"p_comment"?: string,"p_settlement_id": string }; Returns: {
              "company_id": string,
"confirmed_at": string | null,
"confirmed_by": string | null,
"created_at": string,
"created_by": string | null,
"dispute_comment": string | null,
"disputed_at": string | null,
"generated_at": string,
"id": string,
"internal_notes": string | null,
"invoice_number": string | null,
"invoiced_at": string | null,
"line_count": number,
"paid_at": string | null,
"pdf_path": string | null,
"period_end": string,
"period_start": string,
"sent_at": string | null,
"status": Database["public"]['Enums']["settlement_status"],
"total_base": number,
"total_commission": number,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "settlements"
        isOneToOne: true
        isSetofReturn: false
      } },
"settlement_set_status":
{ Args: { "p_invoice_number"?: string,"p_settlement_id": string,"p_to": Database["public"]['Enums']["settlement_status"] }; Returns: {
              "company_id": string,
"confirmed_at": string | null,
"confirmed_by": string | null,
"created_at": string,
"created_by": string | null,
"dispute_comment": string | null,
"disputed_at": string | null,
"generated_at": string,
"id": string,
"internal_notes": string | null,
"invoice_number": string | null,
"invoiced_at": string | null,
"line_count": number,
"paid_at": string | null,
"pdf_path": string | null,
"period_end": string,
"period_start": string,
"sent_at": string | null,
"status": Database["public"]['Enums']["settlement_status"],
"total_base": number,
"total_commission": number,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "settlements"
        isOneToOne: true
        isSetofReturn: false
      } },
"verification_generate_sample":
{ Args: { "p_company_id"?: string,"p_from": string,"p_pct"?: number,"p_to": string }; Returns: string
                           },
"verification_record":
{ Args: { "p_check_id": string,"p_discrepancy"?: boolean,"p_note"?: string,"p_result": Database["public"]['Enums']["verification_result"] }; Returns: {
              "called_at": string | null,
"called_by": string | null,
"company_id": string,
"created_at": string,
"discrepancy": boolean,
"id": string,
"lead_id": string,
"note": string | null,
"result": Database["public"]['Enums']["verification_result"] | null,
"sample_id": string | null,
"status_at_sampling": Database["public"]['Enums']["lead_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "verification_checks"
        isOneToOne: true
        isSetofReturn: false
      } }
          }
          Enums: {
            "actor_kind": "sistema"|"empresa"|"agencia","agency_role": "agency_admin","company_status": "activa"|"pausada"|"baja","connection_status": "pendiente"|"activa"|"error"|"token_caducado"|"desconectada","discard_reason": "ya_era_cliente"|"spam_o_datos_falsos"|"fuera_de_zona"|"no_es_su_servicio"|"otro","job_status": "pendiente"|"procesando"|"hecho"|"fallido","lead_event_type": "creado"|"cambio_estado"|"nota"|"presupuesto_creado"|"presupuesto_aceptado"|"presupuesto_rechazado"|"presupuesto_modificado"|"duplicado_detectado"|"contacto_repetido"|"aviso_enviado"|"recordatorio"|"correccion_admin"|"anonimizado","lead_provider": "meta"|"calcom","lead_source": "meta_webhook"|"meta_sync"|"csv_import"|"manual"|"calendario","lead_status": "nuevo"|"contactado"|"visita_programada"|"presupuesto_enviado"|"aceptado"|"rechazado"|"no_contesta"|"descartado","member_role": "company_owner"|"company_member","quote_status": "enviado"|"aceptado"|"rechazado","rejection_reason": "precio"|"eligio_otra_empresa"|"pospone_o_no_hace_obra"|"plazos"|"otro","settlement_status": "borrador"|"enviada"|"conforme"|"facturada"|"pagada"|"en_disputa","verification_result": "confirma_contrato"|"no_contrato"|"no_contesta"|"otro"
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
  "public": {
          Enums: {
            "actor_kind": ["sistema", "empresa", "agencia"],"agency_role": ["agency_admin"],"company_status": ["activa", "pausada", "baja"],"connection_status": ["pendiente", "activa", "error", "token_caducado", "desconectada"],"discard_reason": ["ya_era_cliente", "spam_o_datos_falsos", "fuera_de_zona", "no_es_su_servicio", "otro"],"job_status": ["pendiente", "procesando", "hecho", "fallido"],"lead_event_type": ["creado", "cambio_estado", "nota", "presupuesto_creado", "presupuesto_aceptado", "presupuesto_rechazado", "presupuesto_modificado", "duplicado_detectado", "contacto_repetido", "aviso_enviado", "recordatorio", "correccion_admin", "anonimizado"],"lead_provider": ["meta", "calcom"],"lead_source": ["meta_webhook", "meta_sync", "csv_import", "manual", "calendario"],"lead_status": ["nuevo", "contactado", "visita_programada", "presupuesto_enviado", "aceptado", "rechazado", "no_contesta", "descartado"],"member_role": ["company_owner", "company_member"],"quote_status": ["enviado", "aceptado", "rechazado"],"rejection_reason": ["precio", "eligio_otra_empresa", "pospone_o_no_hace_obra", "plazos", "otro"],"settlement_status": ["borrador", "enviada", "conforme", "facturada", "pagada", "en_disputa"],"verification_result": ["confirma_contrato", "no_contrato", "no_contesta", "otro"]
          }
        }
} as const
