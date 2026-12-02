"""PDF (ReportLab) and Excel (OpenPyXL) report generators for CampusTrack."""

from io import BytesIO
from django.utils import timezone

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def generate_pdf_report(
    title: str,
    subtitle: str,
    headers: list[str],
    rows: list[list],
    summary_items: list[tuple[str, str]] | None = None,
) -> bytes:
    """Render a branded CampusTrack tabular report as PDF bytes."""
    buffer = BytesIO()
    page_size = landscape(A4) if len(headers) >= 7 else A4
    doc = SimpleDocTemplate(
        buffer,
        pagesize=page_size,
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "CampusTrackTitle",
        parent=styles["Heading1"],
        fontSize=16,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=3,
    )
    sub_style = ParagraphStyle(
        "CampusTrackSub",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#475569"),
        spaceAfter=10,
    )
    cell_style = ParagraphStyle(
        "CampusTrackCell",
        parent=styles["Normal"],
        fontSize=8,
        leading=10,
        textColor=colors.HexColor("#0F172A"),
    )
    header_cell_style = ParagraphStyle(
        "CampusTrackHeaderCell",
        parent=styles["Normal"],
        fontSize=8,
        leading=10,
        textColor=colors.white,
        fontName="Helvetica-Bold",
    )

    elements = [
        Paragraph(f"CampusTrack — {title}", title_style),
        Paragraph(
            f"{subtitle} &nbsp;|&nbsp; Generated: {timezone.localtime().strftime('%Y-%m-%d %H:%M')}",
            sub_style,
        ),
    ]

    if summary_items:
        summary_data = [[f"{k}: {v}" for k, v in summary_items]]
        summary_table = Table(summary_data, hAlign="LEFT")
        summary_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#EEF2FF")),
                    ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#312E81")),
                    ("FONTNAME", (0, 0), (-1, -1), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        elements.extend([summary_table, Spacer(1, 10)])

    table_data = [[Paragraph(str(h), header_cell_style) for h in headers]]
    if rows:
        for row in rows:
            table_data.append([Paragraph(str(cell), cell_style) for cell in row])
    else:
        empty_row = ["No records available for the selected filters."] + [""] * (len(headers) - 1)
        table_data.append([Paragraph(c, cell_style) for c in empty_row])

    avail_width = page_size[0] - (28 * mm)
    col_width = avail_width / max(1, len(headers))
    table = Table(table_data, colWidths=[col_width] * len(headers), repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#4F46E5")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(table)
    doc.build(elements)
    return buffer.getvalue()


def generate_excel_report(
    title: str,
    sheet_name: str,
    headers: list[str],
    rows: list[list],
    summary_items: list[tuple[str, str]] | None = None,
) -> bytes:
    """Render a styled CampusTrack tabular report as XLSX bytes."""
    wb = Workbook()
    ws = wb.active
    ws.title = sheet_name[:31]

    # Title Banner
    ws.append([f"CampusTrack — {title}"])
    ws["A1"].font = Font(size=13, bold=True, color="0F172A")
    ws.append([f"Generated: {timezone.localtime().strftime('%Y-%m-%d %H:%M')}"])
    ws["A2"].font = Font(size=9, italic=True, color="64748B")

    if summary_items:
        ws.append([f"{k}: {v}" for k, v in summary_items])
        for col_idx in range(1, len(summary_items) + 1):
            cell = ws.cell(row=ws.max_row, column=col_idx)
            cell.font = Font(bold=True, size=10, color="312E81")
            cell.fill = PatternFill(start_color="EEF2FF", end_color="EEF2FF", fill_type="solid")

    ws.append([])

    # Table Header
    ws.append(headers)
    header_row = ws.max_row
    header_fill = PatternFill(start_color="4F46E5", end_color="4F46E5", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF", size=10)
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=header_row, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")

    for row in rows:
        ws.append(row)

    # Auto-fit columns cleanly
    for col_idx in range(1, len(headers) + 1):
        max_len = len(str(headers[col_idx - 1]))
        for row_idx in range(header_row + 1, ws.max_row + 1):
            val = ws.cell(row=row_idx, column=col_idx).value
            if val is not None:
                max_len = max(max_len, len(str(val)))
        ws.column_dimensions[get_column_letter(col_idx)].width = min(max_len + 4, 42)

    buffer = BytesIO()
    wb.save(buffer)
    return buffer.getvalue()
