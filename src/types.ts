export type AdminRole = 'super_admin' | 'rto_officer' | 'inspector' | 'clerk';

export type NavSection =
  | 'dashboard'
  | 'applicants'
  | 'learner-licence'
  | 'driving-licence'
  | 'vehicles'
  | 'insurance'
  | 'puc'
  | 'fines'
  | 'payments'
  | 'qr-system'
  | 'reports'
  | 'administration'
  | 'settings';

export interface AdminUser {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: AdminRole;
  is_active?: number;
  last_login_at?: string | null;
  created_at?: string;
}

export interface Applicant {
  id: number;
  applicant_code: string;
  full_name: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Other';
  phone: string;
  email: string;
  address: string;
  registration_date: string;
  vehicle_count?: number;
  ll_count?: number;
  dl_count?: number;
}

export interface LearnerLicence {
  id: number;
  application_no: string;
  learner_number: string | null;
  applicant_id: number;
  full_name?: string;
  applicant_code?: string;
  dob?: string;
  phone?: string;
  address?: string;
  vehicle_class: string;
  blood_group: string;
  doc_id_proof: number;
  doc_address_proof: number;
  doc_age_proof: number;
  doc_medical_cert: number;
  verification_status: 'Pending' | 'Verified' | 'Discrepancy';
  status: 'Pending' | 'Scheduled' | 'Approved' | 'Rejected';
  applied_date: string;
  issue_date: string | null;
  expiry_date: string | null;
  remarks: string | null;
}

export interface DrivingLicence {
  id: number;
  application_no: string;
  licence_number: string | null;
  applicant_id: number;
  learner_licence_id: number;
  learner_number?: string;
  full_name?: string;
  applicant_code?: string;
  dob?: string;
  phone?: string;
  address?: string;
  vehicle_class: string;
  status: 'Pending' | 'Scheduled' | 'Approved' | 'Rejected' | 'Expired' | 'Renewed';
  applied_date: string;
  issue_date: string | null;
  validity_date: string | null;
  renewal_count: number;
  last_renewed_date: string | null;
  remarks: string | null;
}

export interface LicenceExamination {
  id: number;
  exam_code: string;
  licence_type: 'Learner' | 'Permanent';
  learner_licence_id: number | null;
  driving_licence_id: number | null;
  applicant_id: number;
  full_name?: string;
  applicant_code?: string;
  ll_app_no?: string | null;
  dl_app_no?: string | null;
  scheduled_date: string;
  scheduled_slot: string;
  test_center: string;
  examiner_name: string;
  score: number | null;
  max_score: number;
  result: 'Scheduled' | 'Passed' | 'Failed' | 'Absent';
  notes: string | null;
}

export interface Vehicle {
  id: number;
  registration_number: string;
  applicant_id: number;
  owner_name?: string;
  owner_code?: string;
  owner_phone?: string;
  owner_email?: string;
  qr_token?: string;
  insurance_status?: string | null;
  puc_status?: string | null;
  vehicle_type: string;
  make_model: string;
  manufacture_year: number;
  color: string;
  fuel_type: 'Petrol' | 'Diesel' | 'Electric' | 'CNG' | 'Hybrid';
  chassis_number: string;
  engine_number: string;
  registration_date: string;
  registration_validity: string;
  status: 'Active' | 'Suspended' | 'Transferred' | 'Scrapped';
}

export interface InsuranceRecord {
  id: number;
  vehicle_id: number;
  registration_number?: string;
  make_model?: string;
  owner_name?: string;
  provider_name: string;
  policy_number: string;
  coverage_type: string;
  premium_amount: number;
  start_date: string;
  expiry_date: string;
  status: 'Active' | 'Expiring Soon' | 'Expired';
}

export interface PucRecord {
  id: number;
  vehicle_id: number;
  registration_number?: string;
  make_model?: string;
  fuel_type?: string;
  owner_name?: string;
  certificate_number: string;
  testing_center: string;
  co_level: number;
  hc_level: number;
  issue_date: string;
  expiry_date: string;
  emission_status: 'Valid' | 'Expiring Soon' | 'Expired' | 'Failed';
}

export interface TrafficFine {
  id: number;
  fine_code: string;
  vehicle_id: number;
  registration_number?: string;
  make_model?: string;
  owner_name?: string;
  violation_type: string;
  violation_description: string;
  location: string;
  fine_amount: number;
  issue_date: string;
  due_date: string;
  payment_status: 'Unpaid' | 'Paid' | 'Waived';
}

export interface PaymentRecord {
  id: number;
  payment_code: string;
  fine_id: number;
  fine_code?: string;
  violation_type?: string;
  location?: string;
  registration_number?: string;
  make_model?: string;
  owner_name?: string;
  amount: number;
  payment_date: string;
  payment_method: 'UPI Simulation' | 'Card Simulation' | 'NetBanking Simulation' | 'Cash Counter';
  transaction_ref: string;
  payment_status: 'Completed' | 'Pending' | 'Failed' | 'Refunded';
}

export interface QrRecord {
  id: number;
  vehicle_id: number;
  qr_token: string;
  qr_payload: string;
  qr_data_url: string;
  issued_at: string;
  last_scanned_at: string | null;
  scan_count: number;
  is_active: number;
  registration_number: string;
  make_model: string;
  vehicle_type: string;
  fuel_type: string;
  vehicle_status: string;
}

export interface NotificationItem {
  id: number;
  category: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  is_read: number;
  created_at: string;
}

export interface ActivityLog {
  id: number;
  admin_username: string;
  action: string;
  module: string;
  entity_ref: string | null;
  details: string | null;
  created_at: string;
}
