import os
import re
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

BASE_DIR = r"d:\Đồ Án Tốt Nghiệp"
DOC_DIR = os.path.join(BASE_DIR, "doc")
MD_PATH = os.path.join(DOC_DIR, "08_Thiet_Ke_Kien_Truc_He_Thong_5_Tang_PI_2_1.md")
OUT_DOCX = os.path.join(DOC_DIR, "08_Thiet_Ke_Kien_Truc_He_Thong_5_Tang_PI_2_1.docx")

def set_cell_margins(cell, top=90, bottom=90, left=130, right=130):
    tcPr = cell._element.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for m, val in [('w:top', top), ('w:bottom', bottom), ('w:left', left), ('w:right', right)]:
        node = OxmlElement(m)
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)

def set_cell_shading(cell, color_hex):
    shading_xml = f'<w:shd {nsdecls("w")} w:fill="{color_hex}"/>'
    cell._element.get_or_add_tcPr().append(parse_xml(shading_xml))

def set_table_borders(table, color="B0C4DE"):
    tblPr = table._element.xpath('w:tblPr')
    if tblPr:
        borders = parse_xml(
            f'<w:tblBorders {nsdecls("w")}>'
            f'  <w:top w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
            f'  <w:bottom w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
            f'  <w:insideH w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
            f'  <w:insideV w:val="none"/>'
            f'  <w:left w:val="none"/>'
            f'  <w:right w:val="none"/>'
            f'</w:tblBorders>'
        )
        tblPr[0].append(borders)

def add_formatted_runs(p, text, base_size=13):
    # Replace LaTeX degree/math notations cleanly for Word typography
    text = text.replace(r"$80^\circ\text{C} - 85^\circ\text{C}$", "80°C – 85°C")
    text = text.replace(r"$100^\circ\text{C}$", "100°C")
    tokens = re.split(r'(\*\*.*?\*\*|\*.*?\*|`.*?`)', text)
    for token in tokens:
        if not token:
            continue
        if token.startswith("**") and token.endswith("**"):
            r = p.add_run(token[2:-2])
            r.font.name = 'Times New Roman'
            r.font.size = Pt(base_size)
            r.font.bold = True
        elif token.startswith("*") and token.endswith("*"):
            r = p.add_run(token[1:-1])
            r.font.name = 'Times New Roman'
            r.font.size = Pt(base_size)
            r.font.italic = True
        elif token.startswith("`") and token.endswith("`"):
            r = p.add_run(token[1:-1])
            r.font.name = 'Consolas'
            r.font.size = Pt(base_size - 2)
            r.font.color.rgb = RGBColor(150, 30, 30)
        else:
            r = p.add_run(token)
            r.font.name = 'Times New Roman'
            r.font.size = Pt(base_size)

def build_docx():
    doc = Document()

    # Chuẩn lề ICTU: Trái 3.0cm, Phải 2.0cm, Trên 2.0cm, Dưới 2.0cm
    for section in doc.sections:
        section.top_margin = Inches(0.79)
        section.bottom_margin = Inches(0.79)
        section.left_margin = Inches(1.18)
        section.right_margin = Inches(0.79)

    style_normal = doc.styles['Normal']
    style_normal.font.name = 'Times New Roman'
    style_normal.font.size = Pt(13)
    style_normal.font.color.rgb = RGBColor(30, 30, 30)

    # Header Institution
    p_inst = doc.add_paragraph()
    p_inst.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_inst.paragraph_format.space_before = Pt(0)
    p_inst.paragraph_format.space_after = Pt(2)
    r = p_inst.add_run("BỘ GIÁO DỤC VÀ ĐÀO TẠO — TRƯỜNG ĐẠI HỌC CNTT & TRUYỀN THÔNG (ICTU)\nKHOA CÔNG NGHỆ THÔNG TIN — BỘ MÔN KHOA HỌC MÁY TÍNH")
    r.font.name = 'Times New Roman'
    r.font.size = Pt(11)
    r.font.bold = True
    r.font.color.rgb = RGBColor(80, 80, 80)

    p_line = doc.add_paragraph()
    p_line.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_line.paragraph_format.space_after = Pt(12)
    r_line = p_line.add_run("──────────────────────────────────────────")
    r_line.font.name = 'Times New Roman'
    r_line.font.size = Pt(10)
    r_line.font.color.rgb = RGBColor(160, 160, 160)

    # Title
    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_after = Pt(4)
    r_title = p_title.add_run("BÁO CÁO THIẾT KẾ KIẾN TRÚC TỔNG THỂ\nHỆ THỐNG ĐA TÁC TỬ 5 TẦNG (MULTI-AGENT)")
    r_title.font.name = 'Times New Roman'
    r_title.font.size = Pt(16)
    r_title.font.bold = True
    r_title.font.color.rgb = RGBColor(0, 51, 102)

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.space_after = Pt(12)
    r_sub = p_sub.add_run("TUẦN 3 (NHÓM CÔNG VIỆC 1) — ĐÁP ỨNG CHUẨN ĐẦU RA CLO 2: PI 2.1 (15% TỔNG ĐIỂM)")
    r_sub.font.name = 'Times New Roman'
    r_sub.font.size = Pt(11.5)
    r_sub.font.bold = True
    r_sub.font.color.rgb = RGBColor(180, 60, 0)

    # Topic
    p_topic = doc.add_paragraph()
    p_topic.paragraph_format.space_after = Pt(10)
    p_topic.paragraph_format.line_spacing = 1.25
    r_top_lbl = p_topic.add_run("Đề tài: ")
    r_top_lbl.font.bold = True
    r_top_val = p_topic.add_run("Phát triển hệ thống trợ lý ảo đa tác tử (Multi-Agent) tư vấn thương mại và tối ưu quản lý tồn kho đặc sản Chè OCOP Thái Nguyên.")
    r_top_val.font.bold = True
    r_top_val.font.color.rgb = RGBColor(0, 51, 102)

    # Metadata Box
    tbl_meta = doc.add_table(rows=4, cols=2)
    tbl_meta.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(tbl_meta, "D0D8E0")
    meta_data = [
        ("Sinh viên thực hiện:", "Tô Thị Ngọc Ánh   |   Mã SV: DTC235200052   |   Lớp: CNTTK22E"),
        ("Giảng viên hướng dẫn:", "TS. Trần Quang Quý — Khoa Công nghệ Thông tin"),
        ("Chuẩn đầu ra đáp ứng:", "CLO 2 — PI 2.1 (Thiết kế kiến trúc AI Agent — 15% tổng điểm đồ án)"),
        ("Hạ tầng công nghệ (0đ):", "Cloudflare Pages/D1/AI Gateway + HF Spaces (FastAPI/LangGraph/ChromaDB) + Supabase")
    ]
    for idx, (lbl, val) in enumerate(meta_data):
        row = tbl_meta.rows[idx]
        c0, c1 = row.cells[0], row.cells[1]
        set_cell_margins(c0, 75, 75, 110, 110)
        set_cell_margins(c1, 75, 75, 110, 110)
        set_cell_shading(c0, "F4F7FA")
        set_cell_shading(c1, "FAFCFE")
        p0 = c0.paragraphs[0]
        p0.paragraph_format.space_after = Pt(0)
        r0 = p0.add_run(lbl)
        r0.font.name = 'Times New Roman'
        r0.font.size = Pt(11)
        r0.font.bold = True
        p1 = c1.paragraphs[0]
        p1.paragraph_format.space_after = Pt(0)
        r1 = p1.add_run(val)
        r1.font.name = 'Times New Roman'
        r1.font.size = Pt(11)

    doc.add_paragraph().paragraph_format.space_after = Pt(8)

    with open(MD_PATH, "r", encoding="utf-8") as f:
        lines = f.read().split('\n')

    skip_header = True
    in_table = False
    table_lines = []

    def flush_table(t_lines):
        rows_data = []
        for tl in t_lines:
            if re.match(r'^\s*\|(?:\s*:?-+:?\s*\|)+\s*$', tl):
                continue
            parts = [p.strip() for p in tl.split('|')[1:-1]]
            rows_data.append(parts)
        if not rows_data:
            return
        num_cols = max(len(r) for r in rows_data)
        tbl = doc.add_table(rows=len(rows_data), cols=num_cols)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_borders(tbl, "C0D0E0")
        for r_idx, r_data in enumerate(rows_data):
            row = tbl.rows[r_idx]
            is_head = (r_idx == 0)
            for c_idx in range(num_cols):
                cell = row.cells[c_idx]
                set_cell_margins(cell, 80, 80, 100, 100)
                if is_head:
                    set_cell_shading(cell, "EBF2FA")
                else:
                    set_cell_shading(cell, "FFFFFF" if r_idx % 2 == 1 else "F9FBFC")
                cell_text = r_data[c_idx] if c_idx < len(r_data) else ""
                cell_text = cell_text.replace("<br>", "\n")
                p = cell.paragraphs[0]
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.15
                if is_head:
                    r = p.add_run(cell_text.replace("**", "").replace("`", ""))
                    r.font.name = 'Times New Roman'
                    r.font.size = Pt(11)
                    r.font.bold = True
                    r.font.color.rgb = RGBColor(0, 51, 102)
                else:
                    add_formatted_runs(p, cell_text, base_size=10.5)
        p_sp = doc.add_paragraph()
        p_sp.paragraph_format.space_after = Pt(6)

    for line in lines:
        if line.startswith("## 1. TỔNG QUAN"):
            skip_header = False
        if skip_header:
            continue

        # Table parsing
        if line.strip().startswith("|") and line.strip().endswith("|"):
            if not in_table:
                in_table = True
                table_lines = [line]
            else:
                table_lines.append(line)
            continue
        elif in_table:
            in_table = False
            flush_table(table_lines)
            table_lines = []

        # Embedded Image: ![Caption](images/file.png)
        img_match = re.match(r'^!\[(.*?)\]\((.*?)\)$', line.strip())
        if img_match:
            caption = img_match.group(1)
            rel_path = img_match.group(2)
            full_img_path = os.path.join(DOC_DIR, rel_path.replace("/", os.sep))
            if os.path.exists(full_img_path):
                p_img = doc.add_paragraph()
                p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p_img.paragraph_format.space_before = Pt(6)
                p_img.paragraph_format.space_after = Pt(3)
                p_img.paragraph_format.keep_with_next = True
                run_img = p_img.add_run()
                # Printable width on A4 with 3cm left + 2cm right margin = 16cm = ~6.3 inches
                run_img.add_picture(full_img_path, width=Inches(6.25))

                p_cap = doc.add_paragraph()
                p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p_cap.paragraph_format.space_after = Pt(10)
                r_cap = p_cap.add_run(caption)
                r_cap.font.name = 'Times New Roman'
                r_cap.font.size = Pt(11)
                r_cap.font.italic = True
                r_cap.font.bold = True
                r_cap.font.color.rgb = RGBColor(55, 65, 81)
            continue

        if line.strip() == "---":
            continue

        # Headings
        if line.startswith("## "):
            p_h = doc.add_paragraph()
            p_h.paragraph_format.space_before = Pt(14)
            p_h.paragraph_format.space_after = Pt(4)
            p_h.paragraph_format.keep_with_next = True
            r = p_h.add_run(line[3:].strip())
            r.font.name = 'Times New Roman'
            r.font.size = Pt(14)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0, 51, 102)
            continue

        if line.startswith("### "):
            p_h = doc.add_paragraph()
            p_h.paragraph_format.space_before = Pt(10)
            p_h.paragraph_format.space_after = Pt(3)
            p_h.paragraph_format.keep_with_next = True
            r = p_h.add_run(line[4:].strip())
            r.font.name = 'Times New Roman'
            r.font.size = Pt(13)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0, 80, 160)
            continue

        clean_line = line.strip()
        if not clean_line:
            continue

        p = doc.add_paragraph()
        p.paragraph_format.line_spacing = 1.25
        p.paragraph_format.space_after = Pt(4)
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

        # Nested bullets (2+ spaces indent)
        if line.startswith("     * ") or line.startswith("  * ") or line.startswith("    * "):
            p.paragraph_format.left_indent = Inches(0.45)
            b_run = p.add_run("◦ ")
            b_run.font.name = 'Times New Roman'
            b_run.font.size = Pt(13)
            add_formatted_runs(p, clean_line[2:].strip())
        elif clean_line.startswith("* ") or clean_line.startswith("- "):
            p.paragraph_format.left_indent = Inches(0.22)
            b_run = p.add_run("• ")
            b_run.font.name = 'Times New Roman'
            b_run.font.size = Pt(13)
            b_run.font.bold = True
            add_formatted_runs(p, clean_line[2:].strip())
        elif re.match(r'^\d+\.\s+', clean_line):
            m = re.match(r'^(\d+\.)\s+(.*)', clean_line)
            indent = Inches(0.35) if line.startswith("  ") else Inches(0.22)
            p.paragraph_format.left_indent = indent
            n_run = p.add_run(f"{m.group(1)} ")
            n_run.font.name = 'Times New Roman'
            n_run.font.size = Pt(13)
            n_run.font.bold = True
            add_formatted_runs(p, m.group(2))
        else:
            add_formatted_runs(p, clean_line)

    if in_table and table_lines:
        flush_table(table_lines)

    try:
        doc.save(OUT_DOCX)
        print(f"[✓] Đã tạo thành công file Word: {OUT_DOCX}")
    except PermissionError:
        alt_docx = OUT_DOCX.replace(".docx", "_v2_CloudFree.docx")
        doc.save(alt_docx)
        print(f"[!] File gốc đang mở trong Word nên đã xuất sang bản mới: {alt_docx}")

if __name__ == "__main__":
    build_docx()
