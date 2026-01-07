import fitz
import os

# Analyze the developer CV specifically
pdf_path = r"c:\Users\BUNTY\Desktop\pdf editer\server\uploads\1767621024678-developer-cv (1).pdf"

doc = fitz.open(pdf_path)
page = doc[0]

# Create output file
with open('developer_cv_colors.txt', 'w', encoding='utf-8') as f:
    f.write(f"DEVELOPER CV - Color Analysis\n")
    f.write(f"=" * 60 + "\n\n")
    
    # Sample header pixels - the blue area
    mat = fitz.Matrix(4, 4)  # Higher resolution
    pix = page.get_pixmap(matrix=mat, colorspace=fitz.csRGB)
    
    f.write("HEADER BACKGROUND COLORS (dark blue area):\n")
    f.write("-" * 60 + "\n")
    # Sample from top area where the dark blue header should be
    for y in [40, 80, 120, 160, 200]:
        for x in [200, 400, 600, 800]:
            try:
                rgb = pix.pixel(x, y)
                f.write(f"Pos ({x:4},{y:3}): RGB({rgb[0]:3},{rgb[1]:3},{rgb[2]:3}) = #{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}\n")
            except:
                pass
    
    # Check the cyan/light blue text
    f.write("\nTEXT COLORS (especially the cyan 'Web3 & Blockchain'):\n")
    f.write("-" * 60 + "\n")
    blocks = page.get_text("dict")["blocks"]
    for block in blocks:
        if "lines" in block:
            for line in block["lines"]:
                for span in line["spans"]:
                    color_int = span.get("color", 0)
                    r = (color_int >> 16) & 0xFF
                    g = (color_int >> 8) & 0xFF
                    b = color_int & 0xFF
                    text = span['text'].strip()
                    if text and (r != 0 or g != 0 or b != 0):  # Skip black text
                        f.write(f"'{text[:50]}' -> RGB({r},{g},{b}) = #{r:02x}{g:02x}{b:02x}\n")

doc.close()
print("Developer CV color analysis saved!")
