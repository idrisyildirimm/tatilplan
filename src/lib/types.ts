import type { Currency } from "./money";
export type ID = string;
export interface Profile { id: ID; full_name: string; avatar_url: string | null; phone: string | null; birth_date: string | null; locale: "tr" | "en"; default_currency: Currency; preferences: string; emergency_name: string | null; emergency_phone: string | null; notify_email: boolean; notify_push: boolean; notify_whatsapp: boolean; is_platform_admin: boolean; is_suspended: boolean; created_at: string }
export interface Group { id: ID; name: string; description: string; cover_url: string | null; plan_id: string; created_by: ID | null; created_at: string }
export interface Member { group_id: ID; user_id: ID; role: "admin" | "member"; joined_at: string; profiles: Pick<Profile, "id" | "full_name" | "avatar_url" | "phone" | "preferences" | "emergency_name" | "emergency_phone"> | null }
export interface Invite { id: ID; group_id: ID; code: string; expires_at: string; max_uses: number | null; uses: number; revoked: boolean }
export interface Party { id: ID; group_id: ID; name: string; kind: "couple" | "family" }
export interface Traveler { id: ID; group_id: ID; user_id: ID | null; name: string; kind: "adult" | "child"; party_id: ID | null }
export interface Message { id: ID; group_id: ID; user_id: ID; body: string; created_at: string }
export interface Announcement { id: ID; group_id: ID; trip_id: ID | null; title: string; body: string; pinned: boolean; created_by: ID | null; created_at: string }
export interface Availability { group_id: ID; user_id: ID; day: string; status: "yes" | "maybe" | "no" }
export interface Trip { id: ID; group_id: ID; name: string; description: string; cover_url: string | null; cover_credit: string | null; start_date: string; end_date: string; timezone: string; budget: number; currency: Currency; status: "planning" | "confirmed" | "cancelled"; emergency_info: string; created_by: ID | null; created_at: string }
export interface Destination { id: ID; trip_id: ID; country_code: string | null; country: string; city: string; lat: number | null; lng: number | null; arrive_on: string | null; leave_on: string | null; status: "chosen" | "candidate"; est_cost: number | null; pros: string; cons: string; position: number; created_by: ID | null }
export interface Hotel { id: ID; trip_id: ID; name: string; address: string; phone: string | null; lat: number | null; lng: number | null; check_in: string | null; check_out: string | null; room_type: string; total_price: number; deposit: number; currency: Currency; booking_url: string | null; reservation_no: string | null; cancellation_policy: string; cancel_until: string | null; image_urls: string[]; notes: string; status: "option" | "booked" | "rejected"; created_by: ID | null }
export interface Room { id: ID; trip_id: ID; hotel_id: ID; name: string; room_type: string; capacity: number }
export interface RoomGuest { room_id: ID; trip_id: ID; traveler_id: ID }
export type TransportKind = "flight" | "bus" | "train" | "ferry" | "car" | "rental" | "taxi" | "transfer";
export interface Transport { id: ID; trip_id: ID; kind: TransportKind; company: string; ref_no: string | null; reservation_no: string | null; from_place: string; to_place: string; from_lat: number | null; from_lng: number | null; to_lat: number | null; to_lng: number | null; depart_at: string | null; arrive_at: string | null; price: number; currency: Currency; baggage: string; booking_url: string | null; notes: string; status: "planned" | "booked" | "cancelled"; created_by: ID | null }
export interface Passenger { transport_id: ID; trip_id: ID; traveler_id: ID; seat: string | null; ticket_no: string | null }
export interface Place { id: ID; trip_id: ID; source: "manual" | "osm" | "google"; source_id: string | null; source_url: string | null; name: string; category: string; address: string; lat: number | null; lng: number | null; opening_hours: string | null; price_range: string | null; rating: number | null; rating_count: number | null; website: string | null; booking_url: string | null; phone: string | null; photo_url: string | null; photo_credit: string | null; notes: string; visited: boolean; created_by: ID | null }
export interface Favorite { place_id: ID; trip_id: ID; user_id: ID }
export interface Activity { id: ID; trip_id: ID; day: string; start_time: string | null; end_time: string | null; title: string; category: string; place_id: ID | null; place_name: string; address: string; lat: number | null; lng: number | null; cost: number; cost_is_estimate: boolean; currency: Currency; reservation: string; reservation_url: string | null; travel_minutes: number | null; notes: string; position: number; source: string; created_by: ID | null }
export interface ActivityParticipant { activity_id: ID; trip_id: ID; traveler_id: ID }
export interface ActivityNote { activity_id: ID; trip_id: ID; user_id: ID; body: string }
export interface TripBudget { trip_id: ID; category: string; amount: number }
export interface Payment { id: ID; trip_id: ID; title: string; payee: string; kind: "full" | "deposit" | "installment" | "balance"; category: string; amount: number; currency: Currency; due_on: string | null; responsible_id: ID | null; hotel_id: ID | null; transport_id: ID | null; note: string; created_by: ID | null }
export interface Expense { id: ID; trip_id: ID; payment_id: ID | null; title: string; payee: string; category: string; amount: number; currency: Currency; rate: number; amount_base: number; spent_on: string; paid_by: ID | null; is_personal: boolean; split_mode: "equal" | "party" | "custom"; note: string; created_by: ID | null; created_at: string }
export interface ExpenseShare { expense_id: ID; trip_id: ID; traveler_id: ID; amount_base: number }
export interface Settlement { id: ID; trip_id: ID; from_traveler: ID; to_traveler: ID; amount: number; paid_on: string; status: "pending" | "confirmed" | "rejected"; note: string; created_by: ID | null; created_at: string }
export type PollKind = "destination" | "hotel" | "date" | "budget" | "restaurant" | "activity" | "custom";
export interface PollOption { id: ID; poll_id: ID; label: string; detail: string; ref_id: ID | null; position: number; vote_count: number }
export interface PollVote { poll_id: ID; option_id: ID; user_id: ID }
export interface Poll { id: ID; group_id: ID; trip_id: ID | null; kind: PollKind; question: string; anonymous: boolean; multiple: boolean; closes_at: string | null; closed: boolean; voter_count: number; created_by: ID | null; created_at: string; poll_options: PollOption[]; poll_votes: PollVote[] }
export type TaskKind = "ticket" | "hotel" | "payment" | "passport" | "packing" | "car" | "transfer" | "restaurant" | "insurance" | "other";
export interface Task { id: ID; trip_id: ID; title: string; kind: TaskKind; scope: "shared" | "personal"; assignee: ID | null; due_on: string | null; done: boolean; done_at: string | null; done_by: ID | null; created_by: ID }
export type DocKind = "ticket" | "hotel" | "invoice" | "receipt" | "visa" | "passport" | "insurance" | "other";
export interface Doc { id: ID; group_id: ID; trip_id: ID | null; owner_id: ID; title: string; kind: DocKind; path: string; mime: string; size: number; visibility: "private" | "selected" | "group"; allow_offline: boolean; expires_on: string | null; hotel_id: ID | null; transport_id: ID | null; expense_id: ID | null; settlement_id: ID | null; created_at: string; document_shares?: { user_id: ID }[] }
export interface Memory { id: ID; trip_id: ID; user_id: ID; path: string; kind: "image" | "video"; caption: string; taken_on: string | null; created_at: string }
export interface Review { trip_id: ID; user_id: ID; rating: number; body: string; created_at: string }
export interface AiItem { type: "activity" | "place" | "task" | "destination" | "budget"; title: string; detail: string; day: string | null; start_time: string | null; end_time: string | null; place: string | null; category: string; cost: number | null; city: string | null; country: string | null }
export interface AiSuggestion { id: ID; trip_id: ID; user_id: ID; prompt: string; reply: string; items: AiItem[]; accepted: number[]; created_at: string }
export interface Notification { id: ID; user_id: ID; group_id: ID | null; trip_id: ID | null; type: string; data: Record<string, string | number>; link: string | null; read_at: string | null; created_at: string }
