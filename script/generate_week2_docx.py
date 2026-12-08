import os
import re
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

def set_cell_margins(cell, top=100, bottom=100, left=150, right=150):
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

def build_docx():
    doc = Document()
    
    # Page Margins: Chuẩn ICTU (Left 3cm, Right 2cm, Top 2cm, Bottom 2cm)
    sections = doc.sections
    for section in sections:
        section.top_margin = Inches(0.79)     # ~2.0 cm
        section.bottom_margin = Inches(0.79)  # ~2.0 cm
        section.left_margin = Inches(1.18)    # ~3.0 cm
        section.right_margin = Inches(0.79)   # ~2.0 cm
    
    # Base Normal Style
    style_normal = doc.styles['Normal']
    style_normal.font.name = 'Times New Roman'
    style_normal.font.size = Pt(13)
    style_normal.font.color.rgb = RGBColor(30, 30, 30)
    
    # 1. Header Box
    p_inst = doc.add_paragraph()
    p_inst.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_inst.paragraph_format.space_before = Pt(0)
    p_inst.paragraph_format.space_after = Pt(2)
    r = p_inst.add_run("BỘ GIÁO DỤC VÀ ĐÀO TẠO — TRƯỜNG ĐẠI HỌC CNTT & TRUYỀN THÔNG (ICTU)\nKHOA CÔNG NGHỆ THÔNG TIN — BỘ MÔN KHOA HỌC MÁY TÍNH")
    r.font.name = 'Times New Roman'
    r.font.size = Pt(11)
    r.font.bold = True
    r.font.color.rgb = RGBColor(80, 80, 80)
    
    # Horizontal line
    p_line = doc.add_paragraph()
    p_line.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_line.paragraph_format.space_after = Pt(14)
    r_line = p_line.add_run("──────────────────────────────────────────")
    r_line.font.name = 'Times New Roman'
    r_line.font.size = Pt(10)
    r_line.font.color.rgb = RGBColor(160, 160, 160)
    
    # Title
    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_after = Pt(4)
    r_title = p_title.add_run("BÁO CÁO PHÂN TÍCH WORKFLOW NGHIỆP VỤ\nVÀ PHÂN RÃ VAI TRÒ TÁC TỬ (MULTI-AGENT)")
    r_title.font.name = 'Times New Roman'
    r_title.font.size = Pt(16)
    r_title.font.bold = True
    r_title.font.color.rgb = RGBColor(0, 51, 102)
    
    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.space_after = Pt(12)
    r_sub = p_sub.add_run("HỌC PHẦN ĐỒ ÁN TỐT NGHIỆP — ĐÁP ỨNG CHUẨN ĐẦU RA PI 1.2 VÀ PI 1.3 (TUẦN 2)")
    r_sub.font.name = 'Times New Roman'
    r_sub.font.size = Pt(12)
    r_sub.font.bold = True
    r_sub.font.color.rgb = RGBColor(180, 60, 0)
    
    # Project Topic
    p_topic = doc.add_paragraph()
    p_topic.paragraph_format.space_after = Pt(10)
    p_topic.paragraph_format.line_spacing = 1.25
    r_top_lbl = p_topic.add_run("Đề tài: ")
    r_top_lbl.font.bold = True
    r_top_val = p_topic.add_run("Phát triển hệ thống trợ lý ảo đa tác tử (Multi-Agent) tư vấn thương mại và tối ưu quản lý tồn kho đặc sản Chè OCOP Thái Nguyên.")
    r_top_val.font.bold = True
    r_top_val.font.color.rgb = RGBColor(0, 51, 102)
    
    # Student Metadata Box
    tbl_meta = doc.add_table(rows=4, cols=2)
    tbl_meta.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(tbl_meta, "D0D8E0")
    
    meta_data = [
        ("Sinh viên thực hiện:", "Tô Thị Ngọc Ánh   |   Mã SV: DTC235200052   |   Lớp: CNTTK22E"),
        ("Giảng viên hướng dẫn:", "TS. Trần Quang Quý — Khoa Công nghệ Thông tin"),
        ("Chỉ số chuẩn đầu ra:", "PI 1.2 (Workflow nghiệp vụ - 5%) & PI 1.3 (Vai trò tác tử & Handoff - 10%)"),
        ("Giai đoạn thực hiện:", "Tuần 2 / Lộ trình 10 tuần thực hiện đồ án tốt nghiệp đại học")
    ]
    for idx, (lbl, val) in enumerate(meta_data):
        row = tbl_meta.rows[idx]
        cell_lbl, cell_val = row.cells[0], row.cells[1]
        set_cell_margins(cell_lbl, 80, 80, 120, 120)
        set_cell_margins(cell_val, 80, 80, 120, 120)
        set_cell_shading(cell_lbl, "F4F7FA")
        set_cell_shading(cell_val, "FAFCFE")
        
        p0 = cell_lbl.paragraphs[0]
        p0.paragraph_format.space_after = Pt(0)
        r0 = p0.add_run(lbl)
        r0.font.name = 'Times New Roman'
        r0.font.size = Pt(11)
        r0.font.bold = True
        
        p1 = cell_val.paragraphs[0]
        p1.paragraph_format.space_after = Pt(0)
        r1 = p1.add_run(val)
        r1.font.name = 'Times New Roman'
        r1.font.size = Pt(11)
    
    doc.add_paragraph().paragraph_format.space_after = Pt(10)
    
    # Read Markdown source file
    md_path = r"d:\Đồ Án Tốt Nghiệp\doc\06_Bao_Cao_Phan_Tich_Workflow_Va_Vai_Tro_Agent_PI_1_2_1_3.md"
    with open(md_path, "r", encoding="utf-8") as f:
        md_text = f.read()
        
    lines = md_text.split('\n')
    in_code_block = False
    code_lines = []
    in_table = False
    table_lines = []
    skip_header = True
    
    for line in lines:
        if line.startswith("## 1. TỔNG QUAN"):
            skip_header = False
            
        if skip_header:
            continue
            
        # Code block handling
        if line.strip().startswith("```"):
            if in_code_block:
                in_code_block = False
                # Add code block box
                tbl_code = doc.add_table(rows=1, cols=1)
                tbl_code.alignment = WD_TABLE_ALIGNMENT.CENTER
                set_table_borders(tbl_code, "CCD9E8")
                cell = tbl_code.rows[0].cells[0]
                set_cell_shading(cell, "F8F9FA")
                set_cell_margins(cell, 100, 100, 150, 150)
                p = cell.paragraphs[0]
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.15
                code_text = "\n".join(code_lines)
                r = p.add_run(code_text)
                r.font.name = 'Consolas'
                r.font.size = Pt(9.5)
                r.font.color.rgb = RGBColor(20, 40, 70)
                code_lines = []
                p_space = doc.add_paragraph()
                p_space.paragraph_format.space_after = Pt(6)
            else:
                in_code_block = True
                code_lines = []
            continue
            
        if in_code_block:
            code_lines.append(line)
            continue
            
        # Table handling
        if line.strip().startswith("|") and line.strip().endswith("|"):
            if not in_table:
                in_table = True
                table_lines = [line]
            else:
                table_lines.append(line)
            continue
        else:
            if in_table:
                in_table = False
                # Parse and render table
                rows_data = []
                for tl in table_lines:
                    if re.match(r'^\s*\|(?:\s*:?-+:?\s*\|)+\s*$', tl):
                        continue
                    parts = [p.strip() for p in tl.split('|')[1:-1]]
                    rows_data.append(parts)
                    
                if rows_data:
                    num_cols = max(len(r) for r in rows_data)
                    tbl = doc.add_table(rows=len(rows_data), cols=num_cols)
                    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
                    set_table_borders(tbl, "C0D0E0")
                    
                    for r_idx, r_data in enumerate(rows_data):
                        row = tbl.rows[r_idx]
                        is_head = (r_idx == 0)
                        for c_idx in range(num_cols):
                            cell = row.cells[c_idx]
                            set_cell_margins(cell, 90, 90, 110, 110)
                            if is_head:
                                set_cell_shading(cell, "EBF2FA")
                            else:
                                if r_idx % 2 == 1:
                                    set_cell_shading(cell, "FFFFFF")
                                else:
                                    set_cell_shading(cell, "F9FBFC")
                                    
                            cell_text = r_data[c_idx] if c_idx < len(r_data) else ""
                            cell_text = cell_text.replace("<br>", "\n").replace("`", "")
                            p = cell.paragraphs[0]
                            p.paragraph_format.space_after = Pt(0)
                            p.paragraph_format.line_spacing = 1.15
                            r = p.add_run(cell_text)
                            r.font.name = 'Times New Roman'
                            r.font.size = Pt(10.5 if not is_head else 11)
                            if is_head:
                                r.font.bold = True
                                r.font.color.rgb = RGBColor(0, 51, 102)
                    p_space = doc.add_paragraph()
                    p_space.paragraph_format.space_after = Pt(6)
                table_lines = []
                
        # Headings
        if line.startswith("## "):
            h_text = line[3:].strip()
            p_h = doc.add_paragraph()
            p_h.paragraph_format.space_before = Pt(14)
            p_h.paragraph_format.space_after = Pt(4)
            p_h.paragraph_format.keep_with_next = True
            r = p_h.add_run(h_text)
            r.font.name = 'Times New Roman'
            r.font.size = Pt(14)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0, 51, 102)
            continue
            
        if line.startswith("### "):
            h_text = line[4:].strip()
            p_h = doc.add_paragraph()
            p_h.paragraph_format.space_before = Pt(10)
            p_h.paragraph_format.space_after = Pt(3)
            p_h.paragraph_format.keep_with_next = True
            r = p_h.add_run(h_text)
            r.font.name = 'Times New Roman'
            r.font.size = Pt(13)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0, 80, 160)
            continue
            
        if line.startswith("#### "):
            h_text = line[5:].strip()
            p_h = doc.add_paragraph()
            p_h.paragraph_format.space_before = Pt(6)
            p_h.paragraph_format.space_after = Pt(2)
            p_h.paragraph_format.keep_with_next = True
            r = p_h.add_run(h_text)
            r.font.name = 'Times New Roman'
            r.font.size = Pt(12)
            r.font.bold = True
            r.font.italic = True
            r.font.color.rgb = RGBColor(60, 60, 60)
            continue
            
        # Regular paragraph or bullet
        clean_line = line.strip()
        if not clean_line:
            continue
            
        p = doc.add_paragraph()
        p.paragraph_format.line_spacing = 1.25
        p.paragraph_format.space_after = Pt(4)
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        
        # Bullet handling
        if clean_line.startswith("* ") or clean_line.startswith("- "):
            p.paragraph_format.left_indent = Inches(0.25)
            content = clean_line[2:].strip()
            bullet_run = p.add_run("• ")
            bullet_run.font.name = 'Times New Roman'
            bullet_run.font.bold = True
        elif re.match(r'^\d+\.\s+', clean_line):
            m = re.match(r'^(\d+\.)\s+(.*)', clean_line)
            p.paragraph_format.left_indent = Inches(0.25)
            num_run = p.add_run(f"{m.group(1)} ")
            num_run.font.name = 'Times New Roman'
            num_run.font.bold = True
            content = m.group(2)
        else:
            content = clean_line
            
        # Parse inline bold / italics / backticks
        tokens = re.split(r'(\*\*.*?\*\*|\*.*?\*|`.*?`)', content)
        for token in tokens:
            if not token:
                continue
            if token.startswith("**") and token.endswith("**"):
                r = p.add_run(token[2:-2])
                r.font.bold = True
            elif token.startswith("*") and token.endswith("*"):
                r = p.add_run(token[1:-1])
                r.font.italic = True
            elif token.startswith("`") and token.endswith("`"):
                r = p.add_run(token[1:-1])
                r.font.name = 'Consolas'
                r.font.size = Pt(11)
                r.font.color.rgb = RGBColor(160, 30, 30)
            else:
                r = p.add_run(token)
            r.font.name = 'Times New Roman'
            
    # Output path
    output_docx = r"d:\Đồ Án Tốt Nghiệp\doc\06_Bao_Cao_Phan_Tich_Workflow_Va_Vai_Tro_Agent_PI_1_2_1_3.docx"
    doc.save(output_docx)
    print(f"[✓] Đã tạo thành công file Word: {output_docx}")

if __name__ == "__main__":
    build_docx()