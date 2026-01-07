import fitz
import os

upload_dir = r"c:\Users\BUNTY\Desktop\pdf editer\server\uploads"
pdfs = [f for f in os.listdir(upload_dir) if f.endswith('.pdf')]
latest_pdf = max(pdfs, key=lambda f: os.path.getmtime(os.path.join(upload_dir, f)))
pdf_path = os.path.join(upload_dir, latest_pdf)

doc = fitz.open(pdf_path)
page = doc[0]

# Create output file
with open('color_report.txt', 'w', encoding='utf-8') as f:
    f.write(f"PDF Color Analysis Report\n")
    f.write(f"=" * 50 + "\n\n")
    f.write(f"File: {latest_pdf}\n")
    f.write(f"Page size: {page.rect.width} x {page.rect.height}\n\n")
    
    # Sample header pixels
    mat = fitz.Matrix(2, 2)
    pix = page.get_pixmap(matrix=mat, colorspace=fitz.csRGB)
    
    f.write("HEADER AREA COLORS (top 200px):\n")
    f.write("-" * 50 + "\n")
    for y in [50, 100, 150, 200]:
        for x in [100, 300, 500]:
            try:
                rgb = pix.pixel(x, y)
                f.write(f"Position ({x:3},{y:3}): RGB({rgb[0]:3},{rgb[1]:3},{rgb[2]:3}) = #{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}\n")
            except:
                pass
    
    # Text colors
    f.write("\nTEXT COLORS:\n")
    f.write("-" * 50 + "\n")
    blocks = page.get_text("dict")["blocks"]
    for block in blocks[:10]:  # First 10 blocks only
        if "lines" in block:
            for line in block["lines"]:
                for span in line["spans"]:
                    color_int = span.get("color", 0)
                    r = (color_int >> 16) & 0xFF
                    g = (color_int >> 8) & 0xFF
                    b = color_int & 0xFF
                    text = span['text'][:40].strip()
                    if text:
                        f.write(f"'{text}' -> RGB({r},{g},{b}) = #{r:02x}{g:02x}{b:02x}\n")

doc.close()
print("Report saved to color_report.txt")
