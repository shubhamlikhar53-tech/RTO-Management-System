import re
from typing import Annotated, Literal
from pydantic import AfterValidator, BaseModel, Field, model_validator

AdminRole = Literal["super_admin", "rto_officer", "inspector", "clerk"]


def _rx(pattern: str, msg: str, lower: bool = False):
    compiled = re.compile(pattern)

    def _check(v: str) -> str:
        val = v.strip().lower() if lower else v.strip()
        if not compiled.match(val):
            raise ValueError(msg)
        return val

    return AfterValidator(_check)


def _min(n: int, msg: str, strip: bool = True):
    def _check(v: str) -> str:
        val = v.strip() if strip else v
        if len(val) < n:
            raise ValueError(msg)
        return val

    return AfterValidator(_check)


UsernameStr = Annotated[str, _rx(r"^[a-z0-9_.-]{3,32}$", "Username must be 3-32 characters (letters, numbers, _, ., -).", lower=True)]
EmailStr = Annotated[str, _rx(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", "Valid email address is required.", lower=True)]
PasswordStr = Annotated[str, _min(8, "Password must be at least 8 characters.", strip=False)]
FullNameStr = Annotated[str, _min(2, "Full name is required (min 2 characters).")]
DobStr = Annotated[str, _rx(r"^\d{4}-\d{2}-\d{2}$", "Valid date of birth (YYYY-MM-DD) is required.")]
PhoneStr = Annotated[str, _rx(r"^[0-9+\-\s]{8,15}$", "Valid phone number (8-15 digits) is required.")]
AddressStr = Annotated[str, _min(5, "Complete residential address is required.")]


class BootstrapRequest(BaseModel):
    username: UsernameStr
    full_name: FullNameStr
    email: EmailStr
    password: PasswordStr


class LoginRequest(BaseModel):
    username: Annotated[str, _min(1, "Username and password are required."), AfterValidator(str.lower)]
    password: Annotated[str, _min(1, "Username and password are required.", strip=False)]


class ChangePasswordRequest(BaseModel):
    currentPassword: str
    newPassword: Annotated[str, _min(8, "Current password and a new password (min 8 chars) are required.", strip=False)]


class AdminUserCreate(BootstrapRequest):
    role: AdminRole = "clerk"


class AdminUserUpdate(BaseModel):
    username: UsernameStr | None = None
    full_name: FullNameStr | None = None
    email: EmailStr | None = None
    role: AdminRole | None = None
    is_active: int | bool | None = None


class ApplicantIn(BaseModel):
    full_name: FullNameStr
    dob: DobStr
    gender: Literal["Male", "Female", "Other"]
    phone: PhoneStr
    email: EmailStr
    address: AddressStr


class LearnerVerifyIn(BaseModel):
    doc_id_proof: bool | int = False
    doc_address_proof: bool | int = False
    doc_age_proof: bool | int = False
    doc_medical_cert: bool | int = False
    verification_status: Literal["Pending", "Verified", "Discrepancy"] = "Verified"
    remarks: str | None = None


class LearnerLicenceIn(LearnerVerifyIn):
    applicant_id: int
    vehicle_class: str = Field(min_length=1)
    blood_group: str = Field(min_length=1)


class DecisionIn(BaseModel):
    decision: Literal["Approved", "Rejected"]
    remarks: str | None = None


class DrivingLicenceIn(BaseModel):
    learner_licence_id: int
    vehicle_class: str = ""
    remarks: str | None = None


class ExamCreateIn(BaseModel):
    licence_type: Literal["Learner", "Permanent"]
    target_id: int
    scheduled_date: str = Field(min_length=1)
    scheduled_slot: str = Field(min_length=1)
    test_center: str = Field(min_length=1)
    examiner_name: str = Field(min_length=1)


class ExamResultIn(BaseModel):
    score: int | float | str | None = None
    result: Literal["Passed", "Failed", "Absent"]
    notes: str | None = None

    @model_validator(mode="after")
    def validate_score(self):
        if self.score in (None, ""):
            self.score = None
        else:
            num = int(float(self.score))
            if not 0 <= num <= 100:
                raise ValueError("Score must be between 0 and 100.")
            self.score = num
        return self


class VehicleIn(BaseModel):
    registration_number: str = Field(min_length=1)
    applicant_id: int | str | None = None
    vehicle_type: str = Field(min_length=1)
    make_model: str = Field(min_length=1)
    manufacture_year: int = Field(ge=1950, le=2030)
    color: str = Field(min_length=1)
    fuel_type: Literal["Petrol", "Diesel", "Electric", "CNG", "Hybrid"]
    chassis_number: str = Field(min_length=1)
    engine_number: str = Field(min_length=1)
    registration_date: str | None = None
    registration_validity: str | None = None
    status: Literal["Active", "Suspended", "Transferred", "Scrapped"] = "Active"


class TransferOwnerIn(BaseModel):
    new_owner_id: int
    transfer_reason: str = ""


class InsuranceIn(BaseModel):
    vehicle_id: int | None = None
    provider_name: str = Field(min_length=1)
    policy_number: str = Field(min_length=1)
    coverage_type: str = "Comprehensive"
    premium_amount: float = Field(gt=0)
    start_date: str = Field(min_length=1)
    expiry_date: str = Field(min_length=1)

    @model_validator(mode="after")
    def check_dates(self):
        if self.expiry_date.strip() <= self.start_date.strip():
            raise ValueError("Expiry date must be later than start date.")
        return self


class PucIn(BaseModel):
    vehicle_id: int | None = None
    certificate_number: str = Field(min_length=1)
    testing_center: str = Field(min_length=1)
    co_level: float = 0.0
    hc_level: float = 0.0
    issue_date: str = Field(min_length=1)
    expiry_date: str = Field(min_length=1)
    emission_status: str = "Valid"

    @model_validator(mode="after")
    def check_dates(self):
        if self.expiry_date.strip() <= self.issue_date.strip():
            raise ValueError("Expiry date must be after issue date.")
        return self


class FineUpdateIn(BaseModel):
    violation_type: str = Field(min_length=1)
    violation_description: str = Field(min_length=1)
    location: str = Field(min_length=1)
    fine_amount: float = Field(gt=0)
    due_date: str | None = None


class FineCreateIn(FineUpdateIn):
    vehicle_id: int
    issue_date: str | None = None


class PaymentIn(BaseModel):
    fine_id: int
    payment_method: str = Field(min_length=1)


class QrStatusIn(BaseModel):
    is_active: bool | int | None = None
