import base64
from datetime import datetime, timezone
from io import BytesIO
from typing import Any
from fastapi import HTTPException
import qrcode
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import func, inspect, or_, select
from sqlalchemy.orm import Session
from backend.models import ActivityLog


def to_dict(obj: Any) -> dict[str, Any]:
    if obj is None:
        return {}
    if isinstance(obj, dict):
        return obj
    return {attr.key: getattr(obj, attr.key) for attr in inspect(obj).mapper.column_attrs}


def flatten_rows(rows: Any) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    for row in rows:
        merged: dict[str, Any] = {}
        for key, val in row._mapping.items():
            if hasattr(val, "__table__"):
                merged.update(to_dict(val))
            else:
                merged[key] = val
        result.append(merged)
    return result


def get_or_404(db: Session, model: Any, record_id: int, message: str) -> Any:
    obj = db.get(model, record_id)
    if not obj:
        raise HTTPException(status_code=404, detail=message)
    return obj


def ensure_unique(db: Session, model: Any, condition: Any, message: str) -> None:
    if db.scalar(select(model.id).where(condition).limit(1)):
        raise HTTPException(status_code=409, detail=message)


def delete_with_audit(db: Session, admin: Any, model: Any, record_id: int, not_found: str, action: str, module: str, ref_attr: str) -> dict[str, bool]:
    obj = get_or_404(db, model, record_id, not_found)
    ref = getattr(obj, ref_attr)
    db.delete(obj)
    log_activity(db, admin.id, admin.username, action, module, ref, "Record removed")
    db.commit()
    return {"ok": True}


def log_activity(db: Session, admin_id: int | None, admin_username: str, action: str, module: str, entity_ref: str | None = None, details: str | None = None) -> None:
    db.add(ActivityLog(admin_id=admin_id, admin_username=admin_username, action=action, module=module, entity_ref=entity_ref, details=details))


def next_sequence_code(db: Session, model: Any, column_attr: Any, prefix: str) -> str:
    next_num = int(db.scalar(select(func.max(model.id))) or 0) + 1
    while db.scalar(select(model.id).where(column_attr == f"{prefix}-{next_num:04d}").limit(1)):
        next_num += 1
    return f"{prefix}-{next_num:04d}"


def apply_search(stmt: Any, columns: list[Any], q: str) -> Any:
    term = q.strip()
    return stmt.where(or_(*(col.like(f"%{term}%") for col in columns))) if term else stmt


def generate_qr_data_url(qr_token: str) -> tuple[str, str]:
    payload = f"RTO-MS:{qr_token}"
    qr = qrcode.QRCode(version=1, box_size=8, border=1)
    qr.add_data(payload)
    qr.make(fit=True)
    buf = BytesIO()
    qr.make_image(fill_color="black", back_color="white").save(buf, format="PNG")
    return payload, f"data:image/png;base64,{base64.b64encode(buf.getvalue()).decode('ascii')}"


def build_report_pdf(title: str, rows: list[dict[str, Any]]) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=24, rightMargin=24, topMargin=28, bottomMargin=28)
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(f"RTO Management System — {title}", styles["Heading2"]),
        Paragraph(f"Generated on {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}", styles["Normal"]),
        Spacer(1, 12),
    ]
    if not rows:
        elements.append(Paragraph("No records match the selected filters.", styles["Normal"]))
    else:
        cols = list(rows[0].keys())
        data = [[c.replace("_", " ").upper() for c in cols]] + [[str(r.get(c) if r.get(c) is not None else "—") for c in cols] for r in rows]
        table = Table(data, repeatRows=1)
        table.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0B192C")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ])
        )
        elements.append(table)
    doc.build(elements)
    return buf.getvalue()
